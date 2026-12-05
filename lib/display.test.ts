import { describe, expect, it } from "vitest";
import { HIDDEN_REPORT_IDS, poolHeadline, public2025Total, publicReports, shownReport } from "./display";
import { getReport } from "./data";

describe("one public reading of each pool", () => {
  it("hides the December payout test from public lists", () => {
    expect(publicReports().some((report) => report.id === "est-202612")).toBe(false);
    expect(HIDDEN_REPORT_IDS.has("est-202612")).toBe(true);
  });

  it("keeps 2025 chain reports on hold and uses the same tonnes as the oracle row", () => {
    for (const id of ["sc-2025", "est-2025", "pyx-2025"] as const) {
      const report = getReport(id);
      expect(report).toBeTruthy();
      const shown = shownReport(report!);
      const card = poolHeadline(report!.poolId);
      expect(shown.status).toBe("hold");
      expect(card?.tonnesLabel).toBe(shown.tonnesLabel);
      expect(card?.status).toBe("hold");
    }
  });

  it("does not call Zhou verified and reads Busan from the chain file", () => {
    expect(poolHeadline("zhou-shan")?.statusLabel).toContain("EU 비적용");
    expect(poolHeadline("zhou-shan")?.status).not.toBe("verified");
    expect(poolHeadline("busan-amp")?.statusLabel).not.toBe("투자 준비 중");
    expect(poolHeadline("busan-amp")?.status).toBe("verified");
  });

  it("sums the same 2025 figures the cards show", () => {
    const fromCards = ["sc-connector", "estraden", "pyxis-ocean", "canopee"].reduce((sum, id) => {
      return sum + (poolHeadline(id)?.median ?? 0);
    }, 0);
    expect(public2025Total()).toBeCloseTo(fromCards, 6);
  });
});
