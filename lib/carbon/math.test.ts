import { describe, expect, it } from "vitest";
import {
  accruedInterestUsd,
  enrichLoan,
  quoteBorrowCredit,
  quoteBorrowUsdc,
  quoteBuy,
  quoteShareToCredit,
  quoteShareToUsdc,
} from "./math";
import type { CarbonLoan } from "./types";

describe("carbon market math", () => {
  it("quotes spot buy with 0.25% fee", () => {
    const q = quoteBuy(10, 90);
    expect(q.subtotalUsd).toBe(900);
    expect(q.feeUsd).toBe(2.25);
    expect(q.totalUsd).toBe(902.25);
  });

  it("enforces 70% max LTV for borrowing carbon credits against USDC", () => {
    const ok = quoteBorrowCredit(10, 1400, 90);
    expect(ok.valid).toBe(true);
    expect(ok.healthFactor).toBeGreaterThan(1.3);

    const tooHigh = quoteBorrowCredit(10, 1200, 90);
    expect(tooHigh.valid).toBe(false);
    expect(tooHigh.minCollateralUsdc).toBeCloseTo(1285.71, 2);
  });

  it("enforces 65% max LTV for borrowing USDC against carbon credits", () => {
    const ok = quoteBorrowUsdc(10, 550, 90);
    expect(ok.valid).toBe(true);
    expect(ok.maxBorrowUsdc).toBe(585);

    const tooHigh = quoteBorrowUsdc(10, 650, 90);
    expect(tooHigh.valid).toBe(false);
  });

  it("enforces 60% max LTV for borrowing carbon credits or USDC against RWA equipment shares", () => {
    const scToCreditOk = quoteShareToCredit(2, 400, 90, 1.0); // 180 / 400 = 45%
    expect(scToCreditOk.valid).toBe(true);
    expect(scToCreditOk.healthFactor).toBeCloseTo((400 * 0.8) / 180, 2);

    const scToCreditFail = quoteShareToCredit(3, 400, 90, 1.0); // 270 / 400 = 67.5% > 60%
    expect(scToCreditFail.valid).toBe(false);

    const scToUsdcOk = quoteShareToUsdc(500, 280, 1.0); // 56%
    expect(scToUsdcOk.valid).toBe(true);
    expect(scToUsdcOk.maxBorrowUsdc).toBe(300);

    const scToUsdcFail = quoteShareToUsdc(500, 320, 1.0); // 64% > 60%
    expect(scToUsdcFail.valid).toBe(false);
  });

  it("computes pro-rata accrued interest and live loan health for share-backed loans", () => {
    const now = Date.parse("2026-12-08T00:00:00Z");
    const halfYearAgo = new Date(now - (365 / 2) * 86400 * 1000).toISOString();
    expect(accruedInterestUsd(1000, 0.062, halfYearAgo, now)).toBeCloseTo(31, 1);

    const loan: CarbonLoan = {
      id: "LN-SHARE",
      direction: "share-to-credit",
      asset: "EUA",
      borrower: "11111111111111111111111111111111",
      status: "active",
      borrowedTonnes: 2,
      collateralUsdc: 0,
      borrowedUsdc: 0,
      collateralTonnes: 0,
      collateralSharePoolId: "sc-connector",
      collateralShareSymbol: "SCC",
      collateralShares: 400,
      apr: 0.048,
      entryPriceUsd: 90,
      openTxSignature: "sig",
      openedAt: halfYearAgo,
    };
    const enriched = enrichLoan(loan, 100, now); // 2t * $100 = $200 principal, 6mo 4.8% = $4.80 int
    expect(enriched.collateralValueUsd).toBe(400);
    expect(enriched.accruedInterestUsd).toBeCloseTo(4.8, 1);
    expect(enriched.debtValueUsd).toBeCloseTo(204.8, 1);
    expect(enriched.healthFactor).toBeCloseTo((400 * 0.8) / 204.8, 2);
  });
});
