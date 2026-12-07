import fs from "node:fs";
import path from "node:path";
import { Keypair, PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import {
  ACCOUNT_SIZE,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  createInitializeAccountInstruction,
  createInitializeMint2Instruction,
  createMintToInstruction,
  getMinimumBalanceForRentExemptAccount,
  getMinimumBalanceForRentExemptMint,
} from "@solana/spl-token";
import { connection, loadKey, send } from "../lib/chain/send";
import { readChain } from "../lib/chain/file";

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

function memoIx(text: string, signer: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    programId: MEMO_PROGRAM_ID,
    keys: [{ pubkey: signer, isSigner: true, isWritable: false }],
    data: Buffer.from(text, "utf8"),
  });
}

async function createMintAndVaults(
  conn: ReturnType<typeof connection>,
  authority: Keypair,
  symbol: string,
) {
  const mintKp = Keypair.generate();
  const treasuryKp = Keypair.generate();
  const collateralKp = Keypair.generate();

  const [mintRent, accRent] = await Promise.all([
    getMinimumBalanceForRentExemptMint(conn),
    getMinimumBalanceForRentExemptAccount(conn),
  ]);

  const sig = await send(
    [
      SystemProgram.createAccount({
        fromPubkey: authority.publicKey,
        newAccountPubkey: mintKp.publicKey,
        lamports: mintRent,
        space: MINT_SIZE,
        programId: TOKEN_PROGRAM_ID,
      }),
      createInitializeMint2Instruction(mintKp.publicKey, 6, authority.publicKey, null, TOKEN_PROGRAM_ID),
      SystemProgram.createAccount({
        fromPubkey: authority.publicKey,
        newAccountPubkey: treasuryKp.publicKey,
        lamports: accRent,
        space: ACCOUNT_SIZE,
        programId: TOKEN_PROGRAM_ID,
      }),
      createInitializeAccountInstruction(treasuryKp.publicKey, mintKp.publicKey, authority.publicKey, TOKEN_PROGRAM_ID),
      SystemProgram.createAccount({
        fromPubkey: authority.publicKey,
        newAccountPubkey: collateralKp.publicKey,
        lamports: accRent,
        space: ACCOUNT_SIZE,
        programId: TOKEN_PROGRAM_ID,
      }),
      createInitializeAccountInstruction(collateralKp.publicKey, mintKp.publicKey, authority.publicKey, TOKEN_PROGRAM_ID),
      memoIx(`CLEARWAKE:INIT_CARBON_MINT:${symbol}`, authority.publicKey),
    ],
    [mintKp, treasuryKp, collateralKp],
  );

  return {
    mint: mintKp.publicKey.toBase58(),
    treasuryVault: treasuryKp.publicKey.toBase58(),
    collateralVault: collateralKp.publicKey.toBase58(),
    initTx: sig,
  };
}

async function main() {
  const conn = connection();
  const chain = readChain();
  const deployer = loadKey("clearwake-deployer.json");
  const usdcMint = new PublicKey(chain.usdcMint);

  console.log("Deployer:", deployer.publicKey.toBase58());
  console.log("USDC Mint:", usdcMint.toBase58());

  const eua = await createMintAndVaults(conn, deployer, "cwEUA");
  console.log("Initialized cwEUA:", eua);

  const kau = await createMintAndVaults(conn, deployer, "cwKAU");
  console.log("Initialized cwKAU:", kau);

  // Create dedicated USDC market liquidity vault + USDC collateral escrow vault
  const usdcMarketKp = Keypair.generate();
  const usdcCollateralKp = Keypair.generate();
  const accRent = await getMinimumBalanceForRentExemptAccount(conn);

  const usdcInitTx = await send(
    [
      SystemProgram.createAccount({
        fromPubkey: deployer.publicKey,
        newAccountPubkey: usdcMarketKp.publicKey,
        lamports: accRent,
        space: ACCOUNT_SIZE,
        programId: TOKEN_PROGRAM_ID,
      }),
      createInitializeAccountInstruction(usdcMarketKp.publicKey, usdcMint, deployer.publicKey, TOKEN_PROGRAM_ID),
      SystemProgram.createAccount({
        fromPubkey: deployer.publicKey,
        newAccountPubkey: usdcCollateralKp.publicKey,
        lamports: accRent,
        space: ACCOUNT_SIZE,
        programId: TOKEN_PROGRAM_ID,
      }),
      createInitializeAccountInstruction(usdcCollateralKp.publicKey, usdcMint, deployer.publicKey, TOKEN_PROGRAM_ID),
      // Seed 250,000 test USDC into protocol market/lending liquidity vault
      createMintToInstruction(
        usdcMint,
        usdcMarketKp.publicKey,
        deployer.publicKey,
        BigInt(250_000) * BigInt(1_000_000),
        [],
        TOKEN_PROGRAM_ID,
      ),
      memoIx("CLEARWAKE:INIT_USDC_CARBON_VAULTS:250000USDC", deployer.publicKey),
    ],
    [usdcMarketKp, usdcCollateralKp],
  );
  console.log("Initialized USDC vaults:", usdcInitTx);

  // Genesis verified issuance into treasury vaults so spot buy & credit borrow have live Devnet inventory
  const genesisEuaTx = await send([
    createMintToInstruction(
      new PublicKey(eua.mint),
      new PublicKey(eua.treasuryVault),
      deployer.publicKey,
      BigInt(500) * BigInt(1_000_000),
      [],
      TOKEN_PROGRAM_ID,
    ),
    memoIx("CLEARWAKE:ISSUE:sc-2026:cwEUA:500.00t:GENESIS", deployer.publicKey),
  ]);
  console.log("Genesis cwEUA 500t issued:", genesisEuaTx);

  const genesisKauTx = await send([
    createMintToInstruction(
      new PublicKey(kau.mint),
      new PublicKey(kau.treasuryVault),
      deployer.publicKey,
      BigInt(100) * BigInt(1_000_000),
      [],
      TOKEN_PROGRAM_ID,
    ),
    memoIx("CLEARWAKE:ISSUE:busan-2026:cwKAU:100.00t:GENESIS", deployer.publicKey),
  ]);
  console.log("Genesis cwKAU 100t issued:", genesisKauTx);

  const config = {
    cluster: "devnet",
    authority: deployer.publicKey.toBase58(),
    usdcMint: usdcMint.toBase58(),
    usdcMarketVault: usdcMarketKp.publicKey.toBase58(),
    usdcCollateralVault: usdcCollateralKp.publicKey.toBase58(),
    usdcInitTx,
    createdAt: new Date().toISOString(),
    assets: {
      EUA: {
        symbol: "cwEUA",
        name: "EU ETS 해양 감축 배출권",
        regime: "EU ETS",
        decimals: 6,
        ...eua,
        genesisIssuanceTx: genesisEuaTx,
      },
      KAU: {
        symbol: "cwKAU",
        name: "K-ETS 부산항 AMP 배출권",
        regime: "K-ETS",
        decimals: 6,
        ...kau,
        genesisIssuanceTx: genesisKauTx,
      },
    },
  };

  fs.writeFileSync(path.join(process.cwd(), "data/carbon.json"), JSON.stringify(config, null, 2) + "\n", "utf8");

  const now = new Date().toISOString();
  const initialLedger = {
    version: 1,
    updatedAt: now,
    issuances: [
      {
        id: "iss-genesis-eua",
        reportId: "sc-2026",
        poolId: "sc-connector",
        poolName: "SC CONNECTOR",
        asset: "EUA",
        tonnes: 500,
        recipient: eua.treasuryVault,
        destination: "treasury",
        issuer: deployer.publicKey.toBase58(),
        txSignature: genesisEuaTx,
        createdAt: now,
      },
      {
        id: "iss-genesis-kau",
        reportId: "busan-2026",
        poolId: "busan-amp",
        poolName: "HMM NURI · 부산항 AMP",
        asset: "KAU",
        tonnes: 100,
        recipient: kau.treasuryVault,
        destination: "treasury",
        issuer: deployer.publicKey.toBase58(),
        txSignature: genesisKauTx,
        createdAt: now,
      },
    ],
    trades: [],
    retirements: [],
    loans: [],
  };

  const stateDir = process.env.CLEARWAKE_STATE_DIR || "/opt/clearwake/state";
  fs.mkdirSync(stateDir, { recursive: true });
  const ledgerPath = path.join(stateDir, "carbon-ledger.json");
  fs.writeFileSync(ledgerPath, JSON.stringify(initialLedger, null, 2) + "\n", "utf8");
  console.log("Wrote data/carbon.json and", ledgerPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
