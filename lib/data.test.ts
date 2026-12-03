import { describe, expect, it } from "vitest";
import { pools, reports, getPool } from "./data";
import { aggregate, withInjectedOutlier } from "./oracle";

describe("reported ship invariants", () => {
  it("keeps the public Zhou Shan range and zero allowance savings", () => {
    const pool = getPool("zhou-shan");
    expect(pool?.imo).toBe("9844112");
    expect(pool?.realShip).toBe(true);
    expect(pool?.route).toContain("브라질");
    expect(pool?.reductionLabel).toBe("2,550–3,400 t");
    expect(pool?.allowanceSavingsT).toBe(0);
    expect(pool?.carbonMode).toBe("allowance");
  });

  it("uses THETIS 2025 ships for the EU pools and unlocks Canopee via GFW sea days", () => {
    expect(getPool("sc-connector")).toMatchObject({ imo: "9131993", allowanceSavingsT: 2706.46, totalCo2T: 12715.7975 });
    expect(getPool("estraden")).toMatchObject({ imo: "9181077", allowanceSavingsT: 1014, etsCo2T: 22298.5298 });
    expect(getPool("pyxis-ocean")).toMatchObject({ imo: "9798856", allowanceSavingsT: 133.86 });
    expect(getPool("canopee")?.allowanceSavingsT).toBeGreaterThan(900);
    expect(pools.every((pool) => pool.realShip)).toBe(true);
  });

  it("turns on at most one carbon path and never custodies allowances", () => {
    for (const pool of pools) {
      expect(pool.allowanceHeld).toBe(false);
      expect(["allowance", "credit", "none"]).toContain(pool.carbonMode);
    }
    expect(pools.filter((pool) => pool.carbonMode === "none").map((pool) => pool.id)).toEqual([
      "scrubber",
    ]);
  });

  it("verifies synthesized Zhou Shan within public range and holds any report on injected outlier", () => {
    const zhouAgg = aggregate(reports.find((report) => report.id === "zhou-2025")!.observations);
    expect(zhouAgg.status).toBe("verified");
    expect(zhouAgg.median).toBeGreaterThanOrEqual(2550);
    expect(zhouAgg.median).toBeLessThanOrEqual(3400);

    for (const report of reports.filter((item) => item.observations.some((row) => row.publisher === "onboard") && item.observations.length >= 3)) {
      const spiked = aggregate(withInjectedOutlier(report.observations, "onboard"));
      expect(spiked.status, report.id).toBe("hold");
    }
  });
});
