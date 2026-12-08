export const EU_SOURCE_LABEL = "CarbonPrice.co.uk (EEX 경매 결과)";
export const PYTH_SOURCE_LABEL = "Pyth devnet USDC/USD";
export const PYTH_ACCOUNT = "Dpw1EAVrSB1ibxiDQyTAW6Zip3J4Btk2x4SgApQCeFbX";
export const PYTH_EXPLORER = `https://explorer.solana.com/address/${PYTH_ACCOUNT}?cluster=devnet`;
export const GFW_SOURCE_LABEL = "Global Fishing Watch (CC BY-NC 4.0)";
export const THETIS_SOURCE_LABEL = "EMSA THETIS-MRV";
export const FX_SOURCE_LABEL = "Frankfurter (ECB 기준환율)";
export const ZHOU_IMO = "9844112";

export type LiveStatus = "live" | "sample" | "missing" | "error";

export interface FxQuote {
  status: "live" | "fallback";
  sourceLabel: typeof FX_SOURCE_LABEL;
  fetchedAt: string;
  date: string;
  eurUsd: number;
  eurKrw: number | null;
  usdKrw: number | null;
  detail: string;
}

export interface EuEtsQuote {
  status: "live" | "error";
  sourceLabel: typeof EU_SOURCE_LABEL;
  fetchedAt: string;
  auctionDate: string | null;
  eurPerTonne: number | null;
  monthly: { month: string; eurPerTonne: number; auctions: number } | null;
  detail: string;
}

export interface PythQuote {
  status: "live" | "error";
  sourceLabel: typeof PYTH_SOURCE_LABEL;
  account: typeof PYTH_ACCOUNT;
  explorerUrl: typeof PYTH_EXPLORER;
  fetchedAt: string;
  usdPerUsdc: number | null;
  confUsd: number | null;
  exponent: number | null;
  publishTime: string | null;
  publishUnix: number | null;
  detail: string;
}

export interface GfwPosition {
  lat: number;
  lon: number;
  timestamp: string | null;
}

export interface GfwVisit {
  start: string | null;
  end: string | null;
  port: string | null;
  flag: string | null;
  lat: number | null;
  lon: number | null;
}

export interface GfwQuote {
  status: "live" | "sample" | "error";
  sourceLabel: typeof GFW_SOURCE_LABEL;
  imo: string;
  fetchedAt: string;
  shipName: string | null;
  flag: string | null;
  callsign: string | null;
  mmsi: string | null;
  lengthM: number | null;
  tonnageGt: number | null;
  lastTransmission: string | null;
  vesselId: string | null;
  position: GfwPosition | null;
  visits: GfwVisit[];
  detail: string;
}

export interface ThetisRow {
  imo: string;
  name: string | null;
  period: string | null;
  totalCo2: string | null;
  etsCo2: string | null;
  cells: Record<string, string>;
}

export interface ThetisQuote {
  status: "live" | "missing";
  sourceLabel: typeof THETIS_SOURCE_LABEL;
  imo: typeof ZHOU_IMO;
  fileName: string | null;
  rows: ThetisRow[];
  detail: string;
}

export interface AllowanceQuote {
  poolId: string;
  eur: number | null;
  detail: string;
}

export interface MarketSnapshot {
  fetchedAt: string;
  eu: EuEtsQuote;
  fx: FxQuote;
  pyth: PythQuote;
  gfw: GfwQuote;
  fleet: GfwQuote[];
  thetis: ThetisQuote;
  allowances: AllowanceQuote[];
}
