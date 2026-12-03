import { describe, expect, it } from "vitest";
import { checkRateLimit } from "../chain/rate-limit";
import { aggregate } from "../oracle";
import { getMrvDataset, getMrvSynthesis } from "./load";
import {
  buildVoyageLegs,
  classifyEtsWeight,
  dailyEra5FuelSavedT,
  haversineNm,
  nearestOceanStation,
  splitLegByDay,
  VESSEL_SPECS,
  windAngleEfficiency,
} from "./physics";

describe("MRV maritime physics & synthesis", () => {
  it("computes great-circle distance and EU/EEA ETS weights accurately", () => {
    const d = haversineNm(51.9, 4.0, 53.6, -0.2);
    expect(d).toBeGreaterThan(170);
    expect(d).toBeLessThan(220);

    expect(classifyEtsWeight("NOR", "NLD")).toBe(1.0);
    expect(classifyEtsWeight("FRA", "GUF")).toBe(0.5);
    expect(classifyEtsWeight("BRA", "CHN")).toBe(0.0);
  });

  it("maps marine coordinates to open-ocean ERA5 stations", () => {
    expect(nearestOceanStation(58.0, 5.5).id).toBe("north-sea");
    expect(nearestOceanStation(26.0, -30.0).id).toBe("north-atlantic");
    expect(nearestOceanStation(-33.0, 22.0).id).toBe("cape-indian");
  });

  it("produces higher wind thrust on beam reach than dead headwind", () => {
    const beam = windAngleEfficiency("flettner", 0, 90);
    const head = windAngleEfficiency("flettner", 0, 0);
    expect(beam).toBeGreaterThan(head * 4);

    const sc = VESSEL_SPECS.find((v) => v.id === "sc-connector")!;
    const strong = dailyEra5FuelSavedT(sc, 24, 0, { ws: 10.0, wd: 90 });
    const calm = dailyEra5FuelSavedT(sc, 24, 0, { ws: 3.0, wd: 90 });
    expect(strong).toBeGreaterThan(calm * 4);
  });

  it("splits multi-day voyages cleanly across calendar months", () => {
    const legs = buildVoyageLegs([
      { start: "2025-01-29T00:00:00Z", end: "2025-01-30T00:00:00Z", lat: 51.9, lon: 4.0, flag: "NLD", port: "ROTTERDAM" },
      { start: "2025-02-02T00:00:00Z", end: "2025-02-03T00:00:00Z", lat: 58.9, lon: 5.5, flag: "NOR", port: "TANANGER" },
    ]);
    expect(legs).toHaveLength(1);
    const slices = splitLegByDay(legs[0]);
    const totalFrac = slices.reduce((sum, s) => sum + s.frac, 0);
    expect(totalFrac).toBeCloseTo(1.0, 6);
    expect(slices.some((s) => s.month === "2025-01")).toBe(true);
    expect(slices.some((s) => s.month === "2025-02")).toBe(true);
  });

  it("synthesizes 12 public-data reports (including Busan AMP) with route geometry", () => {
    const dataset = getMrvDataset();
    expect(dataset.reports.length).toBe(12);
    for (const r of dataset.reports) {
      expect(r.publishers).toHaveLength(4);
      expect(r.monthlySeries.length).toBeGreaterThanOrEqual(11);
      expect(r.telemetry.visitCount).toBeGreaterThan(0);
      expect(r.ports.length).toBeGreaterThan(0);
      const last = r.monthlySeries.at(-1)!;
      for (const pub of r.publishers) {
        expect(last.cumulative[pub.publisher]).toBeCloseTo(pub.value, 1);
      }
    }

    const sc26 = getMrvSynthesis("sc-2026")!;
    expect(aggregate(sc26.publishers.map((p) => ({ publisher: p.publisher, value: p.value }))).status).toBe("verified");
    const busan26 = getMrvSynthesis("busan-2026")!;
    expect(busan26.mode).toBe("shore");
    expect(aggregate(busan26.publishers.map((p) => ({ publisher: p.publisher, value: p.value }))).status).toBe("verified");
    const zhou25 = getMrvSynthesis("zhou-2025")!;
    const zhouAgg = aggregate(zhou25.publishers.map((p) => ({ publisher: p.publisher, value: p.value })));
    expect(zhouAgg.status).toBe("verified");
    expect(zhouAgg.median).toBeGreaterThanOrEqual(2550);
    expect(zhouAgg.median).toBeLessThanOrEqual(3400);
  });

  it("enforces sliding-window rate limits on Devnet write routes", () => {
    const req = new Request("http://localhost/api/chain/faucet", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.99" },
    });
    expect(checkRateLimit(req, "test-route", 2, 60_000)).toBeNull();
    expect(checkRateLimit(req, "test-route", 2, 60_000)).toBeNull();
    const blocked = checkRateLimit(req, "test-route", 2, 60_000);
    expect(blocked?.status).toBe(429);
  });
});
