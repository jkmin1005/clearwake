import { EUR_USD, EUR_USD_AS_OF } from "../basis";
import { pools } from "../data";
import { parseEuLatest, parseEuMonthlyCsv, parseGfwSearch, parseGfwVisits, parsePythAccount, emptyGfw } from "./parse";
import { loadDerivedThetis, loadThetisQuote } from "./thetis";
import {
  EU_SOURCE_LABEL,
  FX_SOURCE_LABEL,
  GFW_SOURCE_LABEL,
  PYTH_ACCOUNT,
  type AllowanceQuote,
  type EuEtsQuote,
  type FxQuote,
  type MarketSnapshot,
  type GfwQuote,
  type PythQuote,
} from "./types";

const EU_LATEST = "https://carbonprice.co.uk/api/v1/latest";
const EU_MONTHLY = "https://carbonprice.co.uk/data/eu-carbon-price-monthly.csv";
const FX_LATEST = "https://api.frankfurter.dev/v1/latest?from=EUR&to=USD,KRW";
const PYTH_RPC = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";

const memory = new Map<string, { at: number; value: unknown }>();

async function remember<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await load();
  memory.set(key, { at: Date.now(), value });
  return value;
}

export async function loadMarket(): Promise<MarketSnapshot> {
  const fetchedAt = new Date().toISOString();
  const [eu, fx, pyth, fleet] = await Promise.all([
    remember("eu", 60 * 60 * 1000, () => loadEu(fetchedAt)),
    remember("fx", 6 * 60 * 60 * 1000, () => loadFx(fetchedAt)),
    remember("pyth", 60 * 1000, () => loadPyth(fetchedAt)),
    remember("gfw-fleet", 30 * 60 * 1000, () => loadFleet(fetchedAt)),
  ]);
  const thetisQuote = loadThetisQuote();
  const derived = loadDerivedThetis();
  return {
    fetchedAt,
    eu,
    fx,
    pyth,
    gfw: fleet[0],
    fleet,
    thetis: {
      ...thetisQuote,
      detail: derived?.zhouLabel ?? thetisQuote.detail,
    },
    allowances: allowanceQuotes(eu),
  };
}

export function allowanceQuotes(eu: EuEtsQuote): AllowanceQuote[] {
  return pools.filter((pool) => pool.carbonMode === "allowance" && pool.regime !== "K-ETS").map((pool) => {
    if (pool.allowanceSavingsT === 0) {
      return {
        poolId: pool.id,
        eur: 0,
        detail: pool.allowanceNote,
      };
    }
    if (pool.regime === "EU ETS" && eu.status === "live" && eu.eurPerTonne !== null) {
      const eur = round2(pool.allowanceSavingsT * eu.eurPerTonne);
      return {
        poolId: pool.id,
        eur,
        detail: `2025년 유럽 상쇄분 추정 ${pool.allowanceSavingsT.toLocaleString("en-US")} t × €${eu.eurPerTonne} = €${eur.toLocaleString("en-US")}. 톤수는 공개 보고에 감축률을 되돌린 값이고, 단가는 경매가입니다.`,
      };
    }
    return {
      poolId: pool.id,
      eur: null,
      detail: "EU 경매가를 가져오지 못했습니다. 절감액을 계산하지 않습니다.",
    };
  });
}

async function loadFx(fetchedAt: string): Promise<FxQuote> {
  try {
    const res = await fetch(FX_LATEST, { cache: "no-store" });
    if (!res.ok) return fallbackFx(fetchedAt, `ECB 환율 응답 ${res.status}, 기준값 사용`);
    const body = (await res.json()) as { date?: string; rates?: { USD?: number; KRW?: number } };
    const rate = body.rates?.USD;
    const krw = body.rates?.KRW;
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
      return fallbackFx(fetchedAt, "응답에 USD 환율이 없어 기준값 사용");
    }
    const eurKrw = typeof krw === "number" && Number.isFinite(krw) && krw > 0 ? round2(krw) : null;
    const usdKrw = eurKrw !== null ? round2(eurKrw / rate) : null;
    return {
      status: "live",
      sourceLabel: FX_SOURCE_LABEL,
      fetchedAt,
      date: body.date ?? EUR_USD_AS_OF,
      eurUsd: rate,
      eurKrw,
      usdKrw,
      detail:
        usdKrw !== null
          ? `${body.date ?? EUR_USD_AS_OF} ECB 고시 EUR/USD ${rate.toFixed(4)} · USD/KRW ₩${usdKrw.toLocaleString("ko-KR")}`
          : `${body.date ?? EUR_USD_AS_OF} ECB 고시 EUR/USD`,
    };
  } catch {
    return fallbackFx(fetchedAt, `${EUR_USD_AS_OF} ECB 기준환율 폴백`);
  }
}

function fallbackFx(fetchedAt: string, detail: string): FxQuote {
  return {
    status: "fallback",
    sourceLabel: FX_SOURCE_LABEL,
    fetchedAt,
    date: EUR_USD_AS_OF,
    eurUsd: EUR_USD,
    eurKrw: null,
    usdKrw: null,
    detail,
  };
}

async function loadEu(fetchedAt: string): Promise<EuEtsQuote> {
  try {
    const [latestRes, monthlyRes] = await Promise.all([
      fetch(EU_LATEST, { cache: "no-store" }),
      fetch(EU_MONTHLY, { cache: "no-store" }),
    ]);
    if (!latestRes.ok) {
      return failedEu(fetchedAt, `경매가 응답 ${latestRes.status}`);
    }
    const quote = parseEuLatest(await latestRes.json(), fetchedAt);
    if (monthlyRes.ok) quote.monthly = parseEuMonthlyCsv(await monthlyRes.text());
    return quote;
  } catch (error) {
    return failedEu(fetchedAt, error instanceof Error ? error.message : "경매가를 읽지 못했습니다.");
  }
}

function failedEu(fetchedAt: string, detail: string): EuEtsQuote {
  return {
    status: "error",
    sourceLabel: EU_SOURCE_LABEL,
    fetchedAt,
    auctionDate: null,
    eurPerTonne: null,
    monthly: null,
    detail,
  };
}

async function loadPyth(fetchedAt: string): Promise<PythQuote> {
  try {
    const response = await fetch(PYTH_RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [PYTH_ACCOUNT, { encoding: "base64" }],
      }),
      cache: "no-store",
    });
    if (!response.ok) return failedPyth(fetchedAt, `RPC ${response.status}`);
    const body = await response.json() as { result?: { value?: { data?: [string, string] } } };
    const encoded = body.result?.value?.data?.[0];
    if (!encoded) return failedPyth(fetchedAt, "devnet에 가격 계좌가 없습니다.");
    return parsePythAccount(Buffer.from(encoded, "base64"), fetchedAt);
  } catch (error) {
    return failedPyth(fetchedAt, error instanceof Error ? error.message : "Pyth 계좌를 읽지 못했습니다.");
  }
}

function failedPyth(fetchedAt: string, detail: string): PythQuote {
  return {
    status: "error",
    sourceLabel: "Pyth devnet USDC/USD",
    account: PYTH_ACCOUNT,
    explorerUrl: `https://explorer.solana.com/address/${PYTH_ACCOUNT}?cluster=devnet`,
    fetchedAt,
    usdPerUsdc: null,
    confUsd: null,
    exponent: null,
    publishTime: null,
    publishUnix: null,
    detail,
  };
}

const FLEET_IMOS = ["9131993", "9869162", "9181077", "9798856", "9844112", "9924120", "9316115"];

async function loadFleet(fetchedAt: string): Promise<GfwQuote[]> {
  return Promise.all(FLEET_IMOS.map((imo) => loadGfw(fetchedAt, imo)));
}

async function loadGfw(fetchedAt: string, imo: string): Promise<GfwQuote> {
  const token = process.env.GFW_API_TOKEN;
  if (!token) {
    return emptyGfw(fetchedAt, "sample", "GFW_API_TOKEN이 없습니다. 선명과 기항을 만들지 않습니다.", imo);
  }
  try {
    const response = await fetch(
      `https://gateway.api.globalfishingwatch.org/v3/vessels/search?query=${imo}&datasets[0]=public-global-vessel-identity:latest&limit=5`,
      { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
    );
    if (!response.ok) {
      return emptyGfw(fetchedAt, "error", `선박 검색 응답 ${response.status}`, imo);
    }
    const identity = parseGfwSearch(await response.json(), imo);
    if (!identity.shipName && !identity.vesselId) {
      return emptyGfw(fetchedAt, "error", `이 토큰 응답에서 IMO ${imo}를 찾지 못했습니다.`, imo);
    }
    const visits = identity.vesselId ? await loadGfwVisits(token, identity.vesselId) : [];
    const latest = visits[0];
    const position = latest && latest.lat !== null && latest.lon !== null
      ? { lat: latest.lat, lon: latest.lon, timestamp: latest.end }
      : null;
    return {
      status: "live" as const,
      sourceLabel: GFW_SOURCE_LABEL,
      imo,
      fetchedAt,
      ...identity,
      position,
      visits,
      detail: visits.length > 0
        ? "위성 선박 식별 및 최근 입출항 위치 기준"
        : "신원은 읽었고, 최근 기항 이벤트는 없습니다.",
    };
  } catch (error) {
    return emptyGfw(fetchedAt, "error", error instanceof Error ? error.message : "GFW 조회에 실패했습니다.", imo);
  }
}

async function loadGfwVisits(token: string, vesselId: string) {
  const dataset = "public-global-port-visits-events:latest";
  const countUrl = `https://gateway.api.globalfishingwatch.org/v3/events?datasets[0]=${dataset}&vessels[0]=${vesselId}&limit=1&offset=0&start-date=2024-01-01&end-date=2026-12-31`;
  const countResponse = await fetch(countUrl, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!countResponse.ok) return [];
  const countBody = await countResponse.json() as { total?: number };
  const total = typeof countBody.total === "number" ? countBody.total : 0;
  const offset = Math.max(0, total - 5);
  const pageUrl = `https://gateway.api.globalfishingwatch.org/v3/events?datasets[0]=${dataset}&vessels[0]=${vesselId}&limit=5&offset=${offset}&start-date=2024-01-01&end-date=2026-12-31`;
  const page = await fetch(pageUrl, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!page.ok) return [];
  return parseGfwVisits(await page.json());
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
