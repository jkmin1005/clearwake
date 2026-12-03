"use client";

import { useEffect, useRef, useState } from "react";
import type { Observation, PublisherId } from "@/lib/oracle";
import type { AggregateResult } from "@/lib/oracle";
import { PUBLISHER_LABEL } from "@/lib/labels";
import { buildSeries, hashSeed, monthTicks } from "@/lib/series";
import { tonnes } from "@/lib/format";
import { cn } from "cn";

const ORDER: PublisherId[] = ["onboard", "ais", "verifier", "shipdata"];

interface DrawnRow {
  publisher: PublisherId;
  outlier: boolean;
  points: number[];
}

interface Drawn {
  rows: DrawnRow[];
  median: number;
  low: number;
  high: number;
  status: AggregateResult["status"];
}

function drawSignature(rows: DrawnRow[], result: AggregateResult) {
  const ends = rows.map((row) => row.points.at(-1)?.toFixed(2)).join(",");
  return `${result.status}|${result.median.toFixed(2)}|${result.ci95.low.toFixed(2)}|${ends}`;
}

export function OracleChart({
  period,
  baseline,
  shown,
  result,
  seed,
  labels,
}: {
  period: string;
  baseline: Observation[];
  labels?: Partial<Record<PublisherId, string>>;
  shown: Observation[];
  result: AggregateResult;
  seed: string;
}) {
  const count = 16;
  const ticks = monthTicks(period, count);
  const series = ORDER.map((publisher) => {
    const base = baseline.find((row) => row.publisher === publisher)?.value;
    const finalValue = shown.find((row) => row.publisher === publisher)?.value;
    if (base === undefined || finalValue === undefined) return null;
    return {
      publisher,
      outlier: result.outliers.includes(publisher),
      points: period === "2025" || period === "2026-12"
        ? Array.from({ length: count }, (_, index) => (index === count - 1 ? finalValue : base))
        : buildSeries(hashSeed(`${seed}:${publisher}`), base, finalValue, count),
    };
  }).filter((row): row is DrawnRow => row !== null);

  const target: Drawn = {
    rows: series,
    median: result.median,
    low: result.ci95.low,
    high: result.ci95.high,
    status: result.status,
  };
  const [drawn, setDrawn] = useState(target);
  const drawnRef = useRef(target);
  const signature = drawSignature(series, result);

  useEffect(() => {
    const from = drawnRef.current;
    const to = target;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduce ? 0 : 860;
    const started = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = ms === 0 ? 1 : Math.min(1, (now - started) / ms);
      const eased = 1 - (1 - t) ** 3;
      const next: Drawn = {
        status: t > 0.4 ? to.status : from.status,
        median: from.median + (to.median - from.median) * eased,
        low: from.low + (to.low - from.low) * eased,
        high: from.high + (to.high - from.high) * eased,
        rows: to.rows.map((row, index) => {
          const previous = from.rows[index]?.points ?? row.points;
          return {
            publisher: row.publisher,
            outlier: t > 0.4 ? row.outlier : (from.rows[index]?.outlier ?? false),
            points: row.points.map((value, point) => {
              const origin = previous[point] ?? value;
              return origin + (value - origin) * eased;
            }),
          };
        }),
      };
      drawnRef.current = next;
      setDrawn(next);
      if (t < 1) frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
    // signature가 바뀔 때만 이전 프레임에서 새 값으로 잇는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const width = 720;
  const height = 280;
  const pad = { l: 8, r: 68, t: 16, b: 28 };
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const values = drawn.rows.flatMap((row) => row.points);
  const low = Math.min(...values, drawn.low);
  const high = Math.max(...values, drawn.high);
  const span = Math.max(high - low, 1);
  const yMin = low - span * 0.12;
  const yMax = high + span * 0.16;
  const x = (index: number) => pad.l + (index / (count - 1)) * plotW;
  const y = (value: number) => pad.t + ((yMax - value) / (yMax - yMin)) * plotH;

  const grid = [0, 1, 2, 3].map((step) => ({
    key: step,
    value: yMin + ((yMax - yMin) * step) / 3,
  }));

  function stepPath(points: number[]) {
    return points
      .map((point, index) =>
        index === 0
          ? `M ${x(0).toFixed(1)} ${y(point).toFixed(1)}`
          : `H ${x(index).toFixed(1)} V ${y(point).toFixed(1)}`,
      )
      .join(" ");
  }

  const bandTop = y(drawn.high);
  const bandHeight = Math.max(y(drawn.low) - bandTop, 1);

  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="네 곳의 값, 중간값, 예상 범위"
      >
        {grid.map((tick) => (
          <g key={tick.key}>
            <line
              x1={pad.l}
              x2={pad.l + plotW}
              y1={y(tick.value)}
              y2={y(tick.value)}
              className="stroke-border"
              strokeWidth="1"
            />
            <text
              x={width - 4}
              y={y(tick.value) + 4}
              textAnchor="end"
              className="fill-muted-foreground"
              fontSize="11"
            >
              {tonnes(tick.value, 0)}
            </text>
          </g>
        ))}
        {drawn.status !== "pending" ? (
          <rect
            x={pad.l}
            y={bandTop}
            width={plotW}
            height={bandHeight}
            className="fill-wake"
            opacity="0.14"
          />
        ) : null}
        {drawn.status !== "pending" ? (
          <line
            x1={pad.l}
            x2={pad.l + plotW}
            y1={y(drawn.median)}
            y2={y(drawn.median)}
            className="stroke-wake"
            strokeWidth="1.6"
          />
        ) : null}
        {drawn.rows.map((row) => (
          <path
            key={row.publisher}
            d={stepPath(row.points)}
            fill="none"
            stroke={row.outlier ? "var(--hold)" : "var(--foreground)"}
            strokeWidth={row.outlier ? 2 : 1.35}
            strokeDasharray={
              row.publisher === "ais" ? "4 3" : row.publisher === "shipdata" ? "1.5 3" : undefined
            }
            opacity={row.publisher === "verifier" && !row.outlier ? 0.55 : 0.9}
          />
        ))}
        {ticks.map((label, index) =>
          index % 5 === 0 ? (
            <text
              key={label}
              x={x(index)}
              y={height - 6}
              className="fill-muted-foreground"
              fontSize="11"
            >
              {label}
            </text>
          ) : null,
        )}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
        {drawn.rows.map((row) => (
          <span key={row.publisher} className="inline-flex items-center gap-1.5">
            <span
              className={cn("inline-block h-0.5 w-4", row.outlier ? "bg-hold" : "bg-foreground")}
            />
            {labels?.[row.publisher] ?? PUBLISHER_LABEL[row.publisher]}
            {row.outlier ? " · 이상값" : ""}
          </span>
        ))}
        {drawn.status !== "pending" ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-4 rounded-sm bg-wake/30" />
            중간값 {tonnes(drawn.median)} · 예상 범위
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
