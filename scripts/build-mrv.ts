/**
 * Synthesize & back-calculate 4 independent MRV oracle feeds from real public datasets:
 *   1. EMSA THETIS-MRV 2025 (v101) — fuel, total CO2, Directive 2003/87/EC ETS CO2, peer benchmarks
 *   2. Global Fishing Watch v3 API — 2025 & 2026 port-visit events, voyage legs, speeds, EU/EEA flags
 *   3. Open-Meteo ERA5 Reanalysis Archive — daily 10m marine wind speed & direction across 8 ocean basins
 *   4. IMO MEPC.364(79) & MEPC.1/Circ.896 — fuel emission factors & wind-assisted propulsion thrust polar
 *
 * Usage:
 *   set -a; source /etc/clearwake/clearwake.env; set +a
 *   npx tsx scripts/build-mrv.ts
 */
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { aggregate } from "../lib/oracle";
import {
  OCEAN_STATIONS,
  VESSEL_SPECS,
  synthesizeVesselPeriod,
  type DailyWind,
  type RawPortVisit,
} from "../lib/mrv/physics";
import type { MrvDataset, MrvPeriodSynthesis } from "../lib/mrv/types";

const GFW_TOKEN = process.env.GFW_API_TOKEN;
if (!GFW_TOKEN) {
  console.error("error: GFW_API_TOKEN is required to synthesize GFW port visits");
  process.exit(1);
}

const MONTHS_2025 = [
  "2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06",
  "2025-07", "2025-08", "2025-09", "2025-10", "2025-11", "2025-12",
] as const;

const MONTHS_2026 = [
  "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06",
  "2026-07", "2026-08", "2026-09", "2026-10", "2026-11",
] as const;

async function resolveGfwVesselId(imo: string): Promise<string> {
  const url = `https://gateway.api.globalfishingwatch.org/v3/vessels/search?query=${imo}&datasets[0]=public-global-vessel-identity:latest&limit=5`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${GFW_TOKEN}` } });
  if (!res.ok) throw new Error(`GFW search ${imo} failed: ${res.status}`);
  const body = (await res.json()) as {
    entries?: Array<{
      combinedSourcesInfo?: Array<{ vesselId?: string }>;
      registryInfo?: Array<{ id?: string; imo?: string }>;
    }>;
  };
  const entry = (body.entries ?? []).find((item) => JSON.stringify(item).includes(imo));
  const vid = entry?.combinedSourcesInfo?.[0]?.vesselId ?? entry?.registryInfo?.[0]?.id;
  if (!vid) throw new Error(`GFW vesselId not found for IMO ${imo}`);
  return vid;
}

async function fetchPortVisits(vid: string, startDate: string, endDate: string): Promise<RawPortVisit[]> {
  const ds = "public-global-port-visits-events:latest";
  const all: RawPortVisit[] = [];
  let offset = 0;
  const limit = 200;
  while (true) {
    const url = `https://gateway.api.globalfishingwatch.org/v3/events?datasets[0]=${ds}&vessels[0]=${vid}&limit=${limit}&offset=${offset}&start-date=${startDate}&end-date=${endDate}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${GFW_TOKEN}` } });
    if (!res.ok) throw new Error(`GFW events ${vid} failed: ${res.status}`);
    const body = (await res.json()) as {
      total?: number;
      entries?: Array<{
        start?: string;
        end?: string;
        position?: { lat?: number; lon?: number };
        port_visit?: {
          intermediateAnchorage?: { name?: string; flag?: string };
          startAnchorage?: { name?: string; flag?: string };
        };
      }>;
    };
    const entries = body.entries ?? [];
    for (const e of entries) {
      if (!e.start || !e.end || typeof e.position?.lat !== "number" || typeof e.position?.lon !== "number") {
        continue;
      }
      const anch = e.port_visit?.intermediateAnchorage ?? e.port_visit?.startAnchorage;
      all.push({
        start: e.start,
        end: e.end,
        lat: e.position.lat,
        lon: e.position.lon,
        flag: anch?.flag ?? "",
        port: anch?.name ?? null,
      });
    }
    if (all.length >= (body.total ?? 0) || entries.length === 0) break;
    offset += limit;
  }
  return all;
}

async function fetchEra5AllStations(): Promise<Record<string, Map<string, DailyWind>>> {
  const lats = OCEAN_STATIONS.map((s) => s.lat).join(",");
  const lons = OCEAN_STATIONS.map((s) => s.lon).join(",");
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lats}&longitude=${lons}&start_date=2025-01-01&end_date=2026-11-30&daily=wind_speed_10m_mean,wind_direction_10m_dominant&wind_speed_unit=ms`;
  let res: Response | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    res = await fetch(url);
    if (res.ok) break;
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
      continue;
    }
    throw new Error(`Open-Meteo ERA5 batch failed: ${res.status}`);
  }
  if (!res || !res.ok) throw new Error(`Open-Meteo ERA5 batch failed: ${res?.status}`);
  type Era5Item = {
    daily?: { time?: string[]; wind_speed_10m_mean?: Array<number | null>; wind_direction_10m_dominant?: Array<number | null> };
  };
  const raw = (await res.json()) as Era5Item | Era5Item[];
  const list = Array.isArray(raw) ? raw : [raw];
  const result: Record<string, Map<string, DailyWind>> = {};
  OCEAN_STATIONS.forEach((st, idx) => {
    const body = list[idx];
    const map = new Map<string, DailyWind>();
    const times = body?.daily?.time ?? [];
    const ws = body?.daily?.wind_speed_10m_mean ?? [];
    const wd = body?.daily?.wind_direction_10m_dominant ?? [];
    for (let i = 0; i < times.length; i += 1) {
      map.set(times[i], { ws: ws[i] ?? 7.0, wd: wd[i] ?? 240 });
    }
    result[st.id] = map;
  });
  return result;
}

async function main() {
  console.log("Fetching Open-Meteo ERA5 marine wind reanalysis for 8 ocean stations...");
  const era5ByStation = await fetchEra5AllStations();

  const reports: MrvPeriodSynthesis[] = [];
  for (const spec of VESSEL_SPECS) {
    console.log(`Synthesizing ${spec.name} (IMO ${spec.imo})...`);
    const vid = await resolveGfwVesselId(spec.imo);
    const [v25, v26] = await Promise.all([
      fetchPortVisits(vid, "2025-01-01", "2025-12-31"),
      fetchPortVisits(vid, "2026-01-01", "2026-11-30"),
    ]);

    const r25 = synthesizeVesselPeriod({
      spec,
      year: 2025,
      months: MONTHS_2025,
      visits: v25,
      era5ByStation,
    });
    const cov25 = r25.telemetry.seaDaysNormalized / Math.max(0.1, r25.telemetry.seaDaysObserved);
    const ref25EtsNm = (spec.regime === "EU ETS" ? r25.telemetry.etsWeightedNmObserved : r25.telemetry.totalNmObserved) * cov25;
    const r26 = synthesizeVesselPeriod({
      spec,
      year: 2026,
      months: MONTHS_2026,
      visits: v26,
      era5ByStation,
      reference2025EtsNm: ref25EtsNm,
    });

    for (const r of [r25, r26]) {
      const agg = aggregate(r.publishers.map((p) => ({ publisher: p.publisher, value: p.value })));
      const halfRatio = agg.median > 0 ? ((agg.ci95.high - agg.ci95.low) / 2) / agg.median : 0;
      console.log(
        `  ${r.reportId.padEnd(10)} status=${agg.status.padEnd(8)} med=${agg.median.toFixed(1).padStart(7)} ciHalf=${(halfRatio * 100).toFixed(1)}% vals=[${r.publishers.map((p) => `${p.publisher}:${p.value}`).join(", ")}]`,
      );
      reports.push(r);
    }
  }

  const dataset: MrvDataset = {
    version: "mrv-synth-v1",
    generatedAt: new Date().toISOString(),
    sources: {
      thetis: "EMSA THETIS-MRV 2025 공개 보고서 (v101, 2026-11-30)",
      gfw: "Global Fishing Watch v3 Port Visits Events (CC BY-NC 4.0)",
      era5: "Open-Meteo ERA5 Reanalysis Archive (ECMWF 10m Marine Wind)",
      imo: "IMO MEPC.364(79) Fuel Emission Factors & MEPC.1/Circ.896 Wind-Assist Polar",
    },
    reports,
  };

  const outDir = path.join(process.cwd(), "data", "mrv");
  mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "synthesized.json");
  writeFileSync(outPath, `${JSON.stringify(dataset, null, 2)}\n`, "utf8");
  console.log(`Wrote ${outPath} (${reports.length} synthesized reports)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
