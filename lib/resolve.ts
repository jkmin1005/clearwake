import { reports, type Report } from "./data";
import {
  aggregate,
  withInjectedOutlier,
  type AggregateResult,
  type Observation,
} from "./oracle";

export function resolveReport(
  report: Report,
  injected: boolean,
): { observations: Observation[]; result: AggregateResult } {
  const canSpike = report.observations.some((row) => row.publisher === "onboard");
  const observations =
    injected && canSpike
      ? withInjectedOutlier(report.observations, "onboard")
      : report.observations;
  return { observations, result: aggregate(observations) };
}

export function heldReport(poolId: string, injected: readonly string[]): Report | undefined {
  return reports.find((report) => {
    if (report.poolId !== poolId || !injected.includes(report.id)) return false;
    return resolveReport(report, true).result.status === "hold";
  });
}
