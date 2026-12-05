/**
 * Opens the Busan AMP pool (HMM NURI) on the existing devnet program.
 * Safe to run again: existing accounts are left in place.
 *
 * The live program must already allow pool id 3. If this build is newer than
 * the deployed program, run scripts/deploy-devnet.sh first.
 *
 *   CLEARWAKE_SECRETS_DIR=/path/to/secrets \
 *   CLEARWAKE_AMP_RAISE_USD=1000000 \
 *   SOLANA_RPC_URL=https://api.devnet.solana.com \
 *   npx tsx scripts/init-busan-amp.ts
 *
 * Secrets dir files: clearwake-deployer.json, publisher-0.json … publisher-3.json.
 * CLEARWAKE_AMP_RAISE_USD is required. This repo has no published shore-power
 * invoice, so the amount is an assumption you supply. It is stored on the pool
 * and written to data/chain.json as raiseUsd.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import {
  ACCOUNT_SIZE,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  ExtensionType,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  createInitializeAccount3Instruction,
  createInitializeMint2Instruction,
  createInitializeTransferHookInstruction,
  getAssociatedTokenAddressSync,
  getMintLen,
} from "@solana/spl-token";
import { LEASE_APR } from "../lib/basis";
import { connection, loadKey, send } from "../lib/chain/send";
import {
  PROGRAM_ID,
  extraMetasPda,
  initMetasIx,
  initReportIx,
  initStateIx,
  poolPda,
  reportPda,
  valueIx,
} from "../lib/chain/program";
import type { ChainFile } from "../lib/chain/types";
import { getMrvSynthesis } from "../lib/mrv/load";
import { PUBLISHERS } from "../lib/oracle";

const POOL_ID = "busan-amp";
const CHAIN_ID = 3;
const USDC = new PublicKey("FRMm23oyrVJVD8P4XLwMP9vwBGxH6xyJSbLG3ZCNkD1p");
const REPORTS = [
  { reportId: "busan-2025", period: 2025 },
  { reportId: "busan-2026", period: 2026 },
];

async function main() {
  const rawRaise = process.env.CLEARWAKE_AMP_RAISE_USD?.trim();
  const raiseUsd = rawRaise ? Number(rawRaise) : NaN;
  if (!Number.isFinite(raiseUsd) || raiseUsd <= 0) {
    throw new Error(
      "CLEARWAKE_AMP_RAISE_USD 가 필요합니다. 이 저장소에는 육상전원 설치비 공개 청구서가 없어 숫자를 만들지 않습니다.",
    );
  }
  const rpc = connection();
  const deployer = loadKey("clearwake-deployer.json");
  const publishers = [0, 1, 2, 3].map((index) => loadKey(`publisher-${index}.json`));
  const balance = await rpc.getBalance(deployer.publicKey);
  console.log("deployer", deployer.publicKey.toBase58(), (balance / 1e9).toFixed(4), "SOL");
  console.log("lease", LEASE_APR, "raiseUsd", raiseUsd);
  if (balance < 80_000_000) {
    throw new Error(`SOL이 부족합니다. ${deployer.publicKey.toBase58()} 에 0.08 SOL 이상이 더 필요합니다.`);
  }

  const chain = JSON.parse(readFileSync("data/chain.json", "utf8")) as ChainFile;
  const [state] = poolPda(CHAIN_ID);
  let shareMint = chain.pools[POOL_ID]?.shareMint;
  let vault = chain.pools[POOL_ID]?.vault;
  let distVault = chain.pools[POOL_ID]?.distVault;
  let extraMetas = chain.pools[POOL_ID]?.extraMetas;

  const existing = await rpc.getAccountInfo(state);
  if (!existing) {
    const mint = Keypair.generate();
    const mintLen = getMintLen([ExtensionType.TransferHook]);
    const lamports = await rpc.getMinimumBalanceForRentExemption(mintLen);
    await send([
      SystemProgram.createAccount({
        fromPubkey: deployer.publicKey,
        newAccountPubkey: mint.publicKey,
        space: mintLen,
        lamports,
        programId: TOKEN_2022_PROGRAM_ID,
      }),
      createInitializeTransferHookInstruction(mint.publicKey, deployer.publicKey, PROGRAM_ID, TOKEN_2022_PROGRAM_ID),
      createInitializeMint2Instruction(mint.publicKey, 6, state, null, TOKEN_2022_PROGRAM_ID),
    ], [mint]);

    const vaultKey = getAssociatedTokenAddressSync(USDC, state, true, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
    const dist = Keypair.generate();
    const tokenLamports = await rpc.getMinimumBalanceForRentExemption(ACCOUNT_SIZE);
    await send([
      createAssociatedTokenAccountInstruction(deployer.publicKey, vaultKey, state, USDC, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
      SystemProgram.createAccount({
        fromPubkey: deployer.publicKey,
        newAccountPubkey: dist.publicKey,
        space: ACCOUNT_SIZE,
        lamports: tokenLamports,
        programId: TOKEN_PROGRAM_ID,
      }),
      createInitializeAccount3Instruction(dist.publicKey, USDC, state, TOKEN_PROGRAM_ID),
    ], [dist]);

    await send([
      initStateIx({
        authority: deployer.publicKey,
        state,
        usdcMint: USDC,
        shareMint: mint.publicKey,
        vault: vaultKey,
        publishers: publishers.map((key) => key.publicKey),
        id: CHAIN_ID,
        raise: BigInt(Math.round(raiseUsd * 1_000_000)),
      }),
    ]);
    const [extra] = extraMetasPda(mint.publicKey);
    await send([initMetasIx(deployer.publicKey, state, mint.publicKey, extra, CHAIN_ID)]);
    shareMint = mint.publicKey.toBase58();
    vault = vaultKey.toBase58();
    distVault = dist.publicKey.toBase58();
    extraMetas = extra.toBase58();
    console.log("opened", state.toBase58());
  } else {
    console.log("pool already open", state.toBase58());
    if (!shareMint || !vault || !distVault || !extraMetas) {
      throw new Error("풀 계좌는 있는데 data/chain.json 에 부산 풀 주소가 없습니다. 주소를 채운 뒤 다시 실행하세요.");
    }
  }

  const reports: ChainFile["pools"][string]["reports"] = { ...(chain.pools[POOL_ID]?.reports ?? {}) };
  for (const item of REPORTS) {
    const synth = getMrvSynthesis(item.reportId);
    if (!synth) throw new Error(`${item.reportId} 추정치가 없습니다.`);
    const values = PUBLISHERS.map((publisher) => {
      const row = synth.publishers.find((entry) => entry.publisher === publisher);
      if (!row) throw new Error(`${item.reportId} 에 ${publisher} 값이 없습니다.`);
      return row.value;
    });
    const [report] = reportPda(CHAIN_ID, item.period);
    if (!(await rpc.getAccountInfo(report))) {
      await send([initReportIx(deployer.publicKey, state, report, CHAIN_ID, item.period)]);
    }
    for (let index = 0; index < values.length; index += 1) {
      const info = await rpc.getAccountInfo(report);
      const { decodeReport } = await import("../lib/chain/program");
      const decoded = info ? decodeReport(info.data) : null;
      if (decoded?.filled[index] === 1) continue;
      await send(
        [valueIx("submit", publishers[index].publicKey, state, report, CHAIN_ID, index, values[index])],
        [publishers[index]],
      );
    }
    reports[String(item.period)] = { address: report.toBase58(), baseline: values };
    console.log("report", item.reportId, report.toBase58());
  }

  chain.pools[POOL_ID] = {
    id: CHAIN_ID,
    state: state.toBase58(),
    shareMint: shareMint!,
    vault: vault!,
    distVault: distVault!,
    extraMetas: extraMetas!,
    payoutPeriod: 2026,
    raiseUsd,
    reports,
  };
  writeFileSync("data/chain.json", `${JSON.stringify(chain, null, 2)}\n`);
  console.log("wrote data/chain.json");
  console.log("remaining", ((await rpc.getBalance(deployer.publicKey)) / 1e9).toFixed(4), "SOL");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
