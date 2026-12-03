import { readFileSync } from "node:fs";
import { Connection, Keypair, Transaction, type TransactionInstruction } from "@solana/web3.js";

export const RPC = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
export const SECRETS = process.env.CLEARWAKE_SECRETS_DIR ?? "/cursor/stores/bot/clearwake/secrets";

const KEY_ENV: Record<string, string> = {
  "clearwake-deployer.json": "CLEARWAKE_DEPLOYER",
  "publisher-0.json": "CLEARWAKE_PUBLISHER_0",
  "publisher-1.json": "CLEARWAKE_PUBLISHER_1",
  "publisher-2.json": "CLEARWAKE_PUBLISHER_2",
  "publisher-3.json": "CLEARWAKE_PUBLISHER_3",
};

export function connection() {
  return new Connection(RPC, "confirmed");
}

function keypairFromJson(raw: string) {
  const parsed = JSON.parse(raw) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(parsed));
}

export function loadKey(name: string) {
  const fromEnv = process.env[KEY_ENV[name] ?? ""]?.trim();
  if (fromEnv) return keypairFromJson(fromEnv);
  return keypairFromJson(readFileSync(`${SECRETS}/${name}`, "utf8"));
}

export async function send(instructions: TransactionInstruction[], extra: Keypair[] = []) {
  const payer = loadKey("clearwake-deployer.json");
  const tx = new Transaction().add(...instructions);
  tx.feePayer = payer.publicKey;
  const latest = await connection().getLatestBlockhash("confirmed");
  tx.recentBlockhash = latest.blockhash;
  tx.sign(payer, ...extra);
  const rpc = connection();
  const signature = await rpc.sendRawTransaction(tx.serialize(), { skipPreflight: false });
  const result = await rpc.confirmTransaction({ signature, ...latest }, "confirmed");
  if (result.value.err) {
    throw new Error(`${signature} ${JSON.stringify(result.value.err)}`);
  }
  return signature;
}
