import rawDataset from "../../data/mrv/synthesized.json";
import type { MrvDataset, MrvPeriodSynthesis } from "./types";

const dataset = rawDataset as unknown as MrvDataset;

export function getMrvDataset(): MrvDataset {
  return dataset;
}

export function getMrvSynthesis(reportId: string): MrvPeriodSynthesis | undefined {
  return dataset.reports.find((r) => r.reportId === reportId);
}

export function getMrvForPool(poolId: string): MrvPeriodSynthesis[] {
  return dataset.reports.filter((r) => r.poolId === poolId);
}
