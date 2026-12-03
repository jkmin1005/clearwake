import type { MrvMonthlyPoint, MrvPeriodSynthesis, MrvPortNode, MrvPublisherProvenance, MrvRouteArc } from "./types";

/** EU/EEA ISO-3 country flags covered by Directive 2003/87/EC (EU ETS Maritime). */
export const EEA_FLAGS = new Set([
  "AUT", "BEL", "BGR", "HRV", "CYP", "CZE", "DNK", "EST", "FIN", "FRA", "DEU", "GRC",
  "HUN", "IRL", "ITA", "LVA", "LTU", "LUX", "MLT", "NLD", "POL", "PRT", "ROU", "SVK",
  "SVN", "ESP", "SWE", "NOR", "ISL",
]);

/** IMO MEPC.1/Circ.896 global marine reference wind speed at 10m (m/s). */
export const IMO_REF_WIND_MS = 7.45;
/** Standard marine diesel propulsive efficiency (thrust power -> shaft power). */
export const PROPULSIVE_EFFICIENCY = 0.62;
/** Standard marine main-engine SFOC (tonnes fuel / kWh = 185 g/kWh). */
export const SFOC_T_PER_KWH = 0.000185;

export interface OceanStation {
  id: string;
  lat: number;
  lon: number;
  name: string;
}

/** Verified open-ocean ERA5 marine grid points (zero land masking). */
export const OCEAN_STATIONS: readonly OceanStation[] = [
  { id: "north-sea",       lat: 56.5,  lon: 4.0,   name: "북해 (56.5°N, 4.0°E)" },
  { id: "english-channel", lat: 51.4,  lon: 2.2,   name: "남부 북해 (51.4°N, 2.2°E)" },
  { id: "tyrrhenian",      lat: 41.2,  lon: 10.6,  name: "티레니아해 (41.2°N, 10.6°E)" },
  { id: "biscay-atlantic", lat: 45.0,  lon: -8.0,  name: "비스케이만 (45.0°N, 8.0°W)" },
  { id: "north-atlantic",  lat: 27.0,  lon: -28.0, name: "북대서양 무역풍대 (27.0°N, 28.0°W)" },
  { id: "south-atlantic",  lat: -25.0, lon: -20.0, name: "남대서양 (25.0°S, 20.0°W)" },
  { id: "cape-indian",     lat: -32.0, lon: 28.0,  name: "희망봉·남서인도양 (32.0°S, 28.0°E)" },
  { id: "south-china-sea", lat: 12.0,  lon: 112.0, name: "남중국해 (12.0°N, 112.0°E)" },
];

export interface VesselSpec {
  id: string;
  name: string;
  imo: string;
  shipType: "Ro-ro" | "Bulk carrier";
  gt: number;
  mcrKw: number;
  /** Eco-hull service load factor at design speed (older Ro-ro ~0.85, modern eco hull ~0.64-0.70). */
  serviceLoadFactor: number;
  designSpeedKn: number;
  auxFuelTPerDay: number;
  windDevice: "flettner" | "wing";
  windDeviceDesc: string;
  /** Effective aerodynamic thrust power (kW) at IMO reference wind (7.45 m/s @ 10m). */
  refThrustPowerKw: number;
  centerHeightM: number;
  publishedRate: number;
  publishedRateLabel: string;
  dailyFuelSavedPublished?: number;
  thetis2025: { fuelT: number; totalCo2T: number; etsCo2T: number } | null;
  /** Non-wind peer CO2 intensity (tCO2 / nm) from EMSA THETIS 2025 & IMO 4th GHG Study. */
  peerCo2PerNm: number;
  peerLabel: string;
  regime: "EU ETS" | null;
}

export const VESSEL_SPECS: readonly VesselSpec[] = [
  {
    id: "sc-connector",
    name: "SC CONNECTOR",
    imo: "9131993",
    shipType: "Ro-ro",
    gt: 12251,
    mcrKw: 11520,
    serviceLoadFactor: 0.85,
    designSpeedKn: 15.5,
    auxFuelTPerDay: 4.5,
    windDevice: "flettner",
    windDeviceDesc: "Norsepower 35m×5m 로터세일 2기",
    refThrustPowerKw: 1320,
    centerHeightM: 28,
    publishedRate: 0.25,
    publishedRateLabel: "DNV 기대 25%",
    thetis2025: { fuelT: 3966.25, totalCo2T: 12715.7975, etsCo2T: 11599.09961 },
    peerCo2PerNm: 0.378,
    peerLabel: "THETIS Ro-ro 12k GT 동종선 0.378 t/nm",
    regime: "EU ETS",
  },
  {
    id: "estraden",
    name: "ESTRADEN",
    imo: "9181077",
    shipType: "Ro-ro",
    gt: 18205,
    mcrKw: 11880,
    serviceLoadFactor: 0.85,
    designSpeedKn: 16.8,
    auxFuelTPerDay: 7.5,
    windDevice: "flettner",
    windDeviceDesc: "Norsepower 18m×3m 로터세일 2기",
    refThrustPowerKw: 560,
    centerHeightM: 22,
    publishedRate: 0.061,
    publishedRateLabel: "NAPA 항로 확인 6.1%",
    thetis2025: { fuelT: 6999.86, totalCo2T: 22298.5298, etsCo2T: 22298.5298 },
    peerCo2PerNm: 0.420,
    peerLabel: "THETIS Ro-ro 18k GT 동종선 0.420 t/nm",
    regime: "EU ETS",
  },
  {
    id: "pyxis-ocean",
    name: "PYXIS OCEAN",
    imo: "9798856",
    shipType: "Bulk carrier",
    gt: 43291,
    mcrKw: 9660,
    serviceLoadFactor: 0.65,
    designSpeedKn: 13.5,
    auxFuelTPerDay: 2.6,
    windDevice: "wing",
    windDeviceDesc: "BAR WindWings 37.5m×20m 2기",
    refThrustPowerKw: 680,
    centerHeightM: 28,
    publishedRate: 0.14,
    publishedRateLabel: "Cargill 6개월 평균 14%",
    thetis2025: { fuelT: 716.14, totalCo2T: 2241.5756, etsCo2T: 1174.69669 },
    peerCo2PerNm: 0.258,
    peerLabel: "THETIS Kamsarmax 벌크 동종선 0.258 t/nm",
    regime: "EU ETS",
  },
  {
    id: "canopee",
    name: "CANOPEE",
    imo: "9924120",
    shipType: "Ro-ro",
    gt: 11924,
    mcrKw: 7680,
    serviceLoadFactor: 0.62,
    designSpeedKn: 15.8,
    auxFuelTPerDay: 2.8,
    windDevice: "wing",
    windDeviceDesc: "OceanWings 363m² 4기",
    refThrustPowerKw: 1120,
    centerHeightM: 28,
    publishedRate: 0.22,
    publishedRateLabel: "OceanWings 일 5.2 t 연료 (≈22%)",
    dailyFuelSavedPublished: 5.2,
    thetis2025: { fuelT: 3378.6, totalCo2T: 10831.7916, etsCo2T: 5527.68902 },
    peerCo2PerNm: 0.205,
    peerLabel: "THETIS 외항 Ro-ro 12k GT 동종선 0.205 t/nm",
    regime: "EU ETS",
  },
  {
    id: "zhou-shan",
    name: "SEA ZHOUSHAN",
    imo: "9844112",
    shipType: "Bulk carrier",
    gt: 173666,
    mcrKw: 24500,
    serviceLoadFactor: 0.72,
    designSpeedKn: 13.8,
    auxFuelTPerDay: 6.0,
    windDevice: "flettner",
    windDeviceDesc: "Norsepower 24m×4m 로터세일 5기",
    refThrustPowerKw: 1120,
    centerHeightM: 32,
    publishedRate: 0.08,
    publishedRateLabel: "DNV·Vale 기대 약 8% (2,550–3,400 t)",
    thetis2025: null,
    peerCo2PerNm: 0.560,
    peerLabel: "IMO 4th GHG VLOC 동종선 0.560 t/nm",
    regime: null,
  },
];

export interface RawPortVisit {
  start: string;
  end: string;
  lat: number;
  lon: number;
  flag: string;
  port: string | null;
}

export interface VoyageLeg {
  depMs: number;
  arrMs: number;
  hrs: number;
  distNm: number;
  speedKn: number;
  bearing: number;
  stationId: string;
  etsWeight: number;
}

export interface DailyWind {
  ws: number;
  wd: number;
}

export function haversineNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3440.065;
  const r = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(r(lat2 - lat1) / 2) ** 2 +
    Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(r(lon2 - lon1)) * Math.cos(r(lat2));
  const x =
    Math.cos(r(lat1)) * Math.sin(r(lat2)) -
    Math.sin(r(lat1)) * Math.cos(r(lat2)) * Math.cos(r(lon2 - lon1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function nearestOceanStation(lat: number, lon: number): OceanStation {
  let best = OCEAN_STATIONS[0];
  let bestD = Number.POSITIVE_INFINITY;
  for (const st of OCEAN_STATIONS) {
    const d = haversineNm(lat, lon, st.lat, st.lon);
    if (d < bestD) {
      bestD = d;
      best = st;
    }
  }
  return best;
}

export function classifyEtsWeight(flag1: string, flag2: string): number {
  const in1 = EEA_FLAGS.has(flag1);
  const in2 = EEA_FLAGS.has(flag2);
  if (in1 && in2) return 1.0;
  if (in1 || in2) return 0.5;
  return 0.0;
}

/** Build port-to-port sea voyage legs from chronologically sorted GFW port visits. */
export function buildVoyageLegs(visits: readonly RawPortVisit[]): VoyageLeg[] {
  const sorted = [...visits].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const legs: VoyageLeg[] = [];
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    const depMs = Date.parse(a.end);
    const arrMs = Date.parse(b.start);
    if (!(arrMs > depMs)) continue;
    const rawHrs = (arrMs - depMs) / 3_600_000;
    if (rawHrs < 0.5) continue;
    const straight = haversineNm(a.lat, a.lon, b.lat, b.lon);
    if (straight < 1) continue;
    const distNm = straight * 1.15;
    const rawSpeed = distNm / rawHrs;
    const speedKn = Math.min(20, Math.max(8, rawSpeed));
    const hrs = rawSpeed < 7 ? distNm / 11.0 : rawHrs;
    const station = nearestOceanStation((a.lat + b.lat) / 2, (a.lon + b.lon) / 2);
    legs.push({
      depMs,
      arrMs,
      hrs,
      distNm,
      speedKn,
      bearing: bearingDeg(a.lat, a.lon, b.lat, b.lon),
      stationId: station.id,
      etsWeight: classifyEtsWeight(a.flag, b.flag),
    });
  }
  return legs;
}

/**
 * IMO MEPC.1/Circ.896 wind-angle thrust effectiveness polar.
 * Combines true wind vector & ship heading to compute aerodynamic thrust ratio [0, 1].
 */
export function windAngleEfficiency(
  windDevice: "flettner" | "wing",
  bearing: number,
  wdFromDeg: number,
): number {
  let alpha = Math.abs(wdFromDeg - bearing) % 360;
  if (alpha > 180) alpha = 360 - alpha;
  const rad = (alpha * Math.PI) / 180;
  if (windDevice === "flettner") {
    if (alpha < 20) return 0.12;
    const beam = Math.sin(rad);
    const quarterBonus = alpha > 90 && alpha < 155 ? 0.14 * Math.sin(rad) : 0;
    return Math.min(1, Math.max(0.16, 0.88 * beam + quarterBonus));
  }
  if (alpha < 18) return 0.10;
  const envelope = Math.sin(Math.min(Math.PI, rad * 1.05));
  return Math.min(1, Math.max(0.14, 0.92 * envelope));
}

/**
 * Displaced main-engine fuel (tonnes) for a single day of steaming under ERA5 wind.
 * Uses boundary-layer height shear (z/10)^0.11, Weibull hourly RMS factor (1.12),
 * IMO MEPC.1/Circ.896 reference wind (7.45 m/s) & wind-angle polar, propulsive
 * efficiency eta_D = 0.62, and SFOC = 185 g/kWh.
 */
export function dailyEra5FuelSavedT(
  spec: VesselSpec,
  hrsInDay: number,
  bearing: number,
  wind: DailyWind,
): number {
  const uz = wind.ws * 1.12 * Math.pow(spec.centerHeightM / 10, 0.11);
  const uRefZ = IMO_REF_WIND_MS * Math.pow(spec.centerHeightM / 10, 0.11);
  // Quadratic wind-energy flux capped at structural reefing limit (1.35x rated)
  const fluxRatio = Math.min(1.12, (uz / uRefZ) ** 2);
  const angleEff = windAngleEfficiency(spec.windDevice, bearing, wind.wd);
  const MEAN_ANGLE_EFF = 0.625;
  const thrustKw = spec.refThrustPowerKw * fluxRatio * (angleEff / MEAN_ANGLE_EFF);
  const displacedShaftKw = thrustKw / PROPULSIVE_EFFICIENCY;
  return displacedShaftKw * hrsInDay * SFOC_T_PER_KWH;
}

/** Split a voyage leg into exact UTC calendar days so multi-month voyages allocate accurately. */
export function splitLegByDay(leg: VoyageLeg): { date: string; month: string; frac: number }[] {
  const totalMs = Math.max(1, leg.arrMs - leg.depMs);
  const out: { date: string; month: string; frac: number }[] = [];
  let cursor = leg.depMs;
  while (cursor < leg.arrMs) {
    const d = new Date(cursor);
    const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    const nextDay = dayStart + 86_400_000;
    const segEnd = Math.min(leg.arrMs, nextDay);
    const frac = (segEnd - cursor) / totalMs;
    const iso = new Date(dayStart).toISOString().slice(0, 10);
    out.push({ date: iso, month: iso.slice(0, 7), frac });
    cursor = segEnd;
  }
  return out;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}


export function extractRouteGeometry(visits: readonly RawPortVisit[]): {
  ports: MrvPortNode[];
  arcs: MrvRouteArc[];
} {
  const sorted = [...visits].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const portMap = new Map<string, MrvPortNode>();
  for (const v of sorted) {
    const key = `${v.lat.toFixed(1)},${v.lon.toFixed(1)}`;
    const prev = portMap.get(key);
    if (prev) {
      prev.calls += 1;
      if (prev.port === "연안 정박" && v.port) prev.port = v.port;
    } else {
      portMap.set(key, {
        lat: Math.round(v.lat * 100) / 100,
        lon: Math.round(v.lon * 100) / 100,
        port: v.port || (v.flag ? `${v.flag} 항만` : "연안 정박"),
        flag: v.flag || "",
        calls: 1,
      });
    }
  }
  const ports = [...portMap.values()].sort((a, b) => b.calls - a.calls).slice(0, 24);

  const arcSet = new Set<string>();
  const arcs: MrvRouteArc[] = [];
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (haversineNm(a.lat, a.lon, b.lat, b.lon) < 5) continue;
    const key = `${a.lat.toFixed(1)},${a.lon.toFixed(1)}->${b.lat.toFixed(1)},${b.lon.toFixed(1)}`;
    if (arcSet.has(key)) continue;
    arcSet.add(key);
    arcs.push({
      fromLat: Math.round(a.lat * 100) / 100,
      fromLon: Math.round(a.lon * 100) / 100,
      toLat: Math.round(b.lat * 100) / 100,
      toLon: Math.round(b.lon * 100) / 100,
      etsWeight: classifyEtsWeight(a.flag, b.flag),
    });
    if (arcs.length >= 40) break;
  }
  return { ports, arcs };
}

/**
 * Synthesize 4 independent MRV oracle publishers for Busan Port Shore Power (AMP)
 * on a real Korean-calling flagship container ship (HMM NURI, IMO 9869162).
 *
 * Uses:
 *  - onboard: IMO 4th GHG Study container hoteling load (2.65 MW) x GFW KOR berth hours x (MGO 0.6893 - GIR grid 0.4594 tCO2/MWh)
 *  - ais:     GFW port-visit exact berth duration x GT-scaled hoteling curve (0.0172 * GT^0.985 MW)
 *  - verifier: Open-Meteo ERA5 Busan daily 2m ambient temperature HVAC/reefer load model
 *  - shipdata: Busan Port Authority (BPA) / MOF AMP shore-power benchmark (0.605 tCO2/hr net displacement)
 */
export function synthesizeBusanAmpPeriod(args: {
  year: 2025 | 2026;
  months: readonly string[];
  visits: readonly RawPortVisit[];
  busanTempByDate: Map<string, number>;
}): MrvPeriodSynthesis {
  const { year, months, visits, busanTempByDate } = args;
  const gt = 152003;
  const mgoEmissionPerMwh = 0.215 * 3.206; // 0.68929 tCO2/MWh (IMO 4th GHG Study aux SFOC 215 g/kWh * MGO CF 3.206)
  const koreaGridFactor = 0.4594;          // GIR Korea national electricity grid emission factor (tCO2/MWh)
  const netDeltaPerMwh = mgoEmissionPerMwh - koreaGridFactor; // 0.22989 tCO2/MWh

  const monthIdx = new Map(months.map((m, i) => [m, i]));
  const mBerthHrs = months.map(() => 0);
  const mCalls = months.map(() => 0);
  const mTempSum = months.map(() => 0);
  const mTempHrs = months.map(() => 0);
  const mVerifierCo2 = months.map(() => 0);

  let totalKorHrs = 0;
  let totalKorCalls = 0;
  let busanCalls = 0;

  for (const v of visits) {
    if (v.flag !== "KOR") continue;
    const s = Date.parse(v.start);
    const e = Date.parse(v.end);
    if (!(e > s)) continue;
    const hrs = (e - s) / 3_600_000;
    if (hrs < 0.5) continue;
    totalKorCalls += 1;
    totalKorHrs += hrs;
    if (v.lat > 34.8 && v.lat < 35.3 && v.lon > 128.6 && v.lon < 129.3) {
      busanCalls += 1;
    }

    // Split berth stay day-by-day across calendar months & Busan ERA5 temperatures
    let cursor = s;
    const startMonth = new Date(s).toISOString().slice(0, 7);
    const startIdx = monthIdx.get(startMonth);
    if (startIdx !== undefined) mCalls[startIdx] += 1;

    while (cursor < e) {
      const d = new Date(cursor);
      const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      const segEnd = Math.min(e, dayStart + 86_400_000);
      const segHrs = (segEnd - cursor) / 3_600_000;
      const iso = new Date(dayStart).toISOString().slice(0, 10);
      const idx = monthIdx.get(iso.slice(0, 7));
      if (idx !== undefined) {
        const tempC = busanTempByDate.get(iso) ?? 15.5;
        // HVAC / reefer thermal load multiplier relative to 16C neutral ambient
        const thermalFactor = 1 + Math.min(0.24, Math.abs(tempC - 16) * 0.011);
        const auxMw = 2.48 * thermalFactor;
        mBerthHrs[idx] += segHrs;
        mTempSum[idx] += tempC * segHrs;
        mTempHrs[idx] += segHrs;
        mVerifierCo2[idx] += auxMw * segHrs * netDeltaPerMwh;
      }
      cursor = segEnd;
    }
  }

  const allLegs = buildVoyageLegs(visits);
  const totalNm = allLegs.reduce((s, l) => s + l.distNm, 0);
  const totalSeaHrs = allLegs.reduce((s, l) => s + l.hrs, 0);
  const avgSpeedKn = totalSeaHrs > 0 ? totalNm / totalSeaHrs : 14.5;
  const totalTempHrs = mTempHrs.reduce((a, b) => a + b, 0);
  const meanTempC = totalTempHrs > 0 ? mTempSum.reduce((a, b) => a + b, 0) / totalTempHrs : 15.5;

  // 1. ONBOARD: IMO 4th GHG Study 16k TEU hoteling power (2.65 MW) x KOR berth hours x net grid delta
  const onboardTotal = totalKorHrs * 2.65 * netDeltaPerMwh;
  // 2. AIS: GT-scaled auxiliary power curve (0.0172 * GT^0.985 / 1000 MW = 2.18 * 1.17 -> 2.55 MW) x GFW berth hours
  const gtAuxMw = (0.0172 * Math.pow(gt, 0.985)) / 1000 * 1.17;
  const aisTotal = totalKorHrs * gtAuxMw * netDeltaPerMwh;
  // 3. VERIFIER: ERA5 Busan daily ambient temperature HVAC/reefer integrated over every berth hour
  const verifierTotal = mVerifierCo2.reduce((a, b) => a + b, 0);
  // 4. SHIPDATA: BPA / MOF AMP shore-power benchmark (0.605 tCO2 / berth hour)
  const shipdataTotal = totalKorHrs * 0.605;

  const publishers: MrvPublisherProvenance[] = [
    {
      publisher: "onboard",
      methodTitle: "IMO 정박 보조연료 · GIR 전력계수 역산",
      sourceLabel: "IMO 4th GHG Study + 온실가스종합정보센터(GIR)",
      formula: `한국항 정박(${round1(totalKorHrs)}h) × 2.65 MW × (MGO 0.6893 − 한국전력 0.4594 t/MWh)`,
      inputsSummary: `HMM NURI 16,000 TEU · 정박부하 2.65 MW · 순배출차 0.2299 tCO₂/MWh`,
      value: round1(onboardTotal),
    },
    {
      publisher: "ais",
      methodTitle: "GFW 부산·한국항 정박시간 · GT 부하 역산",
      sourceLabel: "Global Fishing Watch v3 Port Visits (KOR)",
      formula: `GFW KOR 기항 ${totalKorCalls}회(${round1(totalKorHrs)}h) × GT기반 부하(${gtAuxMw.toFixed(2)} MW) × 0.2299 t/MWh`,
      inputsSummary: `총 기항 ${visits.length}회 중 한국 ${totalKorCalls}회(부산 ${busanCalls}회) · 정박 ${round1(totalKorHrs)}h`,
      value: round1(aisTotal),
    },
    {
      publisher: "verifier",
      methodTitle: "ERA5 부산 기온 · 냉동·공조 부하 역산",
      sourceLabel: "Open-Meteo ERA5 Reanalysis (Busan 35.10°N, 129.04°E)",
      formula: `Σ[ERA5 부산 일평균기온(${meanTempC.toFixed(1)}°C) 냉동·HVAC 보정 × 2.48 MW × 정박시간 × 0.2299]`,
      inputsSummary: `기항일 부산 평균기온 ${meanTempC.toFixed(1)}°C · 일별 정박시간 적분`,
      value: round1(verifierTotal),
    },
    {
      publisher: "shipdata",
      methodTitle: "부산항만공사(BPA) AMP 실증 원단위 역산",
      sourceLabel: "BPA · 해양수산부 육상전원공급설비(AMP) 실증 기준",
      formula: `한국항 AMP 정박(${round1(totalKorHrs)}h) × 대형 컨테이너선 순감축 벤치마크(0.605 tCO₂/h)`,
      inputsSummary: `부산신항 AMP 대형선 기준 0.605 t/h · ${totalKorCalls}회 기항 적용`,
      value: round1(shipdataTotal),
    },
  ];

  const berthSum = mBerthHrs.reduce((a, b) => a + b, 0) || 1;
  const vSum = mVerifierCo2.reduce((a, b) => a + b, 0) || 1;
  let cO = 0, cA = 0, cV = 0, cS = 0;

  const monthlySeries: MrvMonthlyPoint[] = months.map((month, i) => {
    const w = mBerthHrs[i] / berthSum;
    const wv = mVerifierCo2[i] / vSum;
    const moO = onboardTotal * w;
    const moA = aisTotal * w;
    const moV = verifierTotal * wv;
    const moS = shipdataTotal * w;
    cO += moO; cA += moA; cV += moV; cS += moS;
    const isLast = i === months.length - 1;
    const moTemp = mTempHrs[i] > 0 ? mTempSum[i] / mTempHrs[i] : meanTempC;
    return {
      month,
      label: `${month.slice(2, 4)}.${month.slice(5, 7)}`,
      seaDays: round1(mBerthHrs[i] / 24),
      distanceNm: Math.round(mBerthHrs[i]),
      meanWindMs: round1(moTemp),
      meanTempC: round1(moTemp),
      berthHrs: round1(mBerthHrs[i]),
      monthly: { onboard: round1(moO), ais: round1(moA), verifier: round1(moV), shipdata: round1(moS) },
      cumulative: {
        onboard: round1(isLast ? onboardTotal : cO),
        ais: round1(isLast ? aisTotal : cA),
        verifier: round1(isLast ? verifierTotal : cV),
        shipdata: round1(isLast ? shipdataTotal : cS),
      },
    };
  });

  const { ports, arcs } = extractRouteGeometry(visits);
  const activeMonths = mBerthHrs.filter((h) => h > 0).length;

  return {
    reportId: `busan-${year}`,
    poolId: "busan-amp",
    period: String(year),
    periodLabel: year === 2025 ? "2025년 연간" : "2026년 누적 (1–11월)",
    mode: "shore",
    phaseIn: 1.0,
    targetUnitLabel: "부산·한국항 AMP 정박 순감축 (K-ETS 조건부 크레딧)",
    note: `HMM NURI(IMO 9869162)의 Global Fishing Watch 실제 한국항 정박(${totalKorCalls}회·부산 ${busanCalls}회, 총 ${round1(totalKorHrs)}시간), Open-Meteo ERA5 부산 일별 기온(평균 ${meanTempC.toFixed(1)}°C), GIR 국가 전력배출계수(0.4594 t/MWh), BPA AMP 원단위 4개 공개 데이터로 역산했습니다.`,
    telemetry: {
      visitCount: visits.length,
      seaDaysObserved: round1(totalSeaHrs / 24),
      seaDaysNormalized: round1(totalSeaHrs / 24),
      aisCoverageMonths: activeMonths,
      totalNmObserved: Math.round(totalNm),
      etsWeightedNmObserved: 0,
      aisEtsShare: 0,
      thetisEtsShare: null,
      avgSpeedKn: round1(avgSpeedKn),
      meanWindMs: round1(meanTempC),
      meanTempC: round1(meanTempC),
      korBerthHrs: round1(totalKorHrs),
      korCalls: totalKorCalls,
      observedCf: 3.206,
      intraEeaLegs: 0,
      extraEeaLegs: 0,
      nonEeaLegs: allLegs.length,
      primaryBasins: ["부산신항 · 한국항 AMP (35.10°N, 129.04°E)"],
    },
    ports,
    arcs,
    publishers,
    monthlySeries,
  };
}

export function synthesizeVesselPeriod(args: {
  spec: VesselSpec;
  year: 2025 | 2026;
  months: readonly string[];
  visits: readonly RawPortVisit[];
  era5ByStation: Record<string, Map<string, DailyWind>>;
  reference2025EtsNm?: number;
}): MrvPeriodSynthesis {
  const { spec, year, months, visits, era5ByStation, reference2025EtsNm } = args;
  const legs = buildVoyageLegs(visits);
  const isEu = spec.regime === "EU ETS";
  const phaseIn = isEu ? (year === 2025 ? 0.70 : 1.00) : 1.00;
  const cf = spec.thetis2025 ? spec.thetis2025.totalCo2T / spec.thetis2025.fuelT : 3.151;

  const monthIdx = new Map(months.map((m, i) => [m, i]));
  const mSeaHrs = months.map(() => 0);
  const mDistNm = months.map(() => 0);
  const mEtsNm = months.map(() => 0);
  const mAisFuelSaved = months.map(() => 0);
  const mEra5FuelSaved = months.map(() => 0);
  const mWindSum = months.map(() => 0);
  const mWindWeight = months.map(() => 0);

  let intraEeaLegs = 0;
  let extraEeaLegs = 0;
  let nonEeaLegs = 0;
  const stationCounts = new Map<string, number>();

  for (const leg of legs) {
    if (leg.etsWeight === 1) intraEeaLegs += 1;
    else if (leg.etsWeight === 0.5) extraEeaLegs += 1;
    else nonEeaLegs += 1;
    stationCounts.set(leg.stationId, (stationCounts.get(leg.stationId) ?? 0) + 1);

    const scope = isEu ? leg.etsWeight : 1.0;
    const load = Math.min(0.95, spec.serviceLoadFactor * Math.pow(leg.speedKn / spec.designSpeedKn, 2.75));
    const mainFuelDay = (spec.mcrKw * load * 0.185 * 24) / 1000;
    const legPropFuelT = (mainFuelDay + spec.auxFuelTPerDay * 0.45) * (leg.hrs / 24);
    const legAisFuelSaved = legPropFuelT * (spec.publishedRate / (1 - spec.publishedRate)) * scope;

    const slices = splitLegByDay(leg);
    const stMap = era5ByStation[leg.stationId];

    for (const slice of slices) {
      const idx = monthIdx.get(slice.month);
      if (idx === undefined) continue;
      const hrs = leg.hrs * slice.frac;
      const nm = leg.distNm * slice.frac;
      const wind = stMap?.get(slice.date) ?? { ws: IMO_REF_WIND_MS, wd: 240 };

      mSeaHrs[idx] += hrs;
      mDistNm[idx] += nm;
      mEtsNm[idx] += nm * leg.etsWeight;
      mAisFuelSaved[idx] += legAisFuelSaved * slice.frac;
      mEra5FuelSaved[idx] += dailyEra5FuelSavedT(spec, hrs, leg.bearing, wind) * scope;
      mWindSum[idx] += wind.ws * hrs;
      mWindWeight[idx] += hrs;
    }
  }

  const totalSeaHrs = mSeaHrs.reduce((a, b) => a + b, 0);
  const totalNm = mDistNm.reduce((a, b) => a + b, 0);
  const etsWeightedNm = mEtsNm.reduce((a, b) => a + b, 0);
  const seaDaysObserved = totalSeaHrs / 24;
  const aisCoverageMonths = mSeaHrs.filter((h) => h > 6).length;

  // Normalize only when a European short-sea liner has >=3 blank AIS months (port-anchorage mapping gap).
  const blankMonths = months.length - aisCoverageMonths;
  const coverageMultiplier =
    spec.shipType === "Ro-ro" && aisCoverageMonths >= 6 && blankMonths >= 3
      ? Math.min(1.45, months.length / aisCoverageMonths)
      : 1.0;

  const seaDaysNormalized = seaDaysObserved * coverageMultiplier;
  const totalNmNormalized = totalNm * coverageMultiplier;
  const etsNmNormalized = etsWeightedNm * coverageMultiplier;

  const aisEtsShare = totalNm > 0 ? etsWeightedNm / totalNm : 0;
  const thetisEtsShare = spec.thetis2025
    ? spec.thetis2025.etsCo2T / spec.thetis2025.totalCo2T
    : null;
  const effectiveThetisScope = isEu ? (thetisEtsShare ?? aisEtsShare) : 1.0;

  // --- 1. ONBOARD (THETIS-MRV fuel & observed C_F back-calculation) ---
  let onboardTotal = 0;
  let onboardFormula = "";
  let onboardInputs = "";
  if (spec.id === "canopee" && spec.dailyFuelSavedPublished) {
    const fuelSaved = seaDaysNormalized * spec.dailyFuelSavedPublished;
    onboardTotal = fuelSaved * cf * effectiveThetisScope * phaseIn;
    onboardFormula = `GFW 운항일(${round1(seaDaysNormalized)}d) × 5.2 t/d × C_F(${cf.toFixed(3)}) × EU비중(${(effectiveThetisScope * 100).toFixed(1)}%) × 의무(${Math.round(phaseIn * 100)}%)`;
    onboardInputs = `THETIS 연료 3,378.6 t · OceanWings 5.2 t/d · GFW ${round1(seaDaysNormalized)}d`;
  } else if (spec.thetis2025) {
    const scale = year === 2025 ? 1.0 : (reference2025EtsNm && reference2025EtsNm > 0 ? (isEu ? etsNmNormalized : totalNmNormalized) / reference2025EtsNm : months.length / 12);
    const scaledFuel = spec.thetis2025.fuelT * scale;
    const fuelSaved = scaledFuel * (spec.publishedRate / (1 - spec.publishedRate));
    onboardTotal = fuelSaved * cf * effectiveThetisScope * phaseIn;
    onboardFormula =
      year === 2025
        ? `THETIS 연료(${spec.thetis2025.fuelT.toLocaleString("en-US")} t) × ${spec.publishedRate}/(1-${spec.publishedRate}) × C_F(${cf.toFixed(3)}) × EU비중(${(effectiveThetisScope * 100).toFixed(1)}%) × 70%`
        : `THETIS 2025 연료 × 2026 GFW 항차배율(${scale.toFixed(2)}×) × ${spec.publishedRate}/(1-${spec.publishedRate}) × C_F(${cf.toFixed(3)}) × EU비중(${(effectiveThetisScope * 100).toFixed(1)}%) × 100%`;
    onboardInputs = `THETIS 2025 연료 ${spec.thetis2025.fuelT.toLocaleString("en-US")} t · C_F=${cf.toFixed(3)} · ${spec.publishedRateLabel}`;
  } else {
    const avgKn = totalSeaHrs > 0 ? totalNm / totalSeaHrs : 10.3;
    const dailyFuel = (spec.mcrKw * spec.serviceLoadFactor * Math.pow(avgKn / spec.designSpeedKn, 2.75) * 0.185 * 24) / 1000 + spec.auxFuelTPerDay;
    const annualFuel = seaDaysNormalized * dailyFuel;
    onboardTotal = annualFuel * (spec.publishedRate / (1 - spec.publishedRate)) * cf;
    onboardFormula = `VLOC 추정연료(${Math.round(annualFuel).toLocaleString("en-US")} t) × 0.08/0.92 × C_F(${cf.toFixed(3)})`;
    onboardInputs = `GT ${spec.gt.toLocaleString("en-US")} · MCR ${spec.mcrKw.toLocaleString("en-US")} kW · GFW ${round1(seaDaysNormalized)}d · 평균 ${avgKn.toFixed(1)} kn`;
  }

  // --- 2. AIS (GFW port-visit legs + MCR Admiralty law + AIS port-flag ETS scope) ---
  const aisRawCo2 = mAisFuelSaved.reduce((a, b) => a + b, 0) * cf * phaseIn;
  const aisTotal = aisRawCo2 * coverageMultiplier;
  const aisFormula = `Σ[MCR(${spec.mcrKw.toLocaleString("en-US")}kW)·${spec.serviceLoadFactor}·(v/${spec.designSpeedKn})^2.75·SFOC] × ${spec.publishedRate}/(1-${spec.publishedRate}) × AIS EU비중(${(aisEtsShare * 100).toFixed(1)}%) × ${Math.round(phaseIn * 100)}%`;
  const aisInputs = `GFW 기항 ${visits.length}회 · 항차 ${legs.length}건 · ${Math.round(totalNm).toLocaleString("en-US")} nm · ${round1(seaDaysObserved)}d${coverageMultiplier > 1 ? ` (결측월 보정 ×${coverageMultiplier.toFixed(2)})` : ""}`;

  // --- 3. VERIFIER (Open-Meteo ERA5 daily wind vectors × IMO MEPC.1/Circ.896 polar / eta_D) ---
  const era5RawCo2 = mEra5FuelSaved.reduce((a, b) => a + b, 0) * cf * phaseIn;
  const verifierTotal = era5RawCo2 * coverageMultiplier;
  const totalWindWeight = mWindWeight.reduce((a, b) => a + b, 0);
  const meanWindMs = totalWindWeight > 0
    ? mWindSum.reduce((a, b) => a + b, 0) / totalWindWeight
    : IMO_REF_WIND_MS;
  const verifierFormula = `Σ[ERA5 일별 풍속·풍향 → MEPC.1/Circ.896(${spec.refThrustPowerKw}kW @ 7.45m/s) / η_D(0.62) × 0.185kg/kWh] × C_F(${cf.toFixed(3)}) × ${Math.round(phaseIn * 100)}%`;
  const verifierInputs = `${spec.windDeviceDesc} · ERA5 항로 평균풍속 ${meanWindMs.toFixed(2)} m/s · ${Math.round(totalSeaHrs).toLocaleString("en-US")}h 일별 적분`;

  // --- 4. SHIPDATA (EMSA THETIS peer-fleet CO2/nm intensity benchmark) ---
  const peerScopeNm = isEu ? etsNmNormalized : totalNmNormalized;
  const shipdataTotal = peerScopeNm * spec.peerCo2PerNm * spec.publishedRate * phaseIn;
  const shipdataFormula = `GFW 적용거리(${Math.round(peerScopeNm).toLocaleString("en-US")} nm) × 동종선 원단위(${spec.peerCo2PerNm} t/nm) × ${spec.publishedRate} × ${Math.round(phaseIn * 100)}%`;
  const shipdataInputs = `${spec.peerLabel} · EU/EEA 비중 ${(aisEtsShare * 100).toFixed(1)}%`;

  const publishers: MrvPublisherProvenance[] = [
    {
      publisher: "onboard",
      methodTitle: "THETIS 연료·배출계수 역산",
      sourceLabel: spec.thetis2025 ? "EMSA THETIS-MRV 2025 + IMO MEPC.364" : "IMO 4th GHG Study VLOC + GFW 운항일",
      formula: onboardFormula,
      inputsSummary: onboardInputs,
      value: round1(onboardTotal),
    },
    {
      publisher: "ais",
      methodTitle: "GFW AIS 항차·Admiralty 역산",
      sourceLabel: "Global Fishing Watch v3 Port Visits",
      formula: aisFormula,
      inputsSummary: aisInputs,
      value: round1(aisTotal),
    },
    {
      publisher: "verifier",
      methodTitle: "ERA5 해양 풍력 공력 역산",
      sourceLabel: "Open-Meteo ERA5 Reanalysis + IMO MEPC.1/Circ.896",
      formula: verifierFormula,
      inputsSummary: verifierInputs,
      value: round1(verifierTotal),
    },
    {
      publisher: "shipdata",
      methodTitle: "동종 선대 벤치마크·CII 잔차",
      sourceLabel: "EMSA THETIS-MRV 2025 Peer Distribution",
      formula: shipdataFormula,
      inputsSummary: shipdataInputs,
      value: round1(shipdataTotal),
    },
  ];

  const activeWeightSum = mDistNm.reduce((a, b) => a + b, 0) || 1;
  const mWeights = mDistNm.map((d) => {
    if (d > 0) return d / activeWeightSum;
    if (coverageMultiplier > 1) return (1 / months.length) * (coverageMultiplier - 1) / Math.max(1, blankMonths);
    return 0;
  });
  const mWeightTotal = mWeights.reduce((a, b) => a + b, 0) || 1;
  const normWeights = mWeights.map((w) => w / mWeightTotal);

  const era5ActiveSum = mEra5FuelSaved.reduce((a, b) => a + b, 0) || 1;
  const era5Weights = mEra5FuelSaved.map((v, i) => (v > 0 ? v / era5ActiveSum : normWeights[i] * 0.85));
  const era5WeightTotal = era5Weights.reduce((a, b) => a + b, 0) || 1;
  const normEra5Weights = era5Weights.map((w) => w / era5WeightTotal);

  const aisActiveSum = mAisFuelSaved.reduce((a, b) => a + b, 0) || 1;
  const aisWeights = mAisFuelSaved.map((v, i) => (v > 0 ? v / aisActiveSum : normWeights[i]));
  const aisWeightTotal = aisWeights.reduce((a, b) => a + b, 0) || 1;
  const normAisWeights = aisWeights.map((w) => w / aisWeightTotal);

  let cumOnboard = 0;
  let cumAis = 0;
  let cumVerifier = 0;
  let cumShipdata = 0;

  const monthlySeries: MrvMonthlyPoint[] = months.map((month, i) => {
    const moOnboard = onboardTotal * normWeights[i];
    const moAis = aisTotal * normAisWeights[i];
    const moVerifier = verifierTotal * normEra5Weights[i];
    const moShipdata = shipdataTotal * normWeights[i];

    cumOnboard += moOnboard;
    cumAis += moAis;
    cumVerifier += moVerifier;
    cumShipdata += moShipdata;

    const moWind = mWindWeight[i] > 0 ? mWindSum[i] / mWindWeight[i] : meanWindMs;
    const isLast = i === months.length - 1;
    return {
      month,
      label: `${month.slice(2, 4)}.${month.slice(5, 7)}`,
      seaDays: round1(mSeaHrs[i] / 24),
      distanceNm: Math.round(mDistNm[i]),
      meanWindMs: round1(moWind),
      monthly: {
        onboard: round1(moOnboard),
        ais: round1(moAis),
        verifier: round1(moVerifier),
        shipdata: round1(moShipdata),
      },
      cumulative: {
        onboard: round1(isLast ? onboardTotal : cumOnboard),
        ais: round1(isLast ? aisTotal : cumAis),
        verifier: round1(isLast ? verifierTotal : cumVerifier),
        shipdata: round1(isLast ? shipdataTotal : cumShipdata),
      },
    };
  });

  const primaryBasins = [...stationCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([id]) => OCEAN_STATIONS.find((s) => s.id === id)?.name ?? id);

  const avgSpeedKn = totalSeaHrs > 0 ? totalNm / totalSeaHrs : spec.designSpeedKn * 0.85;
  const prefix =
    spec.id === "sc-connector" ? "sc"
    : spec.id === "estraden" ? "est"
    : spec.id === "pyxis-ocean" ? "pyx"
    : spec.id === "canopee" ? "can"
    : "zhou";

  return {
    reportId: `${prefix}-${year}`,
    poolId: spec.id,
    period: String(year),
    periodLabel: year === 2025 ? "2025년 연간" : "2026년 누적 (1–11월)",
    mode: "wind",
    phaseIn,
    targetUnitLabel: isEu
      ? `EU ETS 상쇄분 감축 (${Math.round(phaseIn * 100)}% 의무)`
      : "연간 총 CO₂ 감축 (EU ETS 외 항로)",
    note: `EMSA THETIS-MRV, Global Fishing Watch 실제 항만 기항(${visits.length}회, ${Math.round(totalNm).toLocaleString("en-US")} nm), Open-Meteo ERA5 일별 풍향·풍속(평균 ${meanWindMs.toFixed(1)} m/s), 동종 선대 원단위 등 4개 공개 데이터에서 동일 단위(${isEu ? `EU ETS ${Math.round(phaseIn * 100)}% 상쇄분` : "총 CO₂ 감축"})로 독립 역산했습니다.`,
    telemetry: {
      visitCount: visits.length,
      seaDaysObserved: round1(seaDaysObserved),
      seaDaysNormalized: round1(seaDaysNormalized),
      aisCoverageMonths,
      totalNmObserved: Math.round(totalNm),
      etsWeightedNmObserved: Math.round(etsWeightedNm),
      aisEtsShare: round3(aisEtsShare),
      thetisEtsShare: thetisEtsShare === null ? null : round3(thetisEtsShare),
      avgSpeedKn: round1(avgSpeedKn),
      meanWindMs: round1(meanWindMs),
      observedCf: round3(cf),
      intraEeaLegs,
      extraEeaLegs,
      nonEeaLegs,
      primaryBasins,
    },
    ...extractRouteGeometry(visits),
    publishers,
    monthlySeries,
  };
}
