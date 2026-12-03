import type { PublisherId } from "../oracle";

export interface MrvPublisherProvenance {
  publisher: PublisherId;
  methodTitle: string;
  sourceLabel: string;
  formula: string;
  inputsSummary: string;
  value: number;
}

export interface MrvMonthlyPoint {
  month: string; // YYYY-MM
  label: string; // e.g. "25.01" or "26.11"
  seaDays: number;
  distanceNm: number;
  meanWindMs: number;
  cumulative: Record<PublisherId, number>;
  monthly: Record<PublisherId, number>;
}

export interface MrvPeriodSynthesis {
  reportId: string;
  poolId: string;
  period: string; // "2025" | "2026"
  periodLabel: string;
  phaseIn: number; // 0.70 for 2025 EU ETS, 1.00 for 2026 EU ETS or non-EU total
  targetUnitLabel: string;
  note: string;
  telemetry: {
    visitCount: number;
    seaDaysObserved: number;
    seaDaysNormalized: number;
    aisCoverageMonths: number;
    totalNmObserved: number;
    etsWeightedNmObserved: number;
    aisEtsShare: number;
    thetisEtsShare: number | null;
    avgSpeedKn: number;
    meanWindMs: number;
    observedCf: number;
    intraEeaLegs: number;
    extraEeaLegs: number;
    nonEeaLegs: number;
    primaryBasins: string[];
  };
  publishers: MrvPublisherProvenance[];
  monthlySeries: MrvMonthlyPoint[];
}

export interface MrvDataset {
  version: string;
  generatedAt: string;
  sources: {
    thetis: string;
    gfw: string;
    era5: string;
    imo: string;
  };
  reports: MrvPeriodSynthesis[];
}
