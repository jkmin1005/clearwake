export function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A short walk around `baseline`, ending on `finalValue`.
 * When the final value is an injected outlier, the last steps rise into it
 * so the chart shows a break instead of a line that was high all month.
 */
export function buildSeries(
  seed: number,
  baseline: number,
  finalValue: number,
  count = 16,
): number[] {
  const random = mulberry32(seed);
  const points: number[] = [];
  let value = baseline * (0.99 + random() * 0.012);
  for (let index = 0; index < count - 1; index += 1) {
    value += (random() - 0.48) * baseline * 0.008;
    const low = baseline * 0.965;
    const high = baseline * 1.035;
    value = Math.min(high, Math.max(low, value));
    points.push(value);
  }
  points.push(finalValue);
  const previous = points[count - 2] ?? baseline;
  if (Math.abs(finalValue - previous) / Math.max(Math.abs(baseline), 1) > 0.08) {
    const start = points[count - 4] ?? previous;
    points[count - 3] = start + (finalValue - start) * 0.12;
    points[count - 2] = start + (finalValue - start) * 0.7;
    points[count - 1] = finalValue;
  }
  return points;
}

export function monthTicks(period: string, count = 16): string[] {
  if (period === "2025" || period === "2026-12") return Array.from({ length: count }, () => period === "2025" ? "2025" : "12월");
  const month = Number(period.slice(5));
  const days = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 28, 30];
  return days.slice(0, count).map((day) => `${month}/${day}`);
}
