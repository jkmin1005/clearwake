import crypto from "node:crypto";
import {
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createBurnInstruction,
  createMintToInstruction,
  createTransferCheckedWithTransferHookInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { connection, loadKey, send } from "@/lib/chain/send";
import { explorerTx } from "@/lib/chain/program";
import {
  accruedInterestUsd,
  fromMicro,
  quoteBorrowCredit,
  quoteBorrowUsdc,
  quoteBuy,
  quoteShareToCredit,
  quoteShareToUsdc,
  round2,
  round4,
  toMicro,
  CREDIT_BORROW_APR,
  SHARE_TO_CREDIT_APR,
  SHARE_TO_USDC_APR,
  USDC_BORROW_APR,
} from "@/lib/carbon/math";
import {
  computeMintableQuotas,
  loadCarbonPrices,
  readCarbonConfig,
  readCarbonLedger,
  writeCarbonLedger,
} from "@/lib/carbon/store";
import type { CarbonAsset, CarbonLoan, LoanDirection, SharePoolId } from "@/lib/carbon/types";

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const INTENT_TTL_MS = 5 * 60 * 1000;

function memoIx(text: string, signer: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    programId: MEMO_PROGRAM_ID,
    keys: [{ pubkey: signer, isSigner: true, isWritable: false }],
    data: Buffer.from(text, "utf8"),
  });
}

function hmacSecret(): Buffer {
  const deployer = loadKey("clearwake-deployer.json");
  return crypto.createHash("sha256").update(deployer.secretKey).digest();
}

type IntentPayload =
  | {
      kind: "buy";
      exp: number;
      expectedMessageB64: string;
      requiresDeployerCoSign: true;
      wallet: string;
      asset: CarbonAsset;
      tonnes: number;
      priceUsd: number;
      feeUsd: number;
      totalUsd: number;
    }
  | {
      kind: "retire";
      exp: number;
      expectedMessageB64: string;
      requiresDeployerCoSign: false;
      wallet: string;
      asset: CarbonAsset;
      tonnes: number;
      beneficiary: string;
      purpose: string;
    }
  | {
      kind: "borrow";
      exp: number;
      expectedMessageB64: string;
      requiresDeployerCoSign: true;
      loanId: string;
      direction: LoanDirection;
      wallet: string;
      asset: CarbonAsset;
      borrowedTonnes: number;
      collateralUsdc: number;
      borrowedUsdc: number;
      collateralTonnes: number;
      collateralSharePoolId?: SharePoolId;
      collateralShareSymbol?: string;
      collateralShares?: number;
      apr: number;
      entryPriceUsd: number;
    }
  | {
      kind: "repay";
      exp: number;
      expectedMessageB64: string;
      requiresDeployerCoSign: true;
      loanId: string;
      wallet: string;
      interestPaidUsd: number;
    };

function signIntent(payload: IntentPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", hmacSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyIntent(token: string): IntentPayload {
  const parts = token.split(".");
  if (parts.length !== 2) throw new Error("유효하지 않은 트랜잭션 승인 토큰입니다.");
  const [body, sig] = parts;
  const expected = crypto.createHmac("sha256", hmacSecret()).update(body).digest("base64url");
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    throw new Error("트랜잭션 서명 검증에 실패했습니다.");
  }
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as IntentPayload;
  if (Date.now() > payload.exp) {
    throw new Error("트랜잭션 유효 시간이 만료되었습니다. 다시 시도해 주세요.");
  }
  return payload;
}

async function getTokenBalanceMicro(ata: PublicKey): Promise<bigint> {
  try {
    const info = await connection().getTokenAccountBalance(ata);
    return BigInt(info.value.amount);
  } catch {
    return BigInt(0);
  }
}

/** 1. Issue verified carbon credits on Solana Devnet (gated by 4-source MRV oracle status) */
export async function issueCarbonCredits(args: {
  reportId: string;
  tonnes: number;
  destination: "treasury" | "wallet";
  wallet?: string;
}) {
  const tonnes = round4(args.tonnes);
  if (!Number.isFinite(tonnes) || tonnes <= 0) {
    throw new Error("발행 수량은 0보다 커야 합니다.");
  }

  const config = readCarbonConfig();
  const ledger = readCarbonLedger();
  const quotas = computeMintableQuotas(ledger);
  const quota = quotas.find((q) => q.reportId === args.reportId);
  if (!quota) throw new Error("존재하지 않거나 배출권 발행 대상이 아닌 보고서입니다.");
  if (!quota.eligible) {
    throw new Error(quota.blockReason ?? "검증이 완료되지 않아 배출권을 발행할 수 없습니다.");
  }
  if (tonnes > quota.remainingTonnes + 1e-6) {
    throw new Error(`잔여 검증 한도(${quota.remainingTonnes.toLocaleString("ko-KR")} t)를 초과할 수 없습니다.`);
  }

  const assetCfg = config.assets[quota.asset];
  const deployer = loadKey("clearwake-deployer.json");
  const mintPubkey = new PublicKey(assetCfg.mint);
  const amountMicro = toMicro(tonnes);

  const instructions: TransactionInstruction[] = [];
  let recipientAddr = assetCfg.treasuryVault;

  if (args.destination === "wallet") {
    if (!args.wallet) throw new Error("지갑으로 직접 발행하려면 지갑을 먼저 연결해 주세요.");
    const owner = new PublicKey(args.wallet);
    const ata = getAssociatedTokenAddressSync(mintPubkey, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
    instructions.push(
      createAssociatedTokenAccountIdempotentInstruction(
        deployer.publicKey,
        ata,
        owner,
        mintPubkey,
        TOKEN_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID,
      ),
      createMintToInstruction(mintPubkey, ata, deployer.publicKey, amountMicro, [], TOKEN_PROGRAM_ID),
    );
    recipientAddr = owner.toBase58();
  } else {
    instructions.push(
      createMintToInstruction(
        mintPubkey,
        new PublicKey(assetCfg.treasuryVault),
        deployer.publicKey,
        amountMicro,
        [],
        TOKEN_PROGRAM_ID,
      ),
    );
  }

  instructions.push(
    memoIx(`CLEARWAKE:ISSUE:${quota.reportId}:${assetCfg.symbol}:${tonnes.toFixed(2)}t`, deployer.publicKey),
  );

  const signature = await send(instructions);
  const record = {
    id: `iss-${Date.now().toString(36)}`,
    reportId: quota.reportId,
    poolId: quota.poolId,
    poolName: quota.poolName,
    asset: quota.asset,
    tonnes,
    recipient: recipientAddr,
    destination: args.destination,
    issuer: args.wallet || deployer.publicKey.toBase58(),
    txSignature: signature,
    createdAt: new Date().toISOString(),
  };

  ledger.issuances.push(record);
  writeCarbonLedger(ledger);

  return {
    signature,
    explorer: explorerTx(signature),
    record,
  };
}

/** 2. Prepare atomic spot purchase transaction (user pays USDC, treasury delivers cwEUA/cwKAU) */
export async function prepareBuyCarbonTx(args: {
  wallet: string;
  asset: CarbonAsset;
  tonnes: number;
}) {
  const owner = new PublicKey(args.wallet);
  const config = readCarbonConfig();
  const assetCfg = config.assets[args.asset];
  const prices = await loadCarbonPrices();
  const quote = quoteBuy(args.tonnes, prices[args.asset].priceUsd);
  if (quote.tonnes <= 0) throw new Error("매입 수량은 0보다 커야 합니다.");

  const deployer = loadKey("clearwake-deployer.json");
  const creditMint = new PublicKey(assetCfg.mint);
  const usdcMint = new PublicKey(config.usdcMint);
  const treasuryVault = new PublicKey(assetCfg.treasuryVault);
  const usdcMarketVault = new PublicKey(config.usdcMarketVault);

  const userUsdcAta = getAssociatedTokenAddressSync(usdcMint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const userCreditAta = getAssociatedTokenAddressSync(creditMint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);

  const creditMicro = toMicro(quote.tonnes);
  const usdcMicro = toMicro(quote.totalUsd);

  const [treasuryBal, userUsdcBal] = await Promise.all([
    getTokenBalanceMicro(treasuryVault),
    getTokenBalanceMicro(userUsdcAta),
  ]);

  if (treasuryBal < creditMicro) {
    throw new Error(
      `현재 시장 금고에 매입 가능한 ${assetCfg.symbol} 재고(${fromMicro(treasuryBal).toLocaleString("ko-KR")} t)가 부족합니다. 먼저 [발행] 탭에서 추가 발행해 주세요.`,
    );
  }
  if (userUsdcBal < usdcMicro) {
    throw new Error(
      `지갑 USDC 잔액(${fromMicro(userUsdcBal).toLocaleString("ko-KR")} USDC)이 부족합니다. 필요 금액: ${quote.totalUsd.toLocaleString("ko-KR")} USDC`,
    );
  }

  const latest = await connection().getLatestBlockhash("confirmed");
  const tx = new Transaction({
    feePayer: owner,
    recentBlockhash: latest.blockhash,
  }).add(
    createAssociatedTokenAccountIdempotentInstruction(
      owner,
      userCreditAta,
      owner,
      creditMint,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    ),
    createTransferInstruction(userUsdcAta, usdcMarketVault, owner, usdcMicro, [], TOKEN_PROGRAM_ID),
    createTransferInstruction(treasuryVault, userCreditAta, deployer.publicKey, creditMicro, [], TOKEN_PROGRAM_ID),
    memoIx(`CLEARWAKE:BUY:${assetCfg.symbol}:${quote.tonnes}t@${quote.priceUsd}USD`, owner),
  );

  const messageB64 = tx.serializeMessage().toString("base64");
  const txBase64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");

  const intentToken = signIntent({
    kind: "buy",
    exp: Date.now() + INTENT_TTL_MS,
    expectedMessageB64: messageB64,
    requiresDeployerCoSign: true,
    wallet: owner.toBase58(),
    asset: args.asset,
    tonnes: quote.tonnes,
    priceUsd: quote.priceUsd,
    feeUsd: quote.feeUsd,
    totalUsd: quote.totalUsd,
  });

  return { txBase64, intentToken, quote };
}

/** 3. Prepare on-chain carbon credit retirement (burn) transaction */
export async function prepareRetireCarbonTx(args: {
  wallet: string;
  asset: CarbonAsset;
  tonnes: number;
  beneficiary: string;
  purpose: string;
}) {
  const owner = new PublicKey(args.wallet);
  const tonnes = round4(args.tonnes);
  if (!Number.isFinite(tonnes) || tonnes <= 0) throw new Error("소각 수량은 0보다 커야 합니다.");

  const config = readCarbonConfig();
  const assetCfg = config.assets[args.asset];
  const creditMint = new PublicKey(assetCfg.mint);
  const userCreditAta = getAssociatedTokenAddressSync(creditMint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const creditMicro = toMicro(tonnes);

  const userBal = await getTokenBalanceMicro(userCreditAta);
  if (userBal < creditMicro) {
    throw new Error(`보유 중인 ${assetCfg.symbol}(${fromMicro(userBal).toLocaleString("ko-KR")} t)이 부족합니다.`);
  }

  const beneficiary = (args.beneficiary || owner.toBase58().slice(0, 12)).trim().slice(0, 60);
  const purpose = (args.purpose || "해운 탄소배출 상쇄 소각").trim().slice(0, 80);

  const latest = await connection().getLatestBlockhash("confirmed");
  const tx = new Transaction({
    feePayer: owner,
    recentBlockhash: latest.blockhash,
  }).add(
    createBurnInstruction(userCreditAta, creditMint, owner, creditMicro, [], TOKEN_PROGRAM_ID),
    memoIx(`CLEARWAKE:RETIRE:${assetCfg.symbol}:${tonnes}t:${beneficiary}`, owner),
  );

  const messageB64 = tx.serializeMessage().toString("base64");
  const txBase64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");

  const intentToken = signIntent({
    kind: "retire",
    exp: Date.now() + INTENT_TTL_MS,
    expectedMessageB64: messageB64,
    requiresDeployerCoSign: false,
    wallet: owner.toBase58(),
    asset: args.asset,
    tonnes,
    beneficiary,
    purpose,
  });

  return { txBase64, intentToken };
}

/** 4. Prepare atomic collateralized borrow transaction (USDC, Carbon Credit, OR Equipment RWA Share collateral!) */
export async function prepareBorrowTx(args: {
  wallet: string;
  direction: LoanDirection;
  asset: CarbonAsset;
  borrowAmount: number;
  collateralAmount: number;
  sharePoolId?: SharePoolId;
}) {
  const owner = new PublicKey(args.wallet);
  const config = readCarbonConfig();
  const assetCfg = config.assets[args.asset];
  const prices = await loadCarbonPrices();
  const priceUsd = prices[args.asset].priceUsd;
  const deployer = loadKey("clearwake-deployer.json");
  const conn = connection();

  const creditMint = new PublicKey(assetCfg.mint);
  const usdcMint = new PublicKey(config.usdcMint);
  const treasuryVault = new PublicKey(assetCfg.treasuryVault);
  const creditCollateralVault = new PublicKey(assetCfg.collateralVault);
  const usdcMarketVault = new PublicKey(config.usdcMarketVault);
  const usdcCollateralVault = new PublicKey(config.usdcCollateralVault);

  const userUsdcAta = getAssociatedTokenAddressSync(usdcMint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const userCreditAta = getAssociatedTokenAddressSync(creditMint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);

  const loanId = `LN-${Date.now().toString(36).toUpperCase()}`;
  const latest = await conn.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: owner, recentBlockhash: latest.blockhash });

  if (args.direction === "borrow-credit") {
    const quote = quoteBorrowCredit(args.borrowAmount, args.collateralAmount, priceUsd);
    if (!quote.valid) throw new Error(quote.reason ?? "차입 조건을 확인해 주세요.");

    const borrowTonnes = round4(args.borrowAmount);
    const collatUsdc = round2(args.collateralAmount);
    const borrowMicro = toMicro(borrowTonnes);
    const collatMicro = toMicro(collatUsdc);

    const [treasuryBal, userUsdcBal] = await Promise.all([
      getTokenBalanceMicro(treasuryVault),
      getTokenBalanceMicro(userUsdcAta),
    ]);
    if (treasuryBal < borrowMicro) {
      throw new Error(`차입 가능한 ${assetCfg.symbol} 금고 재고(${fromMicro(treasuryBal).toLocaleString("ko-KR")} t)가 부족합니다.`);
    }
    if (userUsdcBal < collatMicro) {
      throw new Error(`담보용 USDC 잔액(${fromMicro(userUsdcBal).toLocaleString("ko-KR")} USDC)이 부족합니다.`);
    }

    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(owner, userCreditAta, owner, creditMint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
      createTransferInstruction(userUsdcAta, usdcCollateralVault, owner, collatMicro, [], TOKEN_PROGRAM_ID),
      createTransferInstruction(treasuryVault, userCreditAta, deployer.publicKey, borrowMicro, [], TOKEN_PROGRAM_ID),
      memoIx(`CLEARWAKE:BORROW_CREDIT:${loanId}:${assetCfg.symbol}:${borrowTonnes}t:COLLAT=${collatUsdc}USDC`, owner),
    );

    const messageB64 = tx.serializeMessage().toString("base64");
    const txBase64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
    const intentToken = signIntent({
      kind: "borrow",
      exp: Date.now() + INTENT_TTL_MS,
      expectedMessageB64: messageB64,
      requiresDeployerCoSign: true,
      loanId,
      direction: "borrow-credit",
      wallet: owner.toBase58(),
      asset: args.asset,
      borrowedTonnes: borrowTonnes,
      collateralUsdc: collatUsdc,
      borrowedUsdc: 0,
      collateralTonnes: 0,
      apr: CREDIT_BORROW_APR,
      entryPriceUsd: priceUsd,
    });
    return { txBase64, intentToken, loanId, quote };
  }

  if (args.direction === "borrow-usdc") {
    const quote = quoteBorrowUsdc(args.collateralAmount, args.borrowAmount, priceUsd);
    if (!quote.valid) throw new Error(quote.reason ?? "차입 조건을 확인해 주세요.");

    const collatTonnes = round4(args.collateralAmount);
    const borrowUsdc = round2(args.borrowAmount);
    const collatMicro = toMicro(collatTonnes);
    const borrowMicro = toMicro(borrowUsdc);

    const [usdcVaultBal, userCreditBal] = await Promise.all([
      getTokenBalanceMicro(usdcMarketVault),
      getTokenBalanceMicro(userCreditAta),
    ]);
    if (usdcVaultBal < borrowMicro) {
      throw new Error(`유동성 금고 USDC 잔액(${fromMicro(usdcVaultBal).toLocaleString("ko-KR")} USDC)이 부족합니다.`);
    }
    if (userCreditBal < collatMicro) {
      throw new Error(`담보용 ${assetCfg.symbol} 잔액(${fromMicro(userCreditBal).toLocaleString("ko-KR")} t)이 부족합니다.`);
    }

    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(owner, userUsdcAta, owner, usdcMint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
      createTransferInstruction(userCreditAta, creditCollateralVault, owner, collatMicro, [], TOKEN_PROGRAM_ID),
      createTransferInstruction(usdcMarketVault, userUsdcAta, deployer.publicKey, borrowMicro, [], TOKEN_PROGRAM_ID),
      memoIx(`CLEARWAKE:BORROW_USDC:${loanId}:${assetCfg.symbol}:${collatTonnes}t:DEBT=${borrowUsdc}USDC`, owner),
    );

    const messageB64 = tx.serializeMessage().toString("base64");
    const txBase64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
    const intentToken = signIntent({
      kind: "borrow",
      exp: Date.now() + INTENT_TTL_MS,
      expectedMessageB64: messageB64,
      requiresDeployerCoSign: true,
      loanId,
      direction: "borrow-usdc",
      wallet: owner.toBase58(),
      asset: args.asset,
      borrowedTonnes: 0,
      collateralUsdc: 0,
      borrowedUsdc: borrowUsdc,
      collateralTonnes: collatTonnes,
      apr: USDC_BORROW_APR,
      entryPriceUsd: priceUsd,
    });
    return { txBase64, intentToken, loanId, quote };
  }

  // Equipment RWA Share Collateral (Token-2022 with KYC Transfer Hook): share-to-credit OR share-to-usdc
  const sharePoolId: SharePoolId = args.sharePoolId ?? "sc-connector";
  const shareCfg = config.shareCollaterals?.[sharePoolId];
  if (!shareCfg) throw new Error("지원하지 않는 설비 리스 증서 담보입니다.");

  const shareMint = new PublicKey(shareCfg.shareMint);
  const shareEscrowVault = new PublicKey(shareCfg.collateralVault);
  const userShareAta = getAssociatedTokenAddressSync(
    shareMint,
    owner,
    false,
    TOKEN_2022_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID,
  );

  const collatShares = round2(args.collateralAmount);
  const collatShareMicro = toMicro(collatShares);
  const userShareBal = await getTokenBalanceMicro(userShareAta);
  if (userShareBal < collatShareMicro) {
    throw new Error(
      `보유 중인 ${shareCfg.symbol} 증서(${fromMicro(userShareBal).toLocaleString("ko-KR")}개)가 부족합니다. 먼저 설비 풀에서 ${shareCfg.symbol} 증서를 매입해 주세요.`,
    );
  }

  const shareDepositIx = await createTransferCheckedWithTransferHookInstruction(
    conn,
    userShareAta,
    shareMint,
    shareEscrowVault,
    owner,
    collatShareMicro,
    6,
    [],
    "confirmed",
    TOKEN_2022_PROGRAM_ID,
  );

  if (args.direction === "share-to-credit") {
    const quote = quoteShareToCredit(args.borrowAmount, collatShares, priceUsd, shareCfg.unitPriceUsd);
    if (!quote.valid) throw new Error(quote.reason ?? "차입 조건을 확인해 주세요.");

    const borrowTonnes = round4(args.borrowAmount);
    const borrowMicro = toMicro(borrowTonnes);
    const treasuryBal = await getTokenBalanceMicro(treasuryVault);
    if (treasuryBal < borrowMicro) {
      throw new Error(`차입 가능한 ${assetCfg.symbol} 금고 재고(${fromMicro(treasuryBal).toLocaleString("ko-KR")} t)가 부족합니다.`);
    }

    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(owner, userCreditAta, owner, creditMint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
      shareDepositIx,
      createTransferInstruction(treasuryVault, userCreditAta, deployer.publicKey, borrowMicro, [], TOKEN_PROGRAM_ID),
      memoIx(`CLEARWAKE:BORROW_SHARE_CREDIT:${loanId}:${shareCfg.symbol}=${collatShares}->${assetCfg.symbol}=${borrowTonnes}t`, owner),
    );

    const messageB64 = tx.serializeMessage().toString("base64");
    const txBase64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
    const intentToken = signIntent({
      kind: "borrow",
      exp: Date.now() + INTENT_TTL_MS,
      expectedMessageB64: messageB64,
      requiresDeployerCoSign: true,
      loanId,
      direction: "share-to-credit",
      wallet: owner.toBase58(),
      asset: args.asset,
      borrowedTonnes: borrowTonnes,
      collateralUsdc: 0,
      borrowedUsdc: 0,
      collateralTonnes: 0,
      collateralSharePoolId: sharePoolId,
      collateralShareSymbol: shareCfg.symbol,
      collateralShares: collatShares,
      apr: SHARE_TO_CREDIT_APR,
      entryPriceUsd: priceUsd,
    });
    return { txBase64, intentToken, loanId, quote };
  }

  // share-to-usdc
  const quote = quoteShareToUsdc(collatShares, args.borrowAmount, shareCfg.unitPriceUsd);
  if (!quote.valid) throw new Error(quote.reason ?? "차입 조건을 확인해 주세요.");

  const borrowUsdc = round2(args.borrowAmount);
  const borrowMicro = toMicro(borrowUsdc);
  const usdcVaultBal = await getTokenBalanceMicro(usdcMarketVault);
  if (usdcVaultBal < borrowMicro) {
    throw new Error(`유동성 금고 USDC 잔액(${fromMicro(usdcVaultBal).toLocaleString("ko-KR")} USDC)이 부족합니다.`);
  }

  tx.add(
    createAssociatedTokenAccountIdempotentInstruction(owner, userUsdcAta, owner, usdcMint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
    shareDepositIx,
    createTransferInstruction(usdcMarketVault, userUsdcAta, deployer.publicKey, borrowMicro, [], TOKEN_PROGRAM_ID),
    memoIx(`CLEARWAKE:BORROW_SHARE_USDC:${loanId}:${shareCfg.symbol}=${collatShares}->${borrowUsdc}USDC`, owner),
  );

  const messageB64 = tx.serializeMessage().toString("base64");
  const txBase64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
  const intentToken = signIntent({
    kind: "borrow",
    exp: Date.now() + INTENT_TTL_MS,
    expectedMessageB64: messageB64,
    requiresDeployerCoSign: true,
    loanId,
    direction: "share-to-usdc",
    wallet: owner.toBase58(),
    asset: args.asset,
    borrowedTonnes: 0,
    collateralUsdc: 0,
    borrowedUsdc: borrowUsdc,
    collateralTonnes: 0,
    collateralSharePoolId: sharePoolId,
    collateralShareSymbol: shareCfg.symbol,
    collateralShares: collatShares,
    apr: SHARE_TO_USDC_APR,
    entryPriceUsd: priceUsd,
  });
  return { txBase64, intentToken, loanId, quote };
}

/** 5. Prepare atomic repay + full collateral release transaction (supports all 4 directions incl. Token-2022 Transfer Hook return) */
export async function prepareRepayTx(args: { wallet: string; loanId: string }) {
  const owner = new PublicKey(args.wallet);
  const config = readCarbonConfig();
  const ledger = readCarbonLedger();
  const loan = ledger.loans.find((l) => l.id === args.loanId);
  if (!loan) throw new Error("차입 포지션을 찾을 수 없습니다.");
  if (loan.status !== "active") throw new Error("이미 상환 완료된 차입 포지션입니다.");
  if (loan.borrower !== owner.toBase58()) throw new Error("본인 지갑의 차입 포지션만 상환할 수 있습니다.");

  const assetCfg = config.assets[loan.asset];
  const prices = await loadCarbonPrices();
  const priceUsd = prices[loan.asset].priceUsd;
  const deployer = loadKey("clearwake-deployer.json");
  const conn = connection();

  const borrowsCredit = loan.direction === "borrow-credit" || loan.direction === "share-to-credit";
  const principalUsd = borrowsCredit ? loan.borrowedTonnes * priceUsd : loan.borrowedUsdc;
  const interestUsd = accruedInterestUsd(principalUsd, loan.apr, loan.openedAt);

  const creditMint = new PublicKey(assetCfg.mint);
  const usdcMint = new PublicKey(config.usdcMint);
  const treasuryVault = new PublicKey(assetCfg.treasuryVault);
  const creditCollateralVault = new PublicKey(assetCfg.collateralVault);
  const usdcMarketVault = new PublicKey(config.usdcMarketVault);
  const usdcCollateralVault = new PublicKey(config.usdcCollateralVault);

  const userUsdcAta = getAssociatedTokenAddressSync(usdcMint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const userCreditAta = getAssociatedTokenAddressSync(creditMint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);

  const latest = await conn.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: owner, recentBlockhash: latest.blockhash });

  if (loan.direction === "borrow-credit") {
    const repayCreditMicro = toMicro(loan.borrowedTonnes);
    const interestMicro = toMicro(interestUsd);
    const returnCollatMicro = toMicro(loan.collateralUsdc);

    const [userCreditBal, userUsdcBal] = await Promise.all([
      getTokenBalanceMicro(userCreditAta),
      getTokenBalanceMicro(userUsdcAta),
    ]);
    if (userCreditBal < repayCreditMicro) {
      throw new Error(`상환할 ${assetCfg.symbol}(${loan.borrowedTonnes} t)이 부족합니다.`);
    }
    if (userUsdcBal < interestMicro) {
      throw new Error(`이자 납부용 USDC(${interestUsd.toFixed(2)} USDC)가 부족합니다.`);
    }

    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(owner, userUsdcAta, owner, usdcMint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
      createTransferInstruction(userCreditAta, treasuryVault, owner, repayCreditMicro, [], TOKEN_PROGRAM_ID),
      createTransferInstruction(userUsdcAta, usdcMarketVault, owner, interestMicro, [], TOKEN_PROGRAM_ID),
      createTransferInstruction(usdcCollateralVault, userUsdcAta, deployer.publicKey, returnCollatMicro, [], TOKEN_PROGRAM_ID),
      memoIx(`CLEARWAKE:REPAY_CREDIT:${loan.id}:INT=${interestUsd}USDC`, owner),
    );
  } else if (loan.direction === "borrow-usdc") {
    const repayUsdcTotal = round2(loan.borrowedUsdc + interestUsd);
    const repayUsdcMicro = toMicro(repayUsdcTotal);
    const returnCreditMicro = toMicro(loan.collateralTonnes);

    const userUsdcBal = await getTokenBalanceMicro(userUsdcAta);
    if (userUsdcBal < repayUsdcMicro) {
      throw new Error(`상환할 원리금(${repayUsdcTotal.toLocaleString("ko-KR")} USDC)이 부족합니다.`);
    }

    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(owner, userCreditAta, owner, creditMint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
      createTransferInstruction(userUsdcAta, usdcMarketVault, owner, repayUsdcMicro, [], TOKEN_PROGRAM_ID),
      createTransferInstruction(creditCollateralVault, userCreditAta, deployer.publicKey, returnCreditMicro, [], TOKEN_PROGRAM_ID),
      memoIx(`CLEARWAKE:REPAY_USDC:${loan.id}:TOTAL=${repayUsdcTotal}USDC`, owner),
    );
  } else {
    // share-to-credit OR share-to-usdc: return Token-2022 equipment share through KYC Transfer Hook
    const sharePoolId = loan.collateralSharePoolId ?? "sc-connector";
    const shareCfg = config.shareCollaterals?.[sharePoolId];
    if (!shareCfg) throw new Error("담보 설비 증서 정보를 찾을 수 없습니다.");

    const shareMint = new PublicKey(shareCfg.shareMint);
    const shareEscrowVault = new PublicKey(shareCfg.collateralVault);
    const userShareAta = getAssociatedTokenAddressSync(
      shareMint,
      owner,
      false,
      TOKEN_2022_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    );
    const returnShareMicro = toMicro(loan.collateralShares ?? 0);

    const shareReturnIx = await createTransferCheckedWithTransferHookInstruction(
      conn,
      shareEscrowVault,
      shareMint,
      userShareAta,
      deployer.publicKey,
      returnShareMicro,
      6,
      [],
      "confirmed",
      TOKEN_2022_PROGRAM_ID,
    );

    if (loan.direction === "share-to-credit") {
      const repayCreditMicro = toMicro(loan.borrowedTonnes);
      const interestMicro = toMicro(interestUsd);
      const [userCreditBal, userUsdcBal] = await Promise.all([
        getTokenBalanceMicro(userCreditAta),
        getTokenBalanceMicro(userUsdcAta),
      ]);
      if (userCreditBal < repayCreditMicro) {
        throw new Error(`상환할 ${assetCfg.symbol}(${loan.borrowedTonnes} t)이 부족합니다.`);
      }
      if (userUsdcBal < interestMicro) {
        throw new Error(`이자 납부용 USDC(${interestUsd.toFixed(2)} USDC)가 부족합니다.`);
      }
      tx.add(
        createAssociatedTokenAccountIdempotentInstruction(owner, userShareAta, owner, shareMint, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
        createTransferInstruction(userCreditAta, treasuryVault, owner, repayCreditMicro, [], TOKEN_PROGRAM_ID),
        createTransferInstruction(userUsdcAta, usdcMarketVault, owner, interestMicro, [], TOKEN_PROGRAM_ID),
        shareReturnIx,
        memoIx(`CLEARWAKE:REPAY_SHARE_CREDIT:${loan.id}:INT=${interestUsd}USDC`, owner),
      );
    } else {
      const repayUsdcTotal = round2(loan.borrowedUsdc + interestUsd);
      const repayUsdcMicro = toMicro(repayUsdcTotal);
      const userUsdcBal = await getTokenBalanceMicro(userUsdcAta);
      if (userUsdcBal < repayUsdcMicro) {
        throw new Error(`상환할 원리금(${repayUsdcTotal.toLocaleString("ko-KR")} USDC)이 부족합니다.`);
      }
      tx.add(
        createAssociatedTokenAccountIdempotentInstruction(owner, userShareAta, owner, shareMint, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
        createTransferInstruction(userUsdcAta, usdcMarketVault, owner, repayUsdcMicro, [], TOKEN_PROGRAM_ID),
        shareReturnIx,
        memoIx(`CLEARWAKE:REPAY_SHARE_USDC:${loan.id}:TOTAL=${repayUsdcTotal}USDC`, owner),
      );
    }
  }

  const messageB64 = tx.serializeMessage().toString("base64");
  const txBase64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
  const intentToken = signIntent({
    kind: "repay",
    exp: Date.now() + INTENT_TTL_MS,
    expectedMessageB64: messageB64,
    requiresDeployerCoSign: true,
    loanId: loan.id,
    wallet: owner.toBase58(),
    interestPaidUsd: interestUsd,
  });

  return { txBase64, intentToken, interestUsd };
}

/** 6. Verify user-signed tx against HMAC intent, co-sign with deployer, broadcast, confirm, and persist */
export async function executeCarbonIntent(args: { signedTxBase64: string; intentToken: string }) {
  const intent = verifyIntent(args.intentToken);
  const raw = Buffer.from(args.signedTxBase64, "base64");
  const tx = Transaction.from(raw);

  const actualMessageB64 = tx.serializeMessage().toString("base64");
  if (actualMessageB64 !== intent.expectedMessageB64) {
    throw new Error("트랜잭션 내용이 변조되어 실행이 거부되었습니다.");
  }

  if (intent.requiresDeployerCoSign) {
    const deployer = loadKey("clearwake-deployer.json");
    tx.partialSign(deployer);
  }

  const conn = connection();
  const signature = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false });
  const latest = await conn.getLatestBlockhash("confirmed");
  const confirmation = await conn.confirmTransaction(
    {
      signature,
      blockhash: tx.recentBlockhash || latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    },
    "confirmed",
  );
  if (confirmation.value.err) {
    throw new Error(`온체인 실행 실패: ${JSON.stringify(confirmation.value.err)}`);
  }

  const ledger = readCarbonLedger();
  const now = new Date().toISOString();

  if (intent.kind === "buy") {
    const trade = {
      id: `trd-${Date.now().toString(36)}`,
      asset: intent.asset,
      wallet: intent.wallet,
      tonnes: intent.tonnes,
      priceUsd: intent.priceUsd,
      feeUsd: intent.feeUsd,
      totalUsd: intent.totalUsd,
      txSignature: signature,
      createdAt: now,
    };
    ledger.trades.push(trade);
    writeCarbonLedger(ledger);
    return { signature, explorer: explorerTx(signature), kind: intent.kind, record: trade };
  }

  if (intent.kind === "retire") {
    const retirement = {
      id: `ret-${Date.now().toString(36)}`,
      asset: intent.asset,
      wallet: intent.wallet,
      tonnes: intent.tonnes,
      beneficiary: intent.beneficiary,
      purpose: intent.purpose,
      txSignature: signature,
      createdAt: now,
    };
    ledger.retirements.push(retirement);
    writeCarbonLedger(ledger);
    return { signature, explorer: explorerTx(signature), kind: intent.kind, record: retirement };
  }

  if (intent.kind === "borrow") {
    const loan: CarbonLoan = {
      id: intent.loanId,
      direction: intent.direction,
      asset: intent.asset,
      borrower: intent.wallet,
      status: "active",
      borrowedTonnes: intent.borrowedTonnes,
      collateralUsdc: intent.collateralUsdc,
      borrowedUsdc: intent.borrowedUsdc,
      collateralTonnes: intent.collateralTonnes,
      collateralSharePoolId: intent.collateralSharePoolId,
      collateralShareSymbol: intent.collateralShareSymbol,
      collateralShares: intent.collateralShares,
      apr: intent.apr,
      entryPriceUsd: intent.entryPriceUsd,
      openTxSignature: signature,
      openedAt: now,
    };
    ledger.loans.push(loan);
    writeCarbonLedger(ledger);
    return { signature, explorer: explorerTx(signature), kind: intent.kind, record: loan };
  }

  const loan = ledger.loans.find((l) => l.id === intent.loanId);
  if (loan) {
    loan.status = "repaid";
    loan.repayTxSignature = signature;
    loan.interestPaidUsd = intent.interestPaidUsd;
    loan.repaidAt = now;
    writeCarbonLedger(ledger);
  }
  return { signature, explorer: explorerTx(signature), kind: intent.kind, record: loan ?? null };
}
