import {
  EU_SOURCE_LABEL,
  GFW_SOURCE_LABEL,
  PYTH_ACCOUNT,
  PYTH_EXPLORER,
  PYTH_SOURCE_LABEL,
  ZHOU_IMO,
  type EuEtsQuote,
  type GfwPosition,
  type GfwQuote,
  type PythQuote,
  type ThetisRow,
} from "./types";

export function parseEuLatest(body: unknown, fetchedAt: string): EuEtsQuote {
  const record = asRecord(body);
  const eu = asRecord(record?.eu_carbon_price);
  const eur = numberOrNull(eu?.eur_per_tonne);
  const date = stringOrNull(eu?.date);
  if (eur === null) {
    return {
      status: "error",
      sourceLabel: EU_SOURCE_LABEL,
      fetchedAt,
      auctionDate: date,
      eurPerTonne: null,
      monthly: null,
      detail: "응답에 EU 경매가가 없습니다.",
    };
  }
  return {
    status: "live",
    sourceLabel: EU_SOURCE_LABEL,
    fetchedAt,
    auctionDate: date,
    eurPerTonne: eur,
    monthly: null,
    detail: date ? `${date} 경매 낙찰가` : "최근 경매 낙찰가",
  };
}

export function parseEuMonthlyCsv(csv: string): EuEtsQuote["monthly"] {
  const lines = csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#") && !line.startsWith("month,"));
  const last = lines.at(-1);
  if (!last) return null;
  const [month, price, , , auctions] = last.split(",");
  const eur = Number(price);
  const count = Number(auctions);
  if (!month || !Number.isFinite(eur)) return null;
  return {
    month,
    eurPerTonne: eur,
    auctions: Number.isFinite(count) ? count : 0,
  };
}

const PRICE_UPDATE_DISC = "22f123639d7ef4cd";

export function parsePythAccount(bytes: Uint8Array, fetchedAt: string): PythQuote {
  const fail = (detail: string): PythQuote => ({
    status: "error",
    sourceLabel: PYTH_SOURCE_LABEL,
    account: PYTH_ACCOUNT,
    explorerUrl: PYTH_EXPLORER,
    fetchedAt,
    usdPerUsdc: null,
    confUsd: null,
    exponent: null,
    publishTime: null,
    publishUnix: null,
    detail,
  });
  if (bytes.length < 101) return fail("계좌 길이가 짧습니다.");
  const disc = [...bytes.subarray(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (disc !== PRICE_UPDATE_DISC) return fail("Pyth PriceUpdateV2 계좌가 아닙니다.");
  if (bytes[40] !== 1) return fail("검증이 끝나지 않은 가격입니다.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const price = view.getBigInt64(73, true);
  const conf = view.getBigUint64(81, true);
  const exponent = view.getInt32(89, true);
  const publish = view.getBigInt64(93, true);
  if (exponent < -18 || exponent > 8) return fail("지수 범위가 아닙니다.");
  const scale = 10 ** exponent;
  const usd = Number(price) * scale;
  const confUsd = Number(conf) * scale;
  if (!Number.isFinite(usd) || usd <= 0) return fail("가격이 비어 있습니다.");
  const publishUnix = Number(publish);
  return {
    status: "live",
    sourceLabel: PYTH_SOURCE_LABEL,
    account: PYTH_ACCOUNT,
    explorerUrl: PYTH_EXPLORER,
    fetchedAt,
    usdPerUsdc: usd,
    confUsd,
    exponent,
    publishUnix,
    publishTime: Number.isFinite(publishUnix) ? new Date(publishUnix * 1000).toISOString() : null,
    detail: "devnet 계좌를 직접 읽었습니다.",
  };
}

export function parseGfwSearch(body: unknown, imo = ZHOU_IMO): {
  shipName: string | null;
  flag: string | null;
  callsign: string | null;
  mmsi: string | null;
  lengthM: number | null;
  tonnageGt: number | null;
  lastTransmission: string | null;
  vesselId: string | null;
} {
  const empty = {
    shipName: null,
    flag: null,
    callsign: null,
    mmsi: null,
    lengthM: null,
    tonnageGt: null,
    lastTransmission: null,
    vesselId: null,
  };
  const record = asRecord(body);
  const entries = Array.isArray(record?.entries) ? record.entries : [];
  const entry = entries.map(asRecord).find((item) => item && JSON.stringify(item).includes(imo));
  if (!entry) return empty;
  const registries = Array.isArray(entry.registryInfo) ? entry.registryInfo.map(asRecord).filter((item): item is Record<string, unknown> => item !== null) : [];
  const identity = registries.find((item) => digits(item.imo) === imo && item.latestVesselInfo === true)
    ?? registries.find((item) => digits(item.imo) === imo);
  const combinedList = Array.isArray(entry.combinedSourcesInfo)
    ? entry.combinedSourcesInfo.map(asRecord).filter((item): item is Record<string, unknown> => item !== null)
    : [];
  const maxYearTo = (item: Record<string, unknown>) => {
    const arr = [...(Array.isArray(item.shiptypes) ? item.shiptypes : []), ...(Array.isArray(item.geartypes) ? item.geartypes : [])];
    return arr.reduce((best, row) => {
      const yr = numberOrNull(asRecord(row)?.yearTo) ?? 0;
      return Math.max(best, yr);
    }, 0);
  };
  const combined = [...combinedList].sort((a, b) => maxYearTo(b) - maxYearTo(a))[0] ?? null;
  if (!identity && !combined) return empty;
  return {
    shipName: stringOrNull(identity?.shipname ?? identity?.nShipname),
    flag: stringOrNull(identity?.flag),
    callsign: stringOrNull(identity?.callsign),
    mmsi: stringOrNull(identity?.ssvid),
    lengthM: numberOrNull(identity?.lengthM),
    tonnageGt: numberOrNull(identity?.tonnageGt),
    lastTransmission: stringOrNull(identity?.transmissionDateTo),
    vesselId: stringOrNull(combined?.vesselId ?? identity?.id),
  };
}

export function parseGfwVisits(body: unknown): GfwQuote["visits"] {
  const record = asRecord(body);
  const entries = Array.isArray(record?.entries) ? record.entries : [];
  const visits = entries.map((item) => {
    const entry = asRecord(item);
    if (!entry) return null;
    const position = asRecord(entry.position);
    const visit = asRecord(entry.port_visit);
    const port = asRecord(visit?.intermediateAnchorage) ?? asRecord(visit?.startAnchorage);
    return {
      start: stringOrNull(entry.start),
      end: stringOrNull(entry.end),
      port: stringOrNull(port?.name),
      flag: stringOrNull(port?.flag),
      lat: numberOrNull(position?.lat),
      lon: numberOrNull(position?.lon),
    };
  }).filter((item): item is NonNullable<typeof item> => item !== null);
  return visits.sort((a, b) => (b.end ?? "").localeCompare(a.end ?? ""));
}

export function parseGfwPosition(body: unknown): GfwPosition | null {
  const points = collectObjects(body).filter((row) => numberOrNull(row.lat ?? row.latitude) !== null && numberOrNull(row.lon ?? row.longitude) !== null);
  const last = points.at(-1);
  if (!last) return null;
  return {
    lat: numberOrNull(last.lat ?? last.latitude) as number,
    lon: numberOrNull(last.lon ?? last.longitude) as number,
    timestamp: stringOrNull(last.timestamp ?? last.timespan ?? last.date),
  };
}

export function emptyGfw(fetchedAt: string, status: GfwQuote["status"], detail: string, imo = ZHOU_IMO): GfwQuote {
  return {
    status,
    sourceLabel: GFW_SOURCE_LABEL,
    imo,
    fetchedAt,
    shipName: null,
    flag: null,
    callsign: null,
    mmsi: null,
    lengthM: null,
    tonnageGt: null,
    lastTransmission: null,
    vesselId: null,
    position: null,
    visits: [],
    detail,
  };
}

const IMO_KEYS = ["imo", "imo number", "imo no", "imo no."];

export function thetisRowsFromTable(headers: string[], records: string[][], imo = ZHOU_IMO): ThetisRow[] {
  const normalized = headers.map(normalizeHeader);
  const imoIndex = normalized.findIndex((header) => IMO_KEYS.includes(header) || header.startsWith("imo "));
  if (imoIndex < 0) return [];
  const nameIndex = normalized.findIndex((header) => header === "name" || header === "ship name" || header === "vessel name");
  const periodIndex = normalized.findIndex((header) => header.includes("reporting period") || header === "year");
  const totalIndex = normalized.findIndex((header) =>
    header.includes("total") && header.includes("co2") && header.includes("emission") && !header.includes("per") && !header.includes("assigned"),
  );
  const etsIndex = normalized.findIndex((header) =>
    header.includes("eu ets")
    || header.includes("2003 87")
    || header.includes("directive 2003")
    || (header.includes("assigned") && header.includes("ets")),
  );
  return records.flatMap((cells) => {
    const value = digits(cells[imoIndex] ?? "");
    if (value !== imo) return [];
    const mapped: Record<string, string> = {};
    headers.forEach((header, index) => {
      mapped[header] = cells[index] ?? "";
    });
    return [{
      imo: value,
      name: nameIndex >= 0 ? cells[nameIndex] || null : null,
      period: periodIndex >= 0 ? cells[periodIndex] || null : null,
      totalCo2: totalIndex >= 0 ? cells[totalIndex] || null : null,
      etsCo2: etsIndex >= 0 ? cells[etsIndex] || null : null,
      cells: mapped,
    }];
  });
}

export function parseThetisCsv(csv: string, imo = ZHOU_IMO): { headers: string[]; rows: ThetisRow[] } {
  const table = parseCsv(csv);
  if (table.length === 0) return { headers: [], rows: [] };
  const headers = table[0] ?? [];
  return { headers, rows: thetisRowsFromTable(headers, table.slice(1), imo) };
}

export function normalizeHeader(value: string): string {
  return value
    .toLowerCase()
    .replace(/[₂²]/g, "2")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let cell = "";
  let row: string[] = [];
  let quoted = false;
  for (let i = 0; i < csv.length; i += 1) {
    const char = csv[i];
    if (quoted) {
      if (char === "\"" && csv[i + 1] === "\"") {
        cell += "\"";
        i += 1;
      } else if (char === "\"") quoted = false;
      else cell += char;
      continue;
    }
    if (char === "\"") quoted = true;
    else if (char === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n") {
      row.push(cell.trim());
      if (row.some((item) => item.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") cell += char;
  }
  row.push(cell.trim());
  if (row.some((item) => item.length > 0)) rows.push(row);
  return rows;
}

function digits(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function stringOrNull(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function collectObjects(value: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    value.forEach((item) => collectObjects(item, out));
    return out;
  }
  const record = asRecord(value);
  if (!record) return out;
  out.push(record);
  Object.values(record).forEach((item) => collectObjects(item, out));
  return out;
}

export function findThetisHeader(rows: string[][]): number {
  return rows.findIndex((row) => row.some((cell) => normalizeHeader(cell) === "imo number"));
}
