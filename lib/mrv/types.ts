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
  /** Optional Busan ambient temperature (C) for shore-power AMP vessels. */
  meanTempC?: number;
  /** Optional berthing hours in port (for shore-power AMP vessels). */
  berthHrs?: number;
  cumulative: Record<PublisherId, number>;
  monthly: Record<PublisherId, number>;
}

export interface MrvPortNode {
  lat: number;
  lon: number;
  port: string;
  flag: string;
  calls: number;
}

export interface MrvRouteArc {
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  etsWeight: number;
}

export interface MrvPeriodSynthesis {
  reportId: string;
  poolId: string;
  period: string; // "2025" | "2026"
  periodLabel: string;
  mode: "wind" | "shore";
  phaseIn: number;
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
    meanTempC?: number;
    korBerthHrs?: number;
    korCalls?: number;
    observedCf: number;
    intraEeaLegs: number;
    extraEeaLegs: number;
    nonEeaLegs: number;
    primaryBasins: string[];
  };
  ports: MrvPortNode[];
  arcs: MrvRouteArc[];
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
    gir?: string;
  };
  reports: MrvPeriodSynthesis[];
}
