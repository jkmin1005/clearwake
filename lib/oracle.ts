/**
 * Clearwake MRV aggregation.
 *
 * Pure, deterministic mirror of the future Anchor `mrv_oracle` program.
 * No I/O, no clock, no randomness. `programs/README.md` names the same
 * constants. If those constants change, change them here and in the program
 * together.
 *
 * Quorum and status
 * -----------------
 * 1. Fewer than MIN_PUBLISHERS submissions → `pending` (진행 중).
 *    The distributor does not pay this window.
 * 2. Otherwise compute the median and the median absolute deviation (MAD)
 *    of the whole window.
 * 3. A submission is an outlier when its distance from that median exceeds
 *    OUTLIER_K × scaledMad, where scaledMad = MAD_CONSISTENCY × MAD.
 *    MAD_CONSISTENCY (1.4826) makes scaledMad a normal-consistent sigma.
 *    At four publishers, one wild value does not move the MAD, so it is
 *    caught. Two opposite spikes can inflate the MAD and hide from this
 *    test; the interval-width rule below still pauses the payout.
 * 4. When MAD is 0, a point is an outlier only if it leaves a floor of
 *    max(MAD_ZERO_FLOOR_T, 5% of |median|). Tiny rounding does not pause a pool.
 * 5. Publish the median and a 95% Student-t interval from the inliers only.
 *    df = n − 1, standard error = scaledMad / sqrt(n).
 * 6. `hold` (보류, payout pause) when any outlier was removed, fewer than
 *    MIN_PUBLISHERS inliers remain, the inlier median is not positive, or the
 *    interval half-width exceeds MAX_CI_HALF_WIDTH_RATIO of the median.
 * 7. Otherwise `verified` (검증 완료) and the cashflow distributor may release.
 */

export const PUBLISHERS = ["onboard", "ais", "verifier", "shipdata"] as const;

export type PublisherId = (typeof PUBLISHERS)[number];

export const MAD_CONSISTENCY = 1.4826;
export const OUTLIER_K = 3;
export const MIN_PUBLISHERS = 3;
/** Hold when the 95% half-width is wider than this fraction of the median. */
export const MAX_CI_HALF_WIDTH_RATIO = 0.15;
/** Tonnes. Used only when MAD is 0. */
export const MAD_ZERO_FLOOR_T = 1;
export const MAD_ZERO_RELATIVE_FLOOR = 0.05;

export type OracleStatus = "verified" | "hold" | "pending";

export type HoldReason =
  | "no_submissions"
  | "too_few_publishers"
  | "outlier"
  | "too_few_inliers"
  | "wide_interval"
  | "non_positive_reduction";

export interface Observation {
  publisher: PublisherId;
  /** Tonnes of CO2 reduced over the report window. */
  value: number;
}

export interface ConfidenceInterval {
  low: number;
  high: number;
}

export interface AggregateResult {
  median: number;
  mad: number;
  scaledMad: number;
  ci95: ConfidenceInterval;
  outliers: PublisherId[];
  inliers: Observation[];
  status: OracleStatus;
  holdReasons: HoldReason[];
  publisherCount: number;
  usedPublisherCount: number;
}

export class OracleInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OracleInputError";
  }
}

const T_CRIT_95: readonly number[] = [
  0,
  12.706, // df 1
  4.303,
  3.182,
  2.776,
  2.571,
  2.447,
  2.365,
  2.306,
  2.262,
  2.228, // df 10
  2.201,
  2.179,
  2.16,
  2.145,
  2.131,
  2.12,
  2.11,
  2.101,
  2.093,
  2.086, // df 20
];

export function tCritical95(df: number): number {
  if (!Number.isInteger(df) || df < 1) {
    throw new OracleInputError("df must be a positive integer");
  }
  if (df < T_CRIT_95.length) return T_CRIT_95[df];
  if (df >= 60) return 2.0;
  return 2.086 - (df - 20) * (0.00215);
}

export function median(values: readonly number[]): number {
  if (values.length === 0) {
    throw new OracleInputError("median of empty list");
  }
  for (const value of values) {
    if (!Number.isFinite(value)) {
      throw new OracleInputError("median requires finite numbers");
    }
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

export function mad(values: readonly number[], center?: number): number {
  if (values.length === 0) {
    throw new OracleInputError("mad of empty list");
  }
  const origin = center ?? median(values);
  return median(values.map((value) => Math.abs(value - origin)));
}

export function interval95(
  center: number,
  scaledMad: number,
  n: number,
): ConfidenceInterval {
  if (!Number.isFinite(center) || !Number.isFinite(scaledMad) || n < 1) {
    throw new OracleInputError("invalid interval inputs");
  }
  if (n < 2 || scaledMad === 0) {
    return { low: center, high: center };
  }
  const half = tCritical95(n - 1) * (scaledMad / Math.sqrt(n));
  return { low: center - half, high: center + half };
}

function assertObservations(observations: readonly Observation[]): void {
  const seen = new Set<PublisherId>();
  for (const observation of observations) {
    if (!PUBLISHERS.includes(observation.publisher)) {
      throw new OracleInputError(`unknown publisher ${observation.publisher}`);
    }
    if (seen.has(observation.publisher)) {
      throw new OracleInputError(`duplicate publisher ${observation.publisher}`);
    }
    seen.add(observation.publisher);
    if (!Number.isFinite(observation.value)) {
      throw new OracleInputError(
        `non-finite value from ${observation.publisher}`,
      );
    }
  }
}

function isOutlier(value: number, med: number, scaledMad: number): boolean {
  const deviation = Math.abs(value - med);
  if (deviation === 0) return false;
  if (scaledMad === 0) {
    const floor = Math.max(
      MAD_ZERO_FLOOR_T,
      Math.abs(med) * MAD_ZERO_RELATIVE_FLOOR,
    );
    return deviation > floor;
  }
  return deviation > OUTLIER_K * scaledMad;
}

function emptyResult(reason: HoldReason): AggregateResult {
  return {
    median: 0,
    mad: 0,
    scaledMad: 0,
    ci95: { low: 0, high: 0 },
    outliers: [],
    inliers: [],
    status: "pending",
    holdReasons: [reason],
    publisherCount: 0,
    usedPublisherCount: 0,
  };
}

export function aggregate(observations: readonly Observation[]): AggregateResult {
  assertObservations(observations);

  if (observations.length === 0) {
    return emptyResult("no_submissions");
  }

  if (observations.length < MIN_PUBLISHERS) {
    const values = observations.map((observation) => observation.value);
    const med = median(values);
    return {
      median: med,
      mad: mad(values, med),
      scaledMad: 0,
      ci95: { low: med, high: med },
      outliers: [],
      inliers: [...observations],
      status: "pending",
      holdReasons: ["too_few_publishers"],
      publisherCount: observations.length,
      usedPublisherCount: observations.length,
    };
  }

  const values = observations.map((observation) => observation.value);
  const fullMedian = median(values);
  const fullScaled = MAD_CONSISTENCY * mad(values, fullMedian);
  const outliers = observations
    .filter((observation) => isOutlier(observation.value, fullMedian, fullScaled))
    .map((observation) => observation.publisher);
  const inliers = observations.filter(
    (observation) => !outliers.includes(observation.publisher),
  );

  const inlierValues = inliers.map((observation) => observation.value);
  const publishedMedian = inlierValues.length > 0 ? median(inlierValues) : fullMedian;
  const publishedMad = inlierValues.length > 0 ? mad(inlierValues, publishedMedian) : 0;
  const publishedScaled = MAD_CONSISTENCY * publishedMad;
  const ci95 =
    inlierValues.length > 0
      ? interval95(publishedMedian, publishedScaled, inlierValues.length)
      : { low: publishedMedian, high: publishedMedian };

  const reasons: HoldReason[] = [];
  if (outliers.length > 0) reasons.push("outlier");
  if (inliers.length < MIN_PUBLISHERS) reasons.push("too_few_inliers");
  if (!(publishedMedian > 0)) reasons.push("non_positive_reduction");

  const half = (ci95.high - ci95.low) / 2;
  const ratio =
    publishedMedian > 0
      ? half / publishedMedian
      : half > 0
        ? Number.POSITIVE_INFINITY
        : 0;
  if (ratio > MAX_CI_HALF_WIDTH_RATIO) reasons.push("wide_interval");

  return {
    median: publishedMedian,
    mad: publishedMad,
    scaledMad: publishedScaled,
    ci95,
    outliers,
    inliers,
    status: reasons.length > 0 ? "hold" : "verified",
    holdReasons: reasons,
    publisherCount: observations.length,
    usedPublisherCount: inliers.length,
  };
}

/**
 * Move one publisher far enough from the others that `aggregate` must hold.
 * The jump is measured from the other publishers, so it does not depend on
 * the value being replaced.
 */
export function withInjectedOutlier(
  observations: readonly Observation[],
  publisher: PublisherId,
): Observation[] {
  assertObservations(observations);
  if (!observations.some((observation) => observation.publisher === publisher)) {
    throw new OracleInputError(`publisher ${publisher} has no submission`);
  }
  const rest = observations
    .filter((observation) => observation.publisher !== publisher)
    .map((observation) => observation.value);
  if (rest.length === 0) {
    throw new OracleInputError("cannot inject an outlier without a reference");
  }
  const center = median(rest);
  const jump = Math.max(Math.abs(center) * 0.45, 40);
  const spiked = center + jump;
  return observations.map((observation) =>
    observation.publisher === publisher
      ? { ...observation, value: spiked }
      : observation,
  );
}
