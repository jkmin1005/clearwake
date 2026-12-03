/**
 * Synthesize & back-calculate 4 independent MRV oracle feeds from real public datasets:
 *   1. EMSA THETIS-MRV 2025 (v101) — fuel, total CO2, Directive 2003/87/EC ETS CO2, peer benchmarks
 *   2. Global Fishing Watch v3 API — 2025 & 2026 port-visit events, voyage legs, speeds, EU/EEA & KOR berth hours
 *   3. Open-Meteo ERA5 Reanalysis Archive — daily 10m marine wind (8 ocean basins) & Busan 2m temperature
 *   4. IMO MEPC.364(79), MEPC.1/Circ.896 & Korea GIR national electricity grid factor (0.4594 tCO2/MWh)
 */
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { aggregate } from "../lib/oracle";
import {
  OCEAN_STATIONS,
  VESSEL_SPECS,
  synthesizeBusanAmpPeriod,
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

const HMM_NURI_IMO = "9869162";

async function resolveGfwVesselId(imo: string): Promise<string> {
  const url = `https://gateway.api.globalfishingwatch.org/v3/vessels/search?query=${imo}&datasets[0]=public-global-vessel-identity:latest&limit=5`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${GFW_TOKEN}` } });
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`GFW search ${imo} failed: ${res.status}`);
    const body = (await res.json()) as {
      entries?: Array<{
        combinedSourcesInfo?: Array<{ vesselId?: string; shiptypes?: Array<{ yearTo?: number }>; geartypes?: Array<{ yearTo?: number }> }>;
        registryInfo?: Array<{ id?: string; imo?: string; latestVesselInfo?: boolean }>;
      }>;
    };
    const entries = body.entries ?? [];
    const entry = entries.find((item) =>
      (item.registryInfo ?? []).some((r) => String(r.imo ?? "").replace(/\D/g, "") === imo),
    ) ?? entries.find((item) => JSON.stringify(item).includes(imo));
    const csi = [...(entry?.combinedSourcesInfo ?? [])].sort((a, b) => {
      const maxY = (x: typeof a) => Math.max(0, ...(x.shiptypes ?? []).map((t) => t.yearTo ?? 0), ...(x.geartypes ?? []).map((t) => t.yearTo ?? 0));
      return maxY(b) - maxY(a);
    });
    const vid = csi[0]?.vesselId ?? entry?.registryInfo?.[0]?.id;
    if (vid) return vid;
  }
  throw new Error(`GFW vesselId not found for IMO ${imo}`);
}

async function fetchPortVisits(vid: string, startDate: string, endDate: string): Promise<RawPortVisit[]> {
  const ds = "public-global-port-visits-events:latest";
  const all: RawPortVisit[] = [];
  let offset = 0;
  const limit = 200;
  while (true) {
    const url = `https://gateway.api.globalfishingwatch.org/v3/events?datasets[0]=${ds}&vessels[0]=${vid}&limit=${limit}&offset=${offset}&start-date=${startDate}&end-date=${endDate}`;
    let res = await fetch(url, { headers: { Authorization: `Bearer ${GFW_TOKEN}` } });
    for (let retry = 0; retry < 3 && (res.status === 429 || res.status >= 500); retry += 1) {
      await new Promise((r) => setTimeout(r, 1500 * (retry + 1)));
      res = await fetch(url, { headers: { Authorization: `Bearer ${GFW_TOKEN}` } });
    }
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

async function fetchEra5BusanTemp(): Promise<Map<string, number>> {
  const url = "https://archive-api.open-meteo.com/v1/archive?latitude=35.10&longitude=129.04&start_date=2025-01-01&end_date=2026-11-30&daily=temperature_2m_mean";
  let res: Response | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    res = await fetch(url);
    if (res.ok) break;
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
      continue;
    }
    throw new Error(`Open-Meteo Busan temp failed: ${res.status}`);
  }
  if (!res || !res.ok) throw new Error(`Open-Meteo Busan temp failed: ${res?.status}`);
  const body = (await res.json()) as { daily?: { time?: string[]; temperature_2m_mean?: Array<number | null> } };
  const map = new Map<string, number>();
  const times = body.daily?.time ?? [];
  const temps = body.daily?.temperature_2m_mean ?? [];
  for (let i = 0; i < times.length; i += 1) {
    map.set(times[i], temps[i] ?? 15.5);
  }
  return map;
}

function logReport(r: MrvPeriodSynthesis) {
  const agg = aggregate(r.publishers.map((p) => ({ publisher: p.publisher, value: p.value })));
  const halfRatio = agg.median > 0 ? ((agg.ci95.high - agg.ci95.low) / 2) / agg.median : 0;
  console.log(
    `  ${r.reportId.padEnd(11)} status=${agg.status.padEnd(8)} med=${agg.median.toFixed(1).padStart(7)} ciHalf=${(halfRatio * 100).toFixed(1)}% ports=${r.ports.length} vals=[${r.publishers.map((p) => `${p.publisher}:${p.value}`).join(", ")}]`,
  );
}

async function main() {
  console.log("Fetching Open-Meteo ERA5 marine wind (8 stations) & Busan temperature...");
  const era5ByStation = await fetchEra5AllStations();
  const busanTemp = await fetchEra5BusanTemp();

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

    logReport(r25);
    logReport(r26);
    reports.push(r25, r26);
  }

  console.log(`Synthesizing HMM NURI Busan AMP (IMO ${HMM_NURI_IMO})...`);
  const nuriVid = await resolveGfwVesselId(HMM_NURI_IMO);
  const [nuri25, nuri26] = await Promise.all([
    fetchPortVisits(nuriVid, "2025-01-01", "2025-12-31"),
    fetchPortVisits(nuriVid, "2026-01-01", "2026-11-30"),
  ]);
  const b25 = synthesizeBusanAmpPeriod({ year: 2025, months: MONTHS_2025, visits: nuri25, busanTempByDate: busanTemp });
  const b26 = synthesizeBusanAmpPeriod({ year: 2026, months: MONTHS_2026, visits: nuri26, busanTempByDate: busanTemp });
  logReport(b25);
  logReport(b26);
  reports.push(b25, b26);

  const dataset: MrvDataset = {
    version: "mrv-synth-v2",
    generatedAt: new Date().toISOString(),
    sources: {
      thetis: "EMSA THETIS-MRV 2025 공개 보고서 (v101, 2026-11-30)",
      gfw: "Global Fishing Watch v3 Port Visits Events (CC BY-NC 4.0)",
      era5: "Open-Meteo ERA5 Reanalysis Archive (10m Marine Wind & Busan 2m Temperature)",
      imo: "IMO MEPC.364(79) Fuel Emission Factors & MEPC.1/Circ.896 Wind-Assist Polar",
      gir: "온실가스종합정보센터(GIR) 국가 전력배출계수 0.4594 tCO₂/MWh · BPA AMP 실증",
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
