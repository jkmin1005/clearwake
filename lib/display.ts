import chainFile from "../data/chain.json";
import { getPool, reports, type Report } from "./data";
import { tonnes } from "./format";
import { aggregate, PUBLISHERS, type OracleStatus } from "./oracle";

/** December 2026 Estraden row is an on-chain payout test, not a public report. */
export const HIDDEN_REPORT_IDS = new Set(["est-202612"]);

type ChainShape = {
  pools: Record<string, { reports?: Record<string, { baseline: number[] }> }>;
};

const chain = chainFile as ChainShape;

export function publicReports(): Report[] {
  return reports.filter((report) => !HIDDEN_REPORT_IDS.has(report.id));
}

export function periodKey(period: string): string {
  if (period === "2026-12") return "202612";
  return period;
}

export function chainObservations(poolId: string, period: string) {
  const baseline = chain.pools[poolId]?.reports?.[periodKey(period)]?.baseline;
  if (!baseline) return null;
  return baseline.flatMap((value, index) => {
    const publisher = PUBLISHERS[index];
    if (!publisher || !(value > 0)) return [];
    return [{ publisher, value }];
  });
}

export function onChain(poolId: string): boolean {
  return Boolean(chain.pools[poolId]);
}

export function shownRaise(poolId: string): number | null {
  const fromPool = getPool(poolId)?.raisedUsd;
  if (fromPool != null) return fromPool;
  const extra = chain.pools[poolId] as { raiseUsd?: number } | undefined;
  return typeof extra?.raiseUsd === "number" ? extra.raiseUsd : null;
}

export type ShownStatus = OracleStatus | "reference" | "preparing";

export interface ShownReport {
  report: Report;
  /** Median of the public estimate. Same number on the pool card and the oracle row. */
  median: number;
  tonnesLabel: string;
  status: ShownStatus;
  statusLabel: string;
  /** Underlying oracle status used for colours when it is a real gate status. */
  pill: OracleStatus;
}

function synthMedian(report: Report): number {
  return aggregate(report.observations).median;
}

export function shownReport(report: Report): ShownReport {
  const pool = getPool(report.poolId);
  const median = synthMedian(report);
  const chainObs = chainObservations(report.poolId, report.period);
  const chainStatus = chainObs && chainObs.length > 0 ? aggregate(chainObs).status : null;

  if (pool?.id === "zhou-shan") {
    return {
      report,
      median,
      tonnesLabel: pool.reductionLabel,
      status: "reference",
      statusLabel: "EU 비적용 · 참고용",
      pill: "pending",
    };
  }

  if (report.id === "est-202612") {
    return {
      report,
      median,
      tonnesLabel: `${tonnes(median, 0)} t`,
      status: chainStatus ?? "verified",
      statusLabel: "데모용 배분 시험",
      pill: chainStatus === "hold" ? "hold" : "pending",
    };
  }

  if (pool?.id === "busan-amp" && !onChain(pool.id)) {
    return {
      report,
      median,
      tonnesLabel: `${tonnes(median)} t`,
      status: "preparing",
      statusLabel: "투자 준비 중",
      pill: "pending",
    };
  }

  const status = chainStatus ?? aggregate(report.observations).status;
  const statusLabel =
    status === "verified" ? "검증 완료" : status === "hold" ? "보류" : "아직 모이는 중";
  return {
    report,
    median,
    tonnesLabel: `${tonnes(median)} t`,
    status,
    statusLabel,
    pill: status,
  };
}

/** The report a pool card, the home slide, and the pool header all use. */
export function primaryReport(poolId: string): Report | undefined {
  const list = publicReports().filter((report) => report.poolId === poolId);
  if (poolId === "busan-amp") {
    return list.find((report) => report.period === "2026") ?? list[0];
  }
  return list.find((report) => report.period === "2025") ?? list.find((report) => report.period === "2026") ?? list[0];
}

export function poolHeadline(poolId: string): ShownReport | null {
  const pool = getPool(poolId);
  if (!pool) return null;
  if (pool.id === "scrubber") {
    return {
      report: {
        id: "scrubber",
        poolId,
        period: "",
        periodLabel: "비교",
        observations: [],
        note: "",
      },
      median: 0,
      tonnesLabel: pool.reductionLabel,
      status: "reference",
      statusLabel: "비교",
      pill: "pending",
    };
  }
  const report = primaryReport(poolId);
  if (!report) return null;
  return shownReport(report);
}

/** Sum of the same 2025 figures the pool cards show, excluding reference ships. */
export function public2025Total(): number {
  let sum = 0;
  for (const report of publicReports()) {
    if (report.period !== "2025") continue;
    if (report.poolId === "zhou-shan" || report.poolId === "scrubber" || report.poolId === "busan-amp") continue;
    const shown = shownReport(report);
    if (shown.status === "reference") continue;
    sum += shown.median;
  }
  return sum;
}
