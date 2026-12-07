import type { CarbonLoan, EnrichedLoan } from "@/lib/carbon/types";

export const BUY_FEE_BPS = 25; // 0.25%
export const CREDIT_BORROW_APR = 0.045; // 4.5% APR (USDC -> cwEUA/cwKAU)
export const CREDIT_BORROW_MAX_LTV = 0.7; // 70% max initial LTV
export const CREDIT_BORROW_LIQ_LTV = 0.85; // 85% liquidation LTV

export const USDC_BORROW_APR = 0.062; // 6.2% APR (cwEUA/cwKAU -> USDC)
export const USDC_BORROW_MAX_LTV = 0.65; // 65% max initial LTV
export const USDC_BORROW_LIQ_LTV = 0.82; // 82% liquidation LTV

export const SHARE_TO_CREDIT_APR = 0.048; // 4.8% APR (Equipment RWA Share -> cwEUA/cwKAU)
export const SHARE_TO_USDC_APR = 0.058; // 5.8% APR (Equipment RWA Share -> USDC)
export const SHARE_MAX_LTV = 0.6; // 60% max initial LTV
export const SHARE_LIQ_LTV = 0.8; // 80% liquidation LTV

export const MIN_INTEREST_USDC = 0.01;
const MICRO = 1_000_000;
const MS_PER_YEAR = 365 * 24 * 60 * 60 * 1000;

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

export function toMicro(amount: number): bigint {
  if (!Number.isFinite(amount) || amount < 0) return BigInt(0);
  return BigInt(Math.round(amount * MICRO));
}

export function fromMicro(base: bigint | string | number): number {
  return Number(base) / MICRO;
}

export function quoteBuy(tonnes: number, priceUsd: number) {
  const safeTonnes = Number.isFinite(tonnes) && tonnes > 0 ? tonnes : 0;
  const subtotalUsd = round2(safeTonnes * priceUsd);
  const feeUsd = round2((subtotalUsd * BUY_FEE_BPS) / 10_000);
  const totalUsd = round2(subtotalUsd + feeUsd);
  return {
    tonnes: round4(safeTonnes),
    priceUsd: round2(priceUsd),
    subtotalUsd,
    feeUsd,
    totalUsd,
    feeBps: BUY_FEE_BPS,
  };
}

export function quoteBorrowCredit(tonnes: number, collateralUsdc: number, priceUsd: number) {
  const safeTonnes = Number.isFinite(tonnes) && tonnes > 0 ? tonnes : 0;
  const safeCollat = Number.isFinite(collateralUsdc) && collateralUsdc > 0 ? collateralUsdc : 0;
  const debtValueUsd = round2(safeTonnes * priceUsd);
  const minCollateralUsdc = round2(debtValueUsd / CREDIT_BORROW_MAX_LTV);
  const ltv = safeCollat > 0 ? debtValueUsd / safeCollat : 0;
  const healthFactor = debtValueUsd > 0 ? (safeCollat * CREDIT_BORROW_LIQ_LTV) / debtValueUsd : 0;

  let reason: string | null = null;
  if (safeTonnes <= 0) reason = "차입할 배출권 수량을 입력해 주세요.";
  else if (safeCollat <= 0) reason = "담보 USDC 금액을 입력해 주세요.";
  else if (ltv > CREDIT_BORROW_MAX_LTV + 1e-6) {
    reason = `최대 담보인정비율(${Math.round(CREDIT_BORROW_MAX_LTV * 100)}%)을 초과했습니다. 최소 ${minCollateralUsdc.toLocaleString("ko-KR")} USDC 담보가 필요합니다.`;
  }

  return {
    debtValueUsd,
    collateralUsdc: round2(safeCollat),
    minCollateralUsdc,
    ltv: round4(ltv),
    maxLtv: CREDIT_BORROW_MAX_LTV,
    liqLtv: CREDIT_BORROW_LIQ_LTV,
    healthFactor: round2(healthFactor),
    apr: CREDIT_BORROW_APR,
    valid: reason === null,
    reason,
  };
}

export function quoteBorrowUsdc(collateralTonnes: number, borrowUsdc: number, priceUsd: number) {
  const safeCollatTonnes = Number.isFinite(collateralTonnes) && collateralTonnes > 0 ? collateralTonnes : 0;
  const safeBorrow = Number.isFinite(borrowUsdc) && borrowUsdc > 0 ? borrowUsdc : 0;
  const collateralValueUsd = round2(safeCollatTonnes * priceUsd);
  const maxBorrowUsdc = round2(collateralValueUsd * USDC_BORROW_MAX_LTV);
  const ltv = collateralValueUsd > 0 ? safeBorrow / collateralValueUsd : 0;
  const healthFactor = safeBorrow > 0 ? (collateralValueUsd * USDC_BORROW_LIQ_LTV) / safeBorrow : 0;

  let reason: string | null = null;
  if (safeCollatTonnes <= 0) reason = "담보로 예치할 배출권 수량을 입력해 주세요.";
  else if (safeBorrow <= 0) reason = "차입할 USDC 금액을 입력해 주세요.";
  else if (ltv > USDC_BORROW_MAX_LTV + 1e-6) {
    reason = `최대 담보인정비율(${Math.round(USDC_BORROW_MAX_LTV * 100)}%)을 초과했습니다. 최대 ${maxBorrowUsdc.toLocaleString("ko-KR")} USDC까지 차입 가능합니다.`;
  }

  return {
    collateralValueUsd,
    borrowUsdc: round2(safeBorrow),
    maxBorrowUsdc,
    ltv: round4(ltv),
    maxLtv: USDC_BORROW_MAX_LTV,
    liqLtv: USDC_BORROW_LIQ_LTV,
    healthFactor: round2(healthFactor),
    apr: USDC_BORROW_APR,
    valid: reason === null,
    reason,
  };
}

export function quoteShareToCredit(
  borrowTonnes: number,
  collateralShares: number,
  creditPriceUsd: number,
  shareUnitPriceUsd = 1.0,
) {
  const safeTonnes = Number.isFinite(borrowTonnes) && borrowTonnes > 0 ? borrowTonnes : 0;
  const safeShares = Number.isFinite(collateralShares) && collateralShares > 0 ? collateralShares : 0;
  const debtValueUsd = round2(safeTonnes * creditPriceUsd);
  const collateralValueUsd = round2(safeShares * shareUnitPriceUsd);
  const minCollateralShares = round2(debtValueUsd / (SHARE_MAX_LTV * shareUnitPriceUsd));
  const ltv = collateralValueUsd > 0 ? debtValueUsd / collateralValueUsd : 0;
  const healthFactor = debtValueUsd > 0 ? (collateralValueUsd * SHARE_LIQ_LTV) / debtValueUsd : 0;

  let reason: string | null = null;
  if (safeTonnes <= 0) reason = "차입할 배출권 수량을 입력해 주세요.";
  else if (safeShares <= 0) reason = "담보로 예치할 설비 증서 수량을 입력해 주세요.";
  else if (ltv > SHARE_MAX_LTV + 1e-6) {
    reason = `최대 담보인정비율(${Math.round(SHARE_MAX_LTV * 100)}%)을 초과했습니다. 최소 ${minCollateralShares.toLocaleString("ko-KR")}개 증서 담보가 필요합니다.`;
  }

  return {
    debtValueUsd,
    collateralValueUsd,
    minCollateralShares,
    ltv: round4(ltv),
    maxLtv: SHARE_MAX_LTV,
    liqLtv: SHARE_LIQ_LTV,
    healthFactor: round2(healthFactor),
    apr: SHARE_TO_CREDIT_APR,
    valid: reason === null,
    reason,
  };
}

export function quoteShareToUsdc(
  collateralShares: number,
  borrowUsdc: number,
  shareUnitPriceUsd = 1.0,
) {
  const safeShares = Number.isFinite(collateralShares) && collateralShares > 0 ? collateralShares : 0;
  const safeBorrow = Number.isFinite(borrowUsdc) && borrowUsdc > 0 ? borrowUsdc : 0;
  const collateralValueUsd = round2(safeShares * shareUnitPriceUsd);
  const maxBorrowUsdc = round2(collateralValueUsd * SHARE_MAX_LTV);
  const ltv = collateralValueUsd > 0 ? safeBorrow / collateralValueUsd : 0;
  const healthFactor = safeBorrow > 0 ? (collateralValueUsd * SHARE_LIQ_LTV) / safeBorrow : 0;

  let reason: string | null = null;
  if (safeShares <= 0) reason = "담보로 예치할 설비 증서 수량을 입력해 주세요.";
  else if (safeBorrow <= 0) reason = "차입할 USDC 금액을 입력해 주세요.";
  else if (ltv > SHARE_MAX_LTV + 1e-6) {
    reason = `최대 담보인정비율(${Math.round(SHARE_MAX_LTV * 100)}%)을 초과했습니다. 최대 ${maxBorrowUsdc.toLocaleString("ko-KR")} USDC까지 차입 가능합니다.`;
  }

  return {
    collateralValueUsd,
    borrowUsdc: round2(safeBorrow),
    maxBorrowUsdc,
    ltv: round4(ltv),
    maxLtv: SHARE_MAX_LTV,
    liqLtv: SHARE_LIQ_LTV,
    healthFactor: round2(healthFactor),
    apr: SHARE_TO_USDC_APR,
    valid: reason === null,
    reason,
  };
}

export function accruedInterestUsd(
  principalUsd: number,
  apr: number,
  openedAtIso: string,
  nowMs = Date.now(),
): number {
  const openedMs = Date.parse(openedAtIso);
  const elapsedMs = Number.isFinite(openedMs) ? Math.max(0, nowMs - openedMs) : 0;
  const raw = principalUsd * apr * (elapsedMs / MS_PER_YEAR);
  return Math.max(MIN_INTEREST_USDC, round2(raw));
}

export function enrichLoan(loan: CarbonLoan, currentPriceUsd: number, nowMs = Date.now()): EnrichedLoan {
  const borrowsCredit = loan.direction === "borrow-credit" || loan.direction === "share-to-credit";
  const usesShareCollat = loan.direction === "share-to-credit" || loan.direction === "share-to-usdc";
  const liqLtv = usesShareCollat
    ? SHARE_LIQ_LTV
    : loan.direction === "borrow-credit"
      ? CREDIT_BORROW_LIQ_LTV
      : USDC_BORROW_LIQ_LTV;

  const principalUsd = borrowsCredit ? loan.borrowedTonnes * currentPriceUsd : loan.borrowedUsdc;
  const interest =
    loan.status === "repaid"
      ? loan.interestPaidUsd ?? 0
      : accruedInterestUsd(principalUsd, loan.apr, loan.openedAt, nowMs);

  const debtValueUsd = round2(principalUsd + (loan.status === "active" ? interest : 0));
  const collateralValueUsd = round2(
    usesShareCollat
      ? (loan.collateralShares ?? 0) * 1.0
      : loan.direction === "borrow-credit"
        ? loan.collateralUsdc
        : loan.collateralTonnes * currentPriceUsd,
  );
  const currentLtv = collateralValueUsd > 0 ? round4(debtValueUsd / collateralValueUsd) : 0;
  const healthFactor = debtValueUsd > 0 ? round2((collateralValueUsd * liqLtv) / debtValueUsd) : 99;

  return {
    ...loan,
    currentPriceUsd: round2(currentPriceUsd),
    debtValueUsd,
    collateralValueUsd,
    currentLtv,
    liqLtv,
    healthFactor,
    accruedInterestUsd: interest,
  };
}
