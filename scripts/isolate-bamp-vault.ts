import fs from "node:fs";
import path from "node:path";
import { Keypair, PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  createInitializeAccountInstruction,
  getAccountLenForMint,
  getMint,
} from "@solana/spl-token";
import { connection, loadKey, send } from "../lib/chain/send";

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

async function main() {
  const conn = connection();
  const deployer = loadKey("clearwake-deployer.json");
  const carbonPath = path.join(process.cwd(), "data/carbon.json");
  const carbon = JSON.parse(fs.readFileSync(carbonPath, "utf8"));

  const bampCfg = carbon.shareCollaterals["busan-amp"];
  const bampMint = new PublicKey(bampCfg.shareMint);
  const mintInfo = await getMint(conn, bampMint, "confirmed", TOKEN_2022_PROGRAM_ID);
  const space = getAccountLenForMint(mintInfo);
  const lamports = await conn.getMinimumBalanceForRentExemption(space);

  const vaultKp = Keypair.generate();
  const tx = await send(
    [
      SystemProgram.createAccount({
        fromPubkey: deployer.publicKey,
        newAccountPubkey: vaultKp.publicKey,
        lamports,
        space,
        programId: TOKEN_2022_PROGRAM_ID,
      }),
      createInitializeAccountInstruction(
        vaultKp.publicKey,
        bampMint,
        deployer.publicKey,
        TOKEN_2022_PROGRAM_ID,
      ),
      new TransactionInstruction({
        programId: MEMO_PROGRAM_ID,
        keys: [{ pubkey: deployer.publicKey, isSigner: true, isWritable: false }],
        data: Buffer.from("CLEARWAKE:ISOLATE_BAMP_COLLATERAL_ESCROW", "utf8"),
      }),
    ],
    [vaultKp],
  );

  const bal = await conn.getTokenAccountBalance(vaultKp.publicKey);
  console.log("New isolated BAMP collateral vault:", vaultKp.publicKey.toBase58());
  console.log("Space:", space, "Balance:", bal.value.uiAmountString, "Tx:", tx);

  carbon.shareCollaterals["busan-amp"].collateralVault = vaultKp.publicKey.toBase58();
  carbon.bampVaultIsolateTx = tx;
  fs.writeFileSync(carbonPath, JSON.stringify(carbon, null, 2) + "\n", "utf8");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
