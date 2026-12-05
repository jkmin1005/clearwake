import { describe, expect, it } from "vitest";
import { AMP_RAISE_USD, carbonMonthBase, cover, EUR_USD, EURIBOR_3M, financedIds, LEASE_APR, monthlyLeaseBase, programRaiseUsd, shipBasis, SHIP_SPREAD } from "./basis";

describe("researched terms", () => {
  it("builds the lease rate from euribor plus the midpoint spread", () => {
    expect(EURIBOR_3M + SHIP_SPREAD).toBeCloseTo(LEASE_APR, 5);
    expect(LEASE_APR).toBeCloseTo(0.04033, 5);
  });

  it("converts the published euro capex at the ECB rate and leaves the dollar quote in dollars", () => {
    expect(shipBasis.estraden.capexUsd).toBe(Math.round(1_500_000 * EUR_USD));
    expect(shipBasis["sc-connector"].capexUsd).toBe(Math.round(2_000_000 * EUR_USD));
    expect(shipBasis["pyxis-ocean"].capexUsd).toBe(2_500_000);
    expect(programRaiseUsd()).toBe(
      shipBasis.estraden.capexUsd + shipBasis["sc-connector"].capexUsd + shipBasis["pyxis-ocean"].capexUsd,
    );
    expect(AMP_RAISE_USD).toBe(1_080_100);
    expect(financedIds).not.toContain("busan-amp");
  });

  it("rounds the monthly lease the same way the chain does", () => {
    const base = BigInt(Math.round(shipBasis["sc-connector"].capexUsd * 1_000_000));
    expect(monthlyLeaseBase(shipBasis["sc-connector"].capexUsd)).toBe((base * BigInt(4033)) / BigInt(100_000) / BigInt(12));
    expect(carbonMonthBase(1014, 83.01)).toBe(BigInt(Math.round((1014 * 83.01 * EUR_USD) / 12 * 1_000_000)));
  });

  it("covers the SC Connector lease with fuel and allowance savings", () => {
    const paid = cover("sc-connector", 83.01);
    expect(paid).not.toBeNull();
    expect(paid!.fuelSavedT).toBeCloseTo((3966.25 * 0.25) / 0.75, 4);
    expect(paid!.ratio).not.toBeNull();
    expect(paid!.ratio!).toBeGreaterThan(1);
  });
});
