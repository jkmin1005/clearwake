import { describe, expect, it } from "vitest";
import { allowanceQuotes } from "./load";
import {
  parseEuLatest,
  parseEuMonthlyCsv,
  parseGfwSearch,
  parseGfwVisits,
  parsePythAccount,
  parseThetisCsv,
} from "./parse";
import { loadDerivedThetis } from "./thetis";
import { EU_SOURCE_LABEL, PYTH_ACCOUNT } from "./types";

const fetchedAt = "2026-12-02T01:40:00.000Z";

describe("EU ETS parse", () => {
  it("reads the live auction object", () => {
    const quote = parseEuLatest({
      eu_carbon_price: { date: "2026-12-01", eur_per_tonne: 83.01 },
    }, fetchedAt);
    expect(quote.status).toBe("live");
    expect(quote.sourceLabel).toBe(EU_SOURCE_LABEL);
    expect(quote.eurPerTonne).toBe(83.01);
    expect(quote.auctionDate).toBe("2026-12-01");
    expect(quote.fetchedAt).toBe(fetchedAt);
  });

  it("reads the last monthly csv row", () => {
    const monthly = parseEuMonthlyCsv("# note\nmonth,vw,low,high,auctions\n2026-11,86.41,80.6,90.16,18\n2026-12,83.01,83.01,83.01,1\n");
    expect(monthly).toEqual({ month: "2026-12", eurPerTonne: 83.01, auctions: 1 });
  });
});

describe("Pyth account parse", () => {
  it("reads price, confidence and publish time from the documented layout", () => {
    const bytes = Buffer.alloc(134);
    bytes.write("22f123639d7ef4cd", 0, "hex");
    bytes[40] = 1;
    bytes.write("eaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9c94a", 41, "hex");
    bytes.writeBigInt64LE(BigInt(99985014), 73);
    bytes.writeBigUInt64LE(BigInt(2873), 81);
    bytes.writeInt32LE(-8, 89);
    bytes.writeBigInt64LE(BigInt(1796173230), 93);
    const quote = parsePythAccount(bytes, fetchedAt);
    expect(quote.status).toBe("live");
    expect(quote.account).toBe(PYTH_ACCOUNT);
    expect(quote.usdPerUsdc).toBeCloseTo(0.99985014);
    expect(quote.confUsd).toBeCloseTo(0.00002873);
    expect(quote.publishUnix).toBe(1796173230);
    expect(quote.explorerUrl).toContain("cluster=devnet");
  });
});

describe("allowance savings", () => {
  it("multiplies the sample EU tonnes by the live auction price and leaves K-ETS unpriced", () => {
    const eu = parseEuLatest({ eu_carbon_price: { date: "2026-12-01", eur_per_tonne: 83.01 } }, fetchedAt);
    const quotes = allowanceQuotes(eu);
    expect(quotes.find((quote) => quote.poolId === "zhou-shan")).toMatchObject({ eur: 0 });
    expect(quotes.find((quote) => quote.poolId === "sc-connector")?.eur).toBeCloseTo(2706.46 * 83.01);
    expect(quotes.find((quote) => quote.poolId === "canopee")?.eur).toBeGreaterThan(80000);
  });
});

describe("Global Fishing Watch", () => {
  it("reads SEA ZHOUSHAN identity and the latest port visit", () => {
    const identity = parseGfwSearch({
      entries: [{
        registryInfo: [{
          imo: "9844112",
          shipname: "SEA ZHOUSHAN",
          flag: "PAN",
          callsign: "HPLT",
          ssvid: "353441000",
          lengthM: 340,
          tonnageGt: 173666,
          latestVesselInfo: true,
          transmissionDateTo: "2026-10-31T21:59:44Z",
        }],
        combinedSourcesInfo: [{ vesselId: "62ceed131-1c1f-0f83-290f-f35c858653a5" }],
      }],
    });
    expect(identity).toMatchObject({
      shipName: "SEA ZHOUSHAN",
      flag: "PAN",
      callsign: "HPLT",
      mmsi: "353441000",
      lengthM: 340,
      tonnageGt: 173666,
      vesselId: "62ceed131-1c1f-0f83-290f-f35c858653a5",
    });
    const visits = parseGfwVisits({
      entries: [
        { start: "2026-08-26T00:00:00.000Z", end: "2026-08-31T00:00:00.000Z", position: { lat: -2.3, lon: -44.3 }, port_visit: { intermediateAnchorage: { name: "ITAQUI", flag: "BRA" } } },
        { start: "2026-11-09T00:00:00.000Z", end: "2026-11-11T00:00:00.000Z", position: { lat: 1.32, lon: 104.26 }, port_visit: { startAnchorage: { name: "PENGERANG", flag: "MYS" } } },
      ],
    });
    expect(visits[0]?.port).toBe("PENGERANG");
    expect(visits[0]?.lat).toBe(1.32);
  });
});

describe("THETIS", () => {
  it("matches EMSA headers and ignores other ships", () => {
    const csv = [
      "IMO Number,Name,Ship type,Reporting Period,Total CO₂ emissions [m tonnes],CO2 emissions to be reported under Directive 2003/87/EC [m tonnes]",
      "1007213,OCTOPUS,Other ship types,2025,10,5",
      "1234567,FIXTURE,Bulk carrier,2025,20,9",
    ].join("\n");
    const parsed = parseThetisCsv(csv, "1234567");
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]?.name).toBe("FIXTURE");
    expect(parsed.rows[0]?.totalCo2).toBe("20");
    expect(parsed.rows[0]?.etsCo2).toBe("9");
  });

  it("records that SEA ZHOUSHAN is absent from the 2025 publication", () => {
    const derived = loadDerivedThetis();
    expect(derived?.zhouPresent).toBe(false);
    expect(derived?.zhouLabel).toBe("EU MRV 대상 아님 (EU 기항 없음)");
    expect(derived?.sourceLabel).toBe("EMSA THETIS-MRV 2025 공개 보고서 (v101, 2026-11-30)");
    expect(derived?.windAssistLabeled).toBe(false);
    expect(derived?.comparables.length).toBeGreaterThan(0);
    expect(derived?.comparables.every((ship) => ship.imo !== "9844112")).toBe(true);
    expect(derived?.comparables.every((ship) => ship.totalCo2 > 0)).toBe(true);
  });
});
