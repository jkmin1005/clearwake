import { readFileSync, writeFileSync } from "node:fs";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  createTransferCheckedWithTransferHookInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { carbonMonthBase } from "../lib/basis";
import { readChain } from "../lib/chain/file";
import {
  allowIx,
  allowPda,
  claimIx,
  claimPda,
  decodeReport,
  decodeState,
  depositIx,
  fundIx,
  monthPda,
  resetIx,
  valueIx,
} from "../lib/chain/program";
import { median } from "../lib/oracle";

const RPC = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const SECRETS = process.env.CLEARWAKE_SECRETS_DIR ?? "/cursor/stores/bot/clearwake/secrets";
const EUA = 83.01;

function loadKey(name: string) {
  const raw = JSON.parse(readFileSync(`${SECRETS}/${name}`, "utf8")) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

function loadRuntime(name: string) {
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(`${SECRETS}/runtime/${name}`, "utf8")) as number[]));
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function send(connection: Connection, payer: Keypair, instructions: Transaction["instructions"], extra: Keypair[] = []) {
  const tx = new Transaction().add(...instructions);
  tx.feePayer = payer.publicKey;
  const latest = await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = latest.blockhash;
  tx.sign(payer, ...extra);
  const signature = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: false });
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const status = await connection.getSignatureStatuses([signature]);
    const value = status.value[0];
    if (value?.err) throw new Error(`${signature} ${JSON.stringify(value.err)}`);
    if (value?.confirmationStatus === "confirmed" || value?.confirmationStatus === "finalized") {
      await wait(350);
      return signature;
    }
    await wait(500);
  }
  throw new Error(`확인 시간 초과 ${signature}`);
}

async function main() {
  const connection = new Connection(RPC, "confirmed");
  const file = readChain();
  const deployer = loadKey("clearwake-deployer.json");
  const usdc = new PublicKey(file.usdcMint);
  const walletA = readFileSync(`${SECRETS}/runtime/cycle-a.json`, "utf8") ? loadRuntime("cycle-a.json") : Keypair.generate();
  const walletB = loadRuntime("cycle-b.json");
  const stranger = Keypair.generate();
  const log: Record<string, string> = {};

  const solEach = 80_000_000;
  log.fundWallets = await send(connection, deployer, [
    SystemProgram.transfer({ fromPubkey: deployer.publicKey, toPubkey: walletA.publicKey, lamports: solEach }),
    SystemProgram.transfer({ fromPubkey: deployer.publicKey, toPubkey: walletB.publicKey, lamports: solEach }),
  ]);

  const ata = (owner: PublicKey) => getAssociatedTokenAddressSync(usdc, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const allow = async (owner: PublicKey) => {
    const pool = file.pools["sc-connector"];
    const [entry] = allowPda(owner);
    if (await connection.getAccountInfo(entry)) return;
    log[`allow-${owner.toBase58().slice(0, 4)}`] = await send(connection, deployer, [
      allowIx(deployer.publicKey, new PublicKey(pool.state), entry, owner, pool.id),
    ]);
  };
  await allow(walletA.publicKey);
  await allow(walletB.publicKey);
  log.mintUsdc = await send(connection, deployer, [
    createAssociatedTokenAccountIdempotentInstruction(deployer.publicKey, ata(walletA.publicKey), walletA.publicKey, usdc),
    createAssociatedTokenAccountIdempotentInstruction(deployer.publicKey, ata(walletB.publicKey), walletB.publicKey, usdc),
    createMintToInstruction(usdc, ata(walletA.publicKey), deployer.publicKey, BigInt(500_000_000)),
    createMintToInstruction(usdc, ata(walletB.publicKey), deployer.publicKey, BigInt(500_000_000)),
  ]);

  async function sharesOf(poolKey: string, owner: PublicKey) {
    const mint = new PublicKey(file.pools[poolKey].shareMint);
    const account = getAssociatedTokenAddressSync(mint, owner, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
    try {
      const balance = await connection.getTokenAccountBalance(account);
      return BigInt(balance.value.amount);
    } catch {
      return BigInt(0);
    }
  }

  async function invest(poolKey: string, buyer: Keypair, whole: number) {
    if (await sharesOf(poolKey, buyer.publicKey) > BigInt(0)) return;
    const pool = file.pools[poolKey];
    const amount = BigInt(whole * 1_000_000);
    const shareMint = new PublicKey(pool.shareMint);
    const shareAta = getAssociatedTokenAddressSync(shareMint, buyer.publicKey, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
    const signature = await send(connection, buyer, [
      createAssociatedTokenAccountIdempotentInstruction(buyer.publicKey, shareAta, buyer.publicKey, shareMint, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
      createTransferInstruction(ata(buyer.publicKey), new PublicKey(pool.vault), buyer.publicKey, amount),
      depositIx({
        investor: buyer.publicKey,
        state: new PublicKey(pool.state),
        vault: new PublicKey(pool.vault),
        shareMint,
        investorShare: shareAta,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
        id: pool.id,
        amount,
      }),
    ]);
    log[`invest-${poolKey}-${whole}`] = signature;
  }

  for (const key of ["sc-connector", "estraden", "pyxis-ocean"]) {
    await invest(key, walletA, 100);
    await invest(key, walletB, 40);
    const pool = file.pools[key];
    const shareMint = new PublicKey(pool.shareMint);
    const moved = await sharesOf(key, walletB.publicKey) >= BigInt(45_000_000);
    const source = getAssociatedTokenAddressSync(shareMint, walletA.publicKey, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
    const dest = getAssociatedTokenAddressSync(shareMint, walletB.publicKey, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
    if (!moved) {
      await send(connection, walletA, [
        createAssociatedTokenAccountIdempotentInstruction(walletA.publicKey, dest, walletB.publicKey, shareMint, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
      ]);
    }
    log[`transfer-${key}`] = await send(connection, walletA, [
      await createTransferCheckedWithTransferHookInstruction(
        connection, source, shareMint, dest, walletA.publicKey, moved ? BigInt(1_000_000) : BigInt(10_000_000), 6, [], "confirmed", TOKEN_2022_PROGRAM_ID,
      ),
    ]);
  }

  const estraden = file.pools.estraden;
  const shareMint = new PublicKey(estraden.shareMint);
  const strangerDest = getAssociatedTokenAddressSync(shareMint, stranger.publicKey, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const source = getAssociatedTokenAddressSync(shareMint, walletA.publicKey, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  await send(connection, walletA, [
    createAssociatedTokenAccountIdempotentInstruction(walletA.publicKey, strangerDest, stranger.publicKey, shareMint, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
  ]);
  try {
    await send(connection, walletA, [
      await createTransferCheckedWithTransferHookInstruction(
        connection, source, shareMint, strangerDest, walletA.publicKey, BigInt(1_000_000), 6, [], "confirmed", TOKEN_2022_PROGRAM_ID,
      ),
    ]);
    throw new Error("확인되지 않은 지갑으로 보내기가 막히지 않았습니다.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("확인되지 않은")) throw error;
    log.blockedTransfer = "받는 쪽이 데모 본인 확인을 하지 않아 막혔습니다.";
  }

  const report = new PublicKey(estraden.reports["202612"].address);
  const reportInfo = await connection.getAccountInfo(report);
  if (!reportInfo) throw new Error("12월 보고가 없습니다.");
  const decoded = decodeReport(reportInfo.data);
  if (decoded.status !== 1) throw new Error(`12월 보고가 확인 완료가 아닙니다. status ${decoded.status}`);
  const stateInfo = await connection.getAccountInfo(new PublicKey(estraden.state));
  if (!stateInfo) throw new Error("에스트라덴 풀이 없습니다.");
  const state = decodeState(stateInfo.data);
  const carbon = carbonMonthBase(1014, EUA);
  const deployerUsdc = ata(deployer.publicKey);
  const [month] = monthPda(estraden.id, 202612);
  log.fund = await send(connection, deployer, [
    createAssociatedTokenAccountIdempotentInstruction(deployer.publicKey, deployerUsdc, deployer.publicKey, usdc),
    createMintToInstruction(usdc, deployerUsdc, deployer.publicKey, BigInt(state.monthlyLease) + carbon),
    fundIx({
      authority: deployer.publicKey,
      state: new PublicKey(estraden.state),
      report,
      month,
      payerUsdc: deployerUsdc,
      distVault: new PublicKey(estraden.distVault),
      tokenProgram: TOKEN_PROGRAM_ID,
      id: estraden.id,
      period: 202612,
      carbon,
    }),
  ]);

  for (const buyer of [walletA, walletB]) {
    const owner = buyer.publicKey;
    const [mark] = claimPda(month, owner);
    const who = buyer === walletA ? "a" : "b";
    log[`claim-${who}`] = await send(connection, buyer, [
      createAssociatedTokenAccountIdempotentInstruction(buyer.publicKey, ata(owner), owner, usdc),
      claimIx({
        investor: owner,
        state: new PublicKey(estraden.state),
        month,
        mark,
        investorShare: getAssociatedTokenAddressSync(shareMint, owner, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
        investorUsdc: ata(owner),
        distVault: new PublicKey(estraden.distVault),
        tokenProgram: TOKEN_PROGRAM_ID,
        id: estraden.id,
        period: 202612,
      }),
    ]);
  }

  const sc = file.pools["sc-connector"];
  const scReport = new PublicKey(sc.reports["2025"].address);
  const scInfo = await connection.getAccountInfo(scReport);
  const scDecoded = scInfo ? decodeReport(scInfo.data) : null;
  if (!scDecoded || scDecoded.status === 1) throw new Error("SC 보고가 보류가 아닙니다.");
  try {
    const scState = await connection.getAccountInfo(new PublicKey(sc.state));
    if (!scState) throw new Error("SC 풀이 없습니다.");
    const scLease = BigInt(decodeState(scState.data).monthlyLease);
    const [scMonth] = monthPda(sc.id, 2025);
    await send(connection, deployer, [
      createMintToInstruction(usdc, deployerUsdc, deployer.publicKey, scLease),
      fundIx({
        authority: deployer.publicKey,
        state: new PublicKey(sc.state),
        report: scReport,
        month: scMonth,
        payerUsdc: deployerUsdc,
        distVault: new PublicKey(sc.distVault),
        tokenProgram: TOKEN_PROGRAM_ID,
        id: sc.id,
        period: 2025,
        carbon: BigInt(0),
      }),
    ]);
    throw new Error("보류된 배의 나눔이 열렸습니다.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("보류된 배")) throw error;
    log.heldFundBlocked = message.slice(0, 180);
  }

  const publisher = loadKey("publisher-0.json");
  const rest = decoded.baseline.slice(1);
  const center = median(rest);
  const spiked = center + Math.max(Math.abs(center) * 0.45, 40);
  log.outlier = await send(connection, deployer, [
    valueIx("revise", publisher.publicKey, new PublicKey(estraden.state), report, estraden.id, 0, spiked),
  ], [publisher]);
  const held = await connection.getAccountInfo(report);
  if (!held || decodeReport(held.data).status !== 2) throw new Error("틀린 값 뒤에 보류가 되지 않았습니다.");
  log.reset = await send(connection, deployer, [
    resetIx(publisher.publicKey, new PublicKey(estraden.state), report, estraden.id),
  ], [publisher]);
  const restored = await connection.getAccountInfo(report);
  if (!restored || decodeReport(restored.data).status !== 1) throw new Error("원래 값으로 돌아오지 않았습니다.");

  const balances: Record<string, string> = {};
  for (const key of ["sc-connector", "estraden", "pyxis-ocean"]) {
    for (const [name, owner] of [["a", walletA.publicKey], ["b", walletB.publicKey]] as const) {
      const mint = new PublicKey(file.pools[key].shareMint);
      const account = getAssociatedTokenAddressSync(mint, owner, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
      const balance = await connection.getTokenAccountBalance(account);
      balances[`${key}-${name}`] = balance.value.uiAmountString ?? "0";
    }
  }
  const left = await connection.getBalance(deployer.publicKey);
  const out = {
    wallets: { a: walletA.publicKey.toBase58(), b: walletB.publicKey.toBase58() },
    monthlyLease: state.monthlyLease,
    carbon: carbon.toString(),
    eua: EUA,
    balances,
    remainingSol: left / 1e9,
    log,
  };
  writeFileSync("data/cycle.json", `${JSON.stringify(out, null, 2)}\n`);
  console.log(JSON.stringify(out, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
