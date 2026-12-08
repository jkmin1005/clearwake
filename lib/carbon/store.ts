import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PublicKey } from "@solana/web3.js";
import { getMint } from "@solana/spl-token";
import { pools, reports } from "@/lib/data";
import { aggregate } from "@/lib/oracle";
import { loadMarket } from "@/lib/market/load";
import { connection } from "@/lib/chain/send";
import { enrichLoan, fromMicro, round2, round4 } from "@/lib/carbon/math";
import type {
  CarbonAsset,
  CarbonConfig,
  CarbonLedger,
  CarbonOverview,
  CarbonPriceQuote,
  CarbonVaultBalances,
  MintableReportQuota,
  SharePoolId,
} from "@/lib/carbon/types";

const PREFERRED_STATE_DIR = process.env.CLEARWAKE_STATE_DIR || "/opt/clearwake/state";
const KETS_ASSUMED_KRW = 10_200; // 시뮬레이션 참고 가정가 (KRX 무료 실시간 API 미제공)
const FALLBACK_USD_KRW = 1_312.32; // ECB 환율 응답 실패 시에만 사용하는 폴백
const SHARE_POOL_IDS: SharePoolId[] = ["sc-connector", "estraden", "pyxis-ocean", "busan-amp"];

function resolveStateDir(): string {
  try {
    fs.mkdirSync(PREFERRED_STATE_DIR, { recursive: true });
    fs.accessSync(PREFERRED_STATE_DIR, fs.constants.W_OK);
    return PREFERRED_STATE_DIR;
  } catch {
    const tmpDir = path.join(os.tmpdir(), "clearwake-state");
    fs.mkdirSync(tmpDir, { recursive: true });
    return tmpDir;
  }
}

export function readCarbonConfig(): CarbonConfig {
  const filePath = path.join(process.cwd(), "data/carbon.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as CarbonConfig;
}

function ledgerPath(): string {
  return path.join(resolveStateDir(), "carbon-ledger.json");
}

function defaultLedger(): CarbonLedger {
  const cfg = readCarbonConfig();
  return {
    version: 1,
    updatedAt: cfg.createdAt,
    issuances: [
      {
        id: "iss-genesis-eua",
        reportId: "sc-2026",
        poolId: "sc-connector",
        poolName: "SC CONNECTOR",
        asset: "EUA",
        tonnes: 500,
        recipient: cfg.assets.EUA.treasuryVault,
        destination: "treasury",
        issuer: cfg.authority,
        txSignature: cfg.assets.EUA.genesisIssuanceTx,
        createdAt: cfg.createdAt,
      },
      {
        id: "iss-genesis-kau",
        reportId: "busan-2026",
        poolId: "busan-amp",
        poolName: "HMM NURI · 부산항 AMP",
        asset: "KAU",
        tonnes: 100,
        recipient: cfg.assets.KAU.treasuryVault,
        destination: "treasury",
        issuer: cfg.authority,
        txSignature: cfg.assets.KAU.genesisIssuanceTx,
        createdAt: cfg.createdAt,
      },
    ],
    trades: [],
    retirements: [],
    loans: [],
  };
}

export function readCarbonLedger(): CarbonLedger {
  const file = ledgerPath();
  if (!fs.existsSync(file)) return defaultLedger();
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as CarbonLedger;
  } catch {
    return defaultLedger();
  }
}

export function writeCarbonLedger(next: CarbonLedger): void {
  const file = ledgerPath();
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  next.updatedAt = new Date().toISOString();
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, file);
}

export async function loadCarbonPrices(): Promise<Record<CarbonAsset, CarbonPriceQuote>> {
  const market = await loadMarket();
  const euaEur = market.eu.eurPerTonne ?? 84.19;
  const eurUsd = market.fx.eurUsd ?? 1.0865;
  const liveUsdKrw = market.fx.usdKrw;
  const usdKrw = liveUsdKrw ?? FALLBACK_USD_KRW;
  const fxLive = liveUsdKrw !== null;

  const euaUsd = round2(euaEur * eurUsd);
  const kauUsd = round2(KETS_ASSUMED_KRW / usdKrw);

  return {
    EUA: {
      asset: "EUA",
      symbol: "cwEUA",
      name: "EU ETS 해양 감축 배출권",
      regime: "EU ETS",
      priceUsd: euaUsd,
      nativePrice: `€${euaEur.toFixed(2)}`,
      sourceLabel: `${market.eu.sourceLabel} × ECB EUR/USD ${eurUsd.toFixed(4)}`,
      asOf: market.eu.auctionDate ?? market.fetchedAt.slice(0, 10),
      isAssumption: market.eu.status !== "live",
      fxDetail: `ECB ${market.fx.date} EUR/USD ${eurUsd.toFixed(4)}`,
    },
    KAU: {
      asset: "KAU",
      symbol: "cwKAU",
      name: "K-ETS 부산항 AMP 배출권",
      regime: "K-ETS",
      priceUsd: kauUsd,
      nativePrice: `₩${KETS_ASSUMED_KRW.toLocaleString("ko-KR")} (가정)`,
      sourceLabel: fxLive
        ? `K-ETS 시뮬레이션 참고 가정가(₩${KETS_ASSUMED_KRW.toLocaleString("ko-KR")}) ÷ ECB 실시간 USD/KRW ₩${usdKrw.toLocaleString("ko-KR")}`
        : `K-ETS 시뮬레이션 참고 가정가(₩${KETS_ASSUMED_KRW.toLocaleString("ko-KR")}) ÷ 폴백 환율 ₩${usdKrw.toLocaleString("ko-KR")}`,
      asOf: market.fx.date,
      isAssumption: true,
      fxDetail: fxLive
        ? `ECB ${market.fx.date} 실시간 USD/KRW ₩${usdKrw.toLocaleString("ko-KR")}`
        : `환율 폴백 ₩${usdKrw.toLocaleString("ko-KR")}`,
    },
  };
}

export function computeMintableQuotas(ledger: CarbonLedger): MintableReportQuota[] {
  const issuedByReport = new Map<string, number>();
  for (const row of ledger.issuances) {
    issuedByReport.set(row.reportId, (issuedByReport.get(row.reportId) ?? 0) + row.tonnes);
  }

  const quotas: MintableReportQuota[] = [];
  for (const report of reports) {
    if (!report.synthesized) continue;
    const pool = pools.find((p) => p.id === report.poolId);
    if (!pool) continue;
    if (pool.carbonMode === "allowance" && pool.allowanceSavingsT === 0) continue;

    const asset: CarbonAsset = pool.carbonMode === "credit" ? "KAU" : "EUA";
    const regime: "EU ETS" | "K-ETS" = asset === "KAU" ? "K-ETS" : "EU ETS";
    const agg = aggregate(report.observations);
    const verifiedTonnes = agg.median !== null && agg.median > 0 ? round2(agg.median) : 0;
    const issuedTonnes = round2(issuedByReport.get(report.id) ?? 0);
    const remainingTonnes = round2(Math.max(0, verifiedTonnes - issuedTonnes));
    const ciHalfWidthPct =
      agg.median > 0 && Number.isFinite(agg.ci95.high) && Number.isFinite(agg.ci95.low)
        ? round2((((agg.ci95.high - agg.ci95.low) / 2) / agg.median) * 100)
        : null;

    let blockReason: string | null = null;
    if (agg.status !== "verified") {
      blockReason =
        agg.status === "hold"
          ? "4개 출처 신뢰구간 초과(±15%)로 검증 보류 — 발행 자동 차단"
          : "유효 출처 3곳 미만으로 검증 대기 중";
    } else if (remainingTonnes <= 0) {
      blockReason = "해당 회차 검증 한도 전량 발행 완료";
    }

    quotas.push({
      reportId: report.id,
      poolId: pool.id,
      poolName: pool.name,
      periodLabel: report.periodLabel,
      asset,
      regime,
      status: agg.status,
      verifiedTonnes,
      issuedTonnes,
      remainingTonnes,
      ciHalfWidthPct,
      eligible: blockReason === null,
      blockReason,
    });
  }

  quotas.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    return b.reportId.localeCompare(a.reportId);
  });
  return quotas;
}

async function readTokenBalanceSafe(address: string): Promise<number> {
  try {
    const res = await connection().getTokenAccountBalance(new PublicKey(address));
    return round4(fromMicro(res.value.amount));
  } catch {
    return 0;
  }
}

async function readMintSupplySafe(address: string): Promise<number> {
  try {
    const info = await getMint(connection(), new PublicKey(address));
    return round4(fromMicro(info.supply));
  } catch {
    return 0;
  }
}

export async function loadVaultBalances(config: CarbonConfig): Promise<CarbonVaultBalances> {
  const [
    euaTreasury,
    euaCollateral,
    euaTotalSupply,
    kauTreasury,
    kauCollateral,
    kauTotalSupply,
    usdcMarketLiquidity,
    usdcCollateralLocked,
    ...shareBals
  ] = await Promise.all([
    readTokenBalanceSafe(config.assets.EUA.treasuryVault),
    readTokenBalanceSafe(config.assets.EUA.collateralVault),
    readMintSupplySafe(config.assets.EUA.mint),
    readTokenBalanceSafe(config.assets.KAU.treasuryVault),
    readTokenBalanceSafe(config.assets.KAU.collateralVault),
    readMintSupplySafe(config.assets.KAU.mint),
    readTokenBalanceSafe(config.usdcMarketVault),
    readTokenBalanceSafe(config.usdcCollateralVault),
    ...SHARE_POOL_IDS.map((pid) =>
      config.shareCollaterals?.[pid]?.collateralVault
        ? readTokenBalanceSafe(config.shareCollaterals[pid].collateralVault)
        : Promise.resolve(0),
    ),
  ]);

  const shareCollateralLocked = {
    "sc-connector": shareBals[0] ?? 0,
    estraden: shareBals[1] ?? 0,
    "pyxis-ocean": shareBals[2] ?? 0,
    "busan-amp": shareBals[3] ?? 0,
  } as Record<SharePoolId, number>;

  const totalShareCollateralUsd = round2(
    SHARE_POOL_IDS.reduce(
      (sum, pid) => sum + shareCollateralLocked[pid] * (config.shareCollaterals?.[pid]?.unitPriceUsd ?? 1),
      0,
    ),
  );

  return {
    euaTreasury,
    euaCollateral,
    euaTotalSupply,
    kauTreasury,
    kauCollateral,
    kauTotalSupply,
    usdcMarketLiquidity,
    usdcCollateralLocked,
    shareCollateralLocked,
    totalShareCollateralUsd,
  };
}

export async function loadCarbonOverview(): Promise<CarbonOverview> {
  const config = readCarbonConfig();
  const ledger = readCarbonLedger();
  const [prices, vaults] = await Promise.all([
    loadCarbonPrices(),
    loadVaultBalances(config),
  ]);
  const quotas = computeMintableQuotas(ledger);
  const nowMs = Date.now();
  const enrichedLoans = ledger.loans.map((loan) =>
    enrichLoan(loan, prices[loan.asset].priceUsd, nowMs),
  );

  const totalVerifiedTonnes = round2(
    quotas.filter((q) => q.status === "verified").reduce((s, q) => s + q.verifiedTonnes, 0),
  );
  const totalIssuedTonnes = round2(ledger.issuances.reduce((s, i) => s + i.tonnes, 0));
  const totalRetiredTonnes = round2(ledger.retirements.reduce((s, r) => s + r.tonnes, 0));
  const totalTradeVolumeUsd = round2(ledger.trades.reduce((s, t) => s + t.totalUsd, 0));
  const activeLoans = enrichedLoans.filter((l) => l.status === "active");
  const activeDebtUsd = round2(activeLoans.reduce((s, l) => s + l.debtValueUsd, 0));
  const activeCollateralUsd = round2(activeLoans.reduce((s, l) => s + l.collateralValueUsd, 0));

  return {
    config,
    prices,
    vaults,
    quotas,
    issuances: [...ledger.issuances].reverse(),
    trades: [...ledger.trades].reverse(),
    retirements: [...ledger.retirements].reverse(),
    loans: [...enrichedLoans].reverse(),
    stats: {
      totalVerifiedTonnes,
      totalIssuedTonnes,
      totalRetiredTonnes,
      totalTradeVolumeUsd,
      activeLoansCount: activeLoans.length,
      activeDebtUsd,
      activeCollateralUsd,
    },
  };
}
