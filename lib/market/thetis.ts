import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import { findThetisHeader, parseThetisCsv, thetisRowsFromTable } from "./parse";
import { THETIS_SOURCE_LABEL, ZHOU_IMO, type ThetisQuote, type ThetisRow } from "./types";

export interface ThetisDerived {
  sourceLabel: string;
  version: string;
  generatedOn: string;
  reportingPeriod: number;
  zhouImo: string;
  zhouPresent: boolean;
  zhouLabel: string;
  windAssistLabeled: false;
  windAssistDetail: string;
  sizeDetail: string;
  sheets: { name: string; dataRows: number; zhouPresent: boolean }[];
  summary: {
    shipType: string;
    count: number;
    medianTotalCo2: number | null;
    medianEtsCo2: number | null;
  }[];
  comparables: ThetisComparable[];
}

export interface ThetisComparable {
  imo: string;
  name: string;
  shipType: string;
  reportingPeriod: number;
  technicalEfficiency: string | null;
  totalCo2: number;
  etsCo2: number | null;
  unit: "m tonnes";
  why: string;
}

const DERIVED_NAME = "2025-v101-derived.json";

export function thetisDir(): string {
  return path.join(process.cwd(), "data", "thetis");
}

export function loadDerivedThetis(): ThetisDerived | null {
  const file = path.join(thetisDir(), DERIVED_NAME);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8")) as ThetisDerived;
}

export function loadThetisQuote(): ThetisQuote {
  const derived = loadDerivedThetis();
  const rawRows = readRawThetisFiles(ZHOU_IMO);
  const rows = rawRows.rows.length > 0 ? rawRows.rows : [];
  if (!derived && rows.length === 0 && rawRows.files.length === 0) {
    return {
      status: "missing",
      sourceLabel: THETIS_SOURCE_LABEL,
      imo: ZHOU_IMO,
      fileName: null,
      rows: [],
      detail: "data/thetis 에 EMSA 공개 보고서가 없습니다. 전체 xlsx는 올리지 않고, scripts/build-thetis.ts 로 요약 JSON을 만듭니다.",
    };
  }
  const zhouInRaw = rows.some((row) => row.imo === ZHOU_IMO);
  const zhouPresent = zhouInRaw || Boolean(derived?.zhouPresent);
  return {
    status: "live",
    sourceLabel: THETIS_SOURCE_LABEL,
    imo: ZHOU_IMO,
    fileName: rawRows.files[0] ?? DERIVED_NAME,
    rows,
    detail: zhouPresent
      ? "이 IMO가 공개 보고서에 있습니다."
      : "EU MRV 대상 아님 (EU 기항 없음)",
  };
}

export function readRawThetisFiles(imo: string): { files: string[]; rows: ThetisRow[] } {
  const dir = thetisDir();
  if (!existsSync(dir)) return { files: [], rows: [] };
  const files = readdirSync(dir).filter((name) => /\.(csv|xlsx|xls)$/i.test(name));
  const rows: ThetisRow[] = [];
  for (const name of files) {
    const full = path.join(dir, name);
    if (name.toLowerCase().endsWith(".csv")) {
      rows.push(...parseThetisCsv(readFileSync(full, "utf8"), imo).rows);
      continue;
    }
    const book = XLSX.read(readFileSync(full), { type: "buffer", cellDates: false });
    for (const sheetName of book.SheetNames) {
      const sheet = book.Sheets[sheetName];
      if (!sheet) continue;
      const table = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" }) as unknown[][];
      const asText = table.map((row) => row.map((cell) => String(cell ?? "")));
      const headerAt = findThetisHeader(asText);
      if (headerAt < 0) continue;
      const headers = asText[headerAt] ?? [];
      rows.push(...thetisRowsFromTable(headers, asText.slice(headerAt + 1), imo));
    }
  }
  return { files, rows };
}

export function rowsFromSheet(table: unknown[][], imo = ZHOU_IMO): ThetisRow[] {
  const asText = table.map((row) => row.map((cell) => String(cell ?? "")));
  const headerAt = findThetisHeader(asText);
  if (headerAt < 0) return [];
  return thetisRowsFromTable(asText[headerAt] ?? [], asText.slice(headerAt + 1), imo);
}
