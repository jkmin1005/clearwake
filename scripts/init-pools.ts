import { readFileSync, writeFileSync } from "node:fs";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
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
import { shipBasis } from "../lib/basis";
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
import type { ChainFile, ChainPool } from "../lib/chain/types";

const RPC = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const SECRETS = process.env.CLEARWAKE_SECRETS_DIR ?? "/cursor/stores/bot/clearwake/secrets";
const USDC = new PublicKey("FRMm23oyrVJVD8P4XLwMP9vwBGxH6xyJSbLG3ZCNkD1p");

type Plan = {
  key: string;
  id: number;
  raise: number;
  payoutPeriod: number;
  reports: { period: number; values: Array<number | null> }[];
};

const plans: Plan[] = [
  {
    key: "sc-connector",
    id: 0,
    raise: shipBasis["sc-connector"].capexUsd,
    payoutPeriod: 2025,
    reports: [{ period: 2025, values: [3866.4, 610.5, 4238.6, 2706.5] }],
  },
  {
    key: "estraden",
    id: 1,
    raise: shipBasis.estraden.capexUsd,
    payoutPeriod: 202612,
    reports: [
      { period: 2025, values: [1448.6, 595.2, null, 1014] },
      { period: 202612, values: [1014, 1014, 1014, 1014] },
    ],
  },
  {
    key: "pyxis-ocean",
    id: 2,
    raise: shipBasis["pyxis-ocean"].capexUsd,
    payoutPeriod: 2025,
    reports: [{ period: 2025, values: [191.2, null, 364.9, 133.9] }],
  },
];

function loadKey(name: string) {
  const raw = JSON.parse(readFileSync(`${SECRETS}/${name}`, "utf8")) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

async function send(connection: Connection, payer: Keypair, instructions: Transaction["instructions"], extra: Keypair[] = []) {
  const tx = new Transaction().add(...instructions);
  tx.feePayer = payer.publicKey;
  const latest = await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = latest.blockhash;
  tx.sign(payer, ...extra);
  const signature = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: false });
  const result = await connection.confirmTransaction({ signature, ...latest }, "confirmed");
  if (result.value.err) throw new Error(`${signature} ${JSON.stringify(result.value.err)}`);
  return signature;
}

async function main() {
  const connection = new Connection(RPC, "confirmed");
  const deployer = loadKey("clearwake-deployer.json");
  const publishers = [0, 1, 2, 3].map((index) => loadKey(`publisher-${index}.json`));
  const balance = await connection.getBalance(deployer.publicKey);
  console.log("deployer", deployer.publicKey.toBase58(), (balance / 1e9).toFixed(4), "SOL");
  if (balance < 80_000_000) {
    throw new Error(`SOL이 부족합니다. ${deployer.publicKey.toBase58()} 에 최소 0.08 SOL이 더 필요합니다. 지금 ${(balance / 1e9).toFixed(4)} SOL.`);
  }

  let pools: Record<string, ChainPool> = {};
  try {
    const prior = JSON.parse(readFileSync("data/chain.json", "utf8")) as Partial<ChainFile>;
    if (prior.pools) pools = { ...prior.pools };
  } catch {
    pools = {};
  }
  for (const plan of plans) {
    const [state] = poolPda(plan.id);
    const raise = BigInt(Math.round(plan.raise * 1_000_000));
    const existing = await connection.getAccountInfo(state);
    if (existing) {
      console.log("already open", plan.key);
      continue;
    }
    const shareMint = Keypair.generate();
    const mintLen = getMintLen([ExtensionType.TransferHook]);
    const lamports = await connection.getMinimumBalanceForRentExemption(mintLen);
    await send(connection, deployer, [
      SystemProgram.createAccount({
        fromPubkey: deployer.publicKey,
        newAccountPubkey: shareMint.publicKey,
        space: mintLen,
        lamports,
        programId: TOKEN_2022_PROGRAM_ID,
      }),
      createInitializeTransferHookInstruction(shareMint.publicKey, deployer.publicKey, PROGRAM_ID, TOKEN_2022_PROGRAM_ID),
      createInitializeMint2Instruction(shareMint.publicKey, 6, state, null, TOKEN_2022_PROGRAM_ID),
    ], [shareMint]);

    const vault = getAssociatedTokenAddressSync(USDC, state, true, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
    const dist = Keypair.generate();
    const tokenLamports = await connection.getMinimumBalanceForRentExemption(ACCOUNT_SIZE);
    await send(connection, deployer, [
      createAssociatedTokenAccountInstruction(deployer.publicKey, vault, state, USDC, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
      SystemProgram.createAccount({
        fromPubkey: deployer.publicKey,
        newAccountPubkey: dist.publicKey,
        space: ACCOUNT_SIZE,
        lamports: tokenLamports,
        programId: TOKEN_PROGRAM_ID,
      }),
      createInitializeAccount3Instruction(dist.publicKey, USDC, state, TOKEN_PROGRAM_ID),
    ], [dist]);

    await send(connection, deployer, [
      initStateIx({
        authority: deployer.publicKey,
        state,
        usdcMint: USDC,
        shareMint: shareMint.publicKey,
        vault,
        publishers: publishers.map((key) => key.publicKey),
        id: plan.id,
        raise,
      }),
    ]);

    const reports: ChainPool["reports"] = {};
    for (const reportPlan of plan.reports) {
      const [report] = reportPda(plan.id, reportPlan.period);
      await send(connection, deployer, [
        initReportIx(deployer.publicKey, state, report, plan.id, reportPlan.period),
      ]);
      for (let index = 0; index < reportPlan.values.length; index += 1) {
        const value = reportPlan.values[index];
        if (value === null) continue;
        await send(connection, deployer, [
          valueIx("submit", publishers[index].publicKey, state, report, plan.id, index, value),
        ], [publishers[index]]);
      }
      reports[String(reportPlan.period)] = {
        address: report.toBase58(),
        baseline: reportPlan.values.map((value) => value ?? 0),
      };
    }

    const [extra] = extraMetasPda(shareMint.publicKey);
    await send(connection, deployer, [
      initMetasIx(deployer.publicKey, state, shareMint.publicKey, extra, plan.id),
    ]);

    pools[plan.key] = {
      id: plan.id,
      state: state.toBase58(),
      shareMint: shareMint.publicKey.toBase58(),
      vault: vault.toBase58(),
      distVault: dist.publicKey.toBase58(),
      extraMetas: extra.toBase58(),
      payoutPeriod: plan.payoutPeriod,
      reports,
    };
    const partial: ChainFile = {
      cluster: "devnet",
      programId: PROGRAM_ID.toBase58(),
      usdcMint: USDC.toBase58(),
      publishers: publishers.map((key) => key.publicKey.toBase58()),
      pools: { ...pools },
    };
    writeFileSync("data/chain.json", `${JSON.stringify(partial, null, 2)}\n`);
    console.log("opened", plan.key, state.toBase58());
  }

  if (Object.keys(pools).length === 0) {
    console.log("nothing new");
    return;
  }
  const file: ChainFile = {
    cluster: "devnet",
    programId: PROGRAM_ID.toBase58(),
    usdcMint: USDC.toBase58(),
    publishers: publishers.map((key) => key.publicKey.toBase58()),
    pools,
  };
  writeFileSync("data/chain.json", `${JSON.stringify(file, null, 2)}\n`);
  const left = await connection.getBalance(deployer.publicKey);
  console.log("remaining", (left / 1e9).toFixed(4), "SOL");
  console.log(JSON.stringify(pools, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
