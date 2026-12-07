import fs from "node:fs";
import path from "node:path";
import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { connection, loadKey, send } from "../lib/chain/send";
import { readChain } from "../lib/chain/file";
import { allowIx, allowPda } from "../lib/chain/program";

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

const SHARE_META: Record<string, { symbol: string; name: string; unitPriceUsd: number }> = {
  "sc-connector": { symbol: "SCC", name: "SC CONNECTOR 로터세일 증서", unitPriceUsd: 1.0 },
  estraden: { symbol: "EST", name: "ESTRADEN 로터세일 증서", unitPriceUsd: 1.0 },
  "pyxis-ocean": { symbol: "PYX", name: "PYXIS OCEAN 윈드윙 증서", unitPriceUsd: 1.0 },
  "busan-amp": { symbol: "BAMP", name: "HMM NURI · 부산항 AMP 증서", unitPriceUsd: 1.0 },
};

async function main() {
  const conn = connection();
  const chain = readChain();
  const deployer = loadKey("clearwake-deployer.json");
  const carbonPath = path.join(process.cwd(), "data/carbon.json");
  const carbon = JSON.parse(fs.readFileSync(carbonPath, "utf8"));

  const instructions: TransactionInstruction[] = [];

  // 1. Ensure deployer has a KYC allow PDA so Token-2022 Transfer Hook permits collateral deposits into escrow
  const [deployerAllow] = allowPda(deployer.publicKey);
  const existingAllow = await conn.getAccountInfo(deployerAllow);
  const scPool = chain.pools["sc-connector"];
  if (!existingAllow) {
    instructions.push(
      allowIx(deployer.publicKey, new PublicKey(scPool.state), deployerAllow, deployer.publicKey, scPool.id),
    );
    console.log("Adding KYC allow PDA for deployer escrow:", deployerAllow.toBase58());
  } else {
    console.log("Deployer KYC allow PDA already active:", deployerAllow.toBase58());
  }

  // 2. Ensure Token-2022 ATAs for all 4 equipment pool shareMints
  const shareCollaterals: Record<string, {
    poolId: string;
    symbol: string;
    name: string;
    shareMint: string;
    collateralVault: string;
    unitPriceUsd: number;
    decimals: number;
  }> = {};

  for (const [poolId, meta] of Object.entries(SHARE_META)) {
    const pool = chain.pools[poolId];
    if (!pool) continue;
    const mint = new PublicKey(pool.shareMint);
    const ata = getAssociatedTokenAddressSync(
      mint,
      deployer.publicKey,
      false,
      TOKEN_2022_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    );
    const existingAta = await conn.getAccountInfo(ata);
    if (!existingAta) {
      instructions.push(
        createAssociatedTokenAccountIdempotentInstruction(
          deployer.publicKey,
          ata,
          deployer.publicKey,
          mint,
          TOKEN_2022_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID,
        ),
      );
      console.log(`Creating Token-2022 escrow vault for ${meta.symbol}: ${ata.toBase58()}`);
    } else {
      console.log(`Token-2022 escrow vault exists for ${meta.symbol}: ${ata.toBase58()}`);
    }
    shareCollaterals[poolId] = {
      poolId,
      symbol: meta.symbol,
      name: meta.name,
      shareMint: pool.shareMint,
      collateralVault: ata.toBase58(),
      unitPriceUsd: meta.unitPriceUsd,
      decimals: 6,
    };
  }

  let initTx = "";
  if (instructions.length > 0) {
    instructions.push(
      new TransactionInstruction({
        programId: MEMO_PROGRAM_ID,
        keys: [{ pubkey: deployer.publicKey, isSigner: true, isWritable: false }],
        data: Buffer.from("CLEARWAKE:INIT_RWA_SHARE_COLLATERAL_VAULTS", "utf8"),
      }),
    );
    initTx = await send(instructions);
    console.log("Initialized Token-2022 RWA collateral vaults tx:", initTx);
  }

  carbon.shareCollaterals = shareCollaterals;
  if (initTx) carbon.shareCollateralInitTx = initTx;
  fs.writeFileSync(carbonPath, JSON.stringify(carbon, null, 2) + "\n", "utf8");
  console.log("Updated data/carbon.json with shareCollaterals:", Object.keys(shareCollaterals));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
