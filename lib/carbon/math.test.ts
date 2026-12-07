import { describe, expect, it } from "vitest";
import {
  accruedInterestUsd,
  enrichLoan,
  quoteBorrowCredit,
  quoteBorrowUsdc,
  quoteBuy,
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
    const ok = quoteBorrowCredit(10, 1400, 90); // 900 / 1400 = 64.29%
    expect(ok.valid).toBe(true);
    expect(ok.healthFactor).toBeGreaterThan(1.3);

    const tooHigh = quoteBorrowCredit(10, 1200, 90); // 900 / 1200 = 75% > 70%
    expect(tooHigh.valid).toBe(false);
    expect(tooHigh.minCollateralUsdc).toBeCloseTo(1285.71, 2);
  });

  it("enforces 65% max LTV for borrowing USDC against carbon credits", () => {
    const ok = quoteBorrowUsdc(10, 550, 90); // 550 / 900 = 61.11%
    expect(ok.valid).toBe(true);
    expect(ok.maxBorrowUsdc).toBe(585);

    const tooHigh = quoteBorrowUsdc(10, 650, 90); // 650 / 900 = 72.2% > 65%
    expect(tooHigh.valid).toBe(false);
  });

  it("computes pro-rata accrued interest and live loan health", () => {
    const now = Date.parse("2026-12-08T00:00:00Z");
    const halfYearAgo = new Date(now - (365 / 2) * 86400 * 1000).toISOString();
    expect(accruedInterestUsd(1000, 0.062, halfYearAgo, now)).toBeCloseTo(31, 1);

    const loan: CarbonLoan = {
      id: "LN-TEST",
      direction: "borrow-credit",
      asset: "EUA",
      borrower: "11111111111111111111111111111111",
      status: "active",
      borrowedTonnes: 10,
      collateralUsdc: 1500,
      borrowedUsdc: 0,
      collateralTonnes: 0,
      apr: 0.045,
      entryPriceUsd: 90,
      openTxSignature: "sig",
      openedAt: halfYearAgo,
    };
    const enriched = enrichLoan(loan, 100, now); // EUA rose $90 -> $100
    expect(enriched.accruedInterestUsd).toBeCloseTo(22.5, 1);
    expect(enriched.debtValueUsd).toBeCloseTo(1022.5, 1);
    expect(enriched.healthFactor).toBeCloseTo((1500 * 0.85) / 1022.5, 2);
  });
});
