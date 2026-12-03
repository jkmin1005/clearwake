import { describe, expect, it } from "vitest";
import {
  MAD_CONSISTENCY,
  MAX_CI_HALF_WIDTH_RATIO,
  MIN_PUBLISHERS,
  OUTLIER_K,
  OracleInputError,
  aggregate,
  interval95,
  mad,
  median,
  tCritical95,
  withInjectedOutlier,
  type Observation,
  type PublisherId,
} from "./oracle";

const publishers: PublisherId[] = ["onboard", "ais", "verifier", "shipdata"];

function obs(values: readonly number[], ids: readonly PublisherId[] = publishers): Observation[] {
  return values.map((value, index) => ({ publisher: ids[index], value }));
}

describe("median", () => {
  it("returns the middle of an odd list", () => {
    expect(median([9, 1, 4])).toBe(4);
  });

  it("averages the two middle values of an even list", () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("returns the only value", () => {
    expect(median([7])).toBe(7);
  });

  it("does not mutate the input", () => {
    const values = [3, 1, 2];
    median(values);
    expect(values).toEqual([3, 1, 2]);
  });

  it("rejects an empty list and non-finite numbers", () => {
    expect(() => median([])).toThrow(OracleInputError);
    expect(() => median([1, Number.NaN])).toThrow(OracleInputError);
    expect(() => median([Number.POSITIVE_INFINITY])).toThrow(OracleInputError);
  });
});

describe("mad", () => {
  it("is zero when every value is identical", () => {
    expect(mad([5, 5, 5, 5])).toBe(0);
  });

  it("uses the median of absolute deviations", () => {
    expect(mad([1, 2, 3, 4, 100])).toBe(1);
  });

  it("accepts a precomputed center", () => {
    expect(mad([10, 13, 16], 13)).toBe(3);
  });
});

describe("tCritical95", () => {
  it("matches the Student-t table used by the program", () => {
    expect(tCritical95(3)).toBeCloseTo(3.182);
    expect(tCritical95(1)).toBeCloseTo(12.706);
  });

  it("rejects df below 1", () => {
    expect(() => tCritical95(0)).toThrow(OracleInputError);
  });
});

describe("aggregate", () => {
  const tight = obs([239.1, 244.4, 237.1, 242.9]);

  it("verifies four close publishers", () => {
    const result = aggregate(tight);
    expect(result.status).toBe("verified");
    expect(result.holdReasons).toEqual([]);
    expect(result.outliers).toEqual([]);
    expect(result.publisherCount).toBe(4);
    expect(result.usedPublisherCount).toBe(4);
    expect(result.ci95.low).toBeLessThan(result.median);
    expect(result.ci95.high).toBeGreaterThan(result.median);
    expect(result.median).toBeGreaterThan(237);
    expect(result.median).toBeLessThan(245);
    const half = (result.ci95.high - result.ci95.low) / 2;
    expect(half / result.median).toBeLessThanOrEqual(MAX_CI_HALF_WIDTH_RATIO);
  });

  it("is independent of submission order", () => {
    const reversed = aggregate([...tight].reverse());
    const forward = aggregate(tight);
    expect(reversed.median).toBeCloseTo(forward.median);
    expect(reversed.status).toBe(forward.status);
    expect(reversed.ci95.low).toBeCloseTo(forward.ci95.low);
    expect(reversed.ci95.high).toBeCloseTo(forward.ci95.high);
  });

  it("puts the published median at the center of a symmetric interval", () => {
    const result = aggregate(tight);
    const mid = (result.ci95.low + result.ci95.high) / 2;
    expect(mid).toBeCloseTo(result.median);
  });

  it("verifies three publishers when they agree", () => {
    const result = aggregate(obs([100, 101, 99], publishers.slice(0, 3)));
    expect(result.status).toBe("verified");
    expect(result.publisherCount).toBe(MIN_PUBLISHERS);
  });

  it("stays pending below the quorum, even if the two values disagree", () => {
    const result = aggregate(obs([100, 400], publishers.slice(0, 2)));
    expect(result.status).toBe("pending");
    expect(result.holdReasons).toEqual(["too_few_publishers"]);
    expect(result.outliers).toEqual([]);
  });

  it("is pending with no submissions", () => {
    const result = aggregate([]);
    expect(result.status).toBe("pending");
    expect(result.holdReasons).toEqual(["no_submissions"]);
  });

  it("holds when one publisher is a MAD outlier and republishes the inlier median", () => {
    const result = aggregate(obs([500, 220, 224, 218]));
    expect(result.status).toBe("hold");
    expect(result.holdReasons).toContain("outlier");
    expect(result.outliers).toEqual(["onboard"]);
    expect(result.median).toBeCloseTo(220);
    expect(result.inliers.map((row) => row.publisher).sort()).toEqual([
      "ais",
      "shipdata",
      "verifier",
    ]);
    expect(result.ci95.high).toBeLessThan(260);
    expect(result.usedPublisherCount + result.outliers.length).toBe(4);
  });

  it("does not let the outlier stretch the published interval", () => {
    const spiked = aggregate(obs([500, 220, 224, 218]));
    const clean = aggregate(obs([220, 220, 224, 218]));
    expect(spiked.ci95.high - spiked.ci95.low).toBeLessThan(40);
    expect(spiked.median).toBeCloseTo(clean.median, 0);
  });

  it("flags a lone departure when MAD is zero", () => {
    const result = aggregate(obs([10, 10, 10, 99]));
    expect(result.outliers).toEqual(["shipdata"]);
    expect(result.median).toBe(10);
    expect(result.status).toBe("hold");
  });

  it("ignores sub-tonne noise when MAD is zero", () => {
    const result = aggregate(obs([230, 230, 230, 230.4]));
    expect(result.outliers).toEqual([]);
    expect(result.status).toBe("verified");
  });

  it("verifies identical submissions with a degenerate interval", () => {
    const result = aggregate(obs([80, 80, 80, 80]));
    expect(result.status).toBe("verified");
    expect(result.mad).toBe(0);
    expect(result.scaledMad).toBe(0);
    expect(result.ci95).toEqual({ low: 80, high: 80 });
  });

  it("holds a wide cluster that has no single MAD outlier", () => {
    const values = [100, 140, 180, 220];
    const fullMedian = median(values);
    const scaled = MAD_CONSISTENCY * mad(values, fullMedian);
    for (const value of values) {
      expect(Math.abs(value - fullMedian)).toBeLessThanOrEqual(OUTLIER_K * scaled);
    }
    const result = aggregate(obs(values));
    expect(result.outliers).toEqual([]);
    expect(result.holdReasons).toContain("wide_interval");
    expect(result.status).toBe("hold");
  });

  it("holds a non-positive reduction instead of verifying it", () => {
    const result = aggregate(obs([-2, -1, -3, -0.5]));
    expect(result.status).toBe("hold");
    expect(result.holdReasons).toContain("non_positive_reduction");
  });

  it("pauses on opposite spikes through the interval rule when MAD is inflated", () => {
    const result = aggregate(obs([20, 500, 22, -200]));
    expect(result.status).toBe("hold");
    expect(result.holdReasons).toContain("wide_interval");
    expect(result.median).toBeCloseTo(21);
  });

  it("rejects duplicate publishers and non-finite values", () => {
    expect(() =>
      aggregate([
        { publisher: "onboard", value: 1 },
        { publisher: "onboard", value: 2 },
        { publisher: "ais", value: 1 },
      ]),
    ).toThrow(OracleInputError);
    expect(() =>
      aggregate([
        { publisher: "onboard", value: Number.NaN },
        { publisher: "ais", value: 1 },
        { publisher: "verifier", value: 1 },
      ]),
    ).toThrow(OracleInputError);
  });
});

describe("withInjectedOutlier", () => {
  it("turns a verified cluster into a hold on the chosen publisher", () => {
    const baseline = obs([239.1, 244.4, 237.1, 242.9]);
    expect(aggregate(baseline).status).toBe("verified");
    const spiked = withInjectedOutlier(baseline, "onboard");
    const result = aggregate(spiked);
    expect(result.status).toBe("hold");
    expect(result.outliers).toEqual(["onboard"]);
    expect(result.median).toBeGreaterThan(230);
    expect(result.median).toBeLessThan(250);
    const onboard = spiked.find((row) => row.publisher === "onboard");
    expect(onboard?.value).toBeGreaterThan(300);
  });

  it("leaves the other publishers untouched", () => {
    const baseline = obs([10, 11, 12, 10.5]);
    const spiked = withInjectedOutlier(baseline, "verifier");
    expect(spiked.find((row) => row.publisher === "ais")).toEqual(baseline[1]);
    expect(spiked.find((row) => row.publisher === "shipdata")).toEqual(baseline[3]);
  });

  it("rejects a publisher that did not submit", () => {
    expect(() => withInjectedOutlier(obs([1, 2], publishers.slice(0, 2)), "verifier")).toThrow(
      OracleInputError,
    );
  });
});

describe("interval95", () => {
  it("collapses when there is no dispersion", () => {
    expect(interval95(12, 0, 4)).toEqual({ low: 12, high: 12 });
  });

  it("widens as dispersion grows", () => {
    const narrow = interval95(100, 1, 4);
    const wide = interval95(100, 5, 4);
    expect(wide.high - wide.low).toBeGreaterThan(narrow.high - narrow.low);
  });
});
