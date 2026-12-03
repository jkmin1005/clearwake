import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import { findThetisHeader } from "../lib/market/parse";

const SOURCE_LABEL = "EMSA THETIS-MRV 2025 공개 보고서 (v101, 2026-11-30)";
const ZHOU = "9844112";
const DEFAULT_XLSX = "/cursor/stores/bot/clearwake/thetis/2025-v101-30112026-EU MRV Publication of information.xlsx";

interface Ship {
  imo: string;
  name: string;
  shipType: string;
  reportingPeriod: number;
  technicalEfficiency: string | null;
  totalCo2: number;
  etsCo2: number | null;
}

function textTable(sheet: XLSX.WorkSheet): string[][] {
  const table = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" }) as unknown[][];
  return table.map((row) => row.map((cell) => String(cell ?? "").trim()));
}

function indexOfHeader(headers: string[], predicate: (header: string) => boolean): number {
  return headers.findIndex((header) => predicate(header.toLowerCase().replace(/[₂²]/g, "2")));
}

function num(value: string): number | null {
  if (!value || value === "null") return null;
  const parsed = Number(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function closest(ships: Ship[], center: number, count: number): Ship[] {
  return [...ships]
    .sort((a, b) => Math.abs(a.totalCo2 - center) - Math.abs(b.totalCo2 - center) || a.imo.localeCompare(b.imo))
    .slice(0, count);
}

function shipsFromSheet(rows: string[][]): { ships: Ship[]; zhou: boolean; dataRows: number } {
  const headerAt = findThetisHeader(rows);
  if (headerAt < 0) return { ships: [], zhou: false, dataRows: 0 };
  const headers = rows[headerAt] ?? [];
  const imoAt = indexOfHeader(headers, (header) => header.includes("imo number"));
  const nameAt = indexOfHeader(headers, (header) => header === "name");
  const typeAt = indexOfHeader(headers, (header) => header.includes("ship type"));
  const periodAt = indexOfHeader(headers, (header) => header.includes("reporting period"));
  const techAt = indexOfHeader(headers, (header) => header.includes("technical efficiency"));
  const totalAt = indexOfHeader(headers, (header) => header.startsWith("total co2 emissions"));
  const etsAt = indexOfHeader(headers, (header) => header.includes("2003/87") || header.includes("2003/87/ec"));
  let zhou = false;
  const ships: Ship[] = [];
  for (const row of rows.slice(headerAt + 1)) {
    const imo = (row[imoAt] ?? "").replace(/\D/g, "");
    if (!imo) continue;
    if (imo === ZHOU) zhou = true;
    const total = num(row[totalAt] ?? "");
    if (total === null || total <= 0) continue;
    const type = row[typeAt] ?? "";
    if (type !== "Bulk carrier" && type !== "Oil tanker") continue;
    ships.push({
      imo,
      name: row[nameAt] ?? "",
      shipType: type,
      reportingPeriod: num(row[periodAt] ?? "") ?? 2025,
      technicalEfficiency: row[techAt] || null,
      totalCo2: total,
      etsCo2: num(row[etsAt] ?? ""),
    });
  }
  return { ships, zhou, dataRows: Math.max(0, rows.length - headerAt - 1) };
}

const source = process.argv[2] ?? DEFAULT_XLSX;
const book = XLSX.readFile(source, { cellDates: false });
const sheets = book.SheetNames.map((name) => {
  const rows = textTable(book.Sheets[name]);
  const parsed = shipsFromSheet(rows);
  return { name, ...parsed };
});
const full = sheets.find((sheet) => sheet.name.includes("Full"));
const zhouPresent = sheets.some((sheet) => sheet.zhou);
const groups = ["Bulk carrier", "Oil tanker"].map((shipType) => {
  const group = (full?.ships ?? []).filter((ship) => ship.shipType === shipType);
  const med = median(group.map((ship) => ship.totalCo2));
  return {
    shipType,
    count: group.length,
    medianTotalCo2: med,
    medianEtsCo2: median(group.map((ship) => ship.etsCo2).filter((value): value is number => value !== null)),
    picked: med === null ? [] : closest(group, med, 4),
  };
});

const derived = {
  sourceLabel: SOURCE_LABEL,
  version: "v101",
  generatedOn: "2026-11-30",
  reportingPeriod: 2025,
  zhouImo: ZHOU,
  zhouPresent,
  zhouLabel: zhouPresent ? "공개 보고서에 이 IMO가 있습니다." : "EU MRV 대상 아님 (EU 기항 없음)",
  windAssistLabeled: false as const,
  windAssistDetail: "전체 시트 문자열에서 rotor, Flettner, Norsepower, WindWings를 찾지 못했습니다. 로터세일 선박으로 고르지 않았습니다.",
  sizeDetail: "파일에 DWT가 없습니다. 아래 배는 선종 총 CO₂의 중앙값에 가까운 배이며, SEA ZHOUSHAN과 같은 크기라는 뜻이 아닙니다.",
  sheets: sheets.map((sheet) => ({
    name: sheet.name,
    dataRows: sheet.dataRows,
    zhouPresent: sheet.zhou,
  })),
  summary: groups.map(({ shipType, count, medianTotalCo2, medianEtsCo2 }) => ({
    shipType,
    count,
    medianTotalCo2,
    medianEtsCo2,
  })),
  comparables: groups.flatMap((group) => group.picked.map((ship) => ({
    ...ship,
    unit: "m tonnes" as const,
    why: `${group.shipType} 총 CO₂ 중앙값 ${group.medianTotalCo2}에 가까운 2025년 전체 보고`,
  }))),
};

const outDir = path.join(process.cwd(), "data", "thetis");
mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, "2025-v101-derived.json");
writeFileSync(out, `${JSON.stringify(derived, null, 2)}\n`);
console.log(out, "comparables", derived.comparables.length, "zhou", zhouPresent);
