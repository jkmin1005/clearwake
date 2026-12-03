"use client";

import { useEffect, useRef, useState } from "react";
import type { Observation, PublisherId, AggregateResult } from "@/lib/oracle";
import type { MrvMonthlyPoint } from "@/lib/mrv/types";
import { PUBLISHER_LABEL } from "@/lib/labels";
import { buildSeries, hashSeed, monthTicks } from "@/lib/series";
import { tonnes } from "@/lib/format";
import { cn } from "cn";

const ORDER: PublisherId[] = ["onboard", "ais", "verifier", "shipdata"];

const SERIES_COLOR: Record<PublisherId, string> = {
  onboard: "var(--chart-1)",
  ais: "var(--chart-2)",
  verifier: "var(--chart-4)",
  shipdata: "var(--chart-3)",
};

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
  monthlySeries,
}: {
  period: string;
  baseline: Observation[];
  labels?: Partial<Record<PublisherId, string>>;
  shown: Observation[];
  result: AggregateResult;
  seed: string;
  monthlySeries?: MrvMonthlyPoint[];
}) {
  const hasRealSeries = Boolean(monthlySeries && monthlySeries.length >= 2);
  const count = hasRealSeries ? monthlySeries!.length : 16;
  const ticks = hasRealSeries
    ? monthlySeries!.map((point) => point.label)
    : monthTicks(period, count);

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = ORDER.map((publisher) => {
    const base = baseline.find((row) => row.publisher === publisher)?.value;
    const finalValue = shown.find((row) => row.publisher === publisher)?.value;
    if (base === undefined || finalValue === undefined) return null;

    let points: number[];
    if (hasRealSeries) {
      points = monthlySeries!.map((point) => point.cumulative[publisher]);
      const lastIdx = points.length - 1;
      if (Math.abs(finalValue - points[lastIdx]) > 0.05) {
        const prev = points[Math.max(0, lastIdx - 1)] ?? base;
        if (lastIdx >= 2) {
          points[lastIdx - 1] = prev + (finalValue - prev) * 0.35;
        }
        points[lastIdx] = finalValue;
      }
    } else if (period === "2025" || period === "2026-12") {
      points = Array.from({ length: count }, (_, index) => (index === count - 1 ? finalValue : base));
    } else {
      points = buildSeries(hashSeed(`${seed}:${publisher}`), base, finalValue, count);
    }

    return {
      publisher,
      outlier: result.outliers.includes(publisher),
      points,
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
    const ms = reduce ? 0 : 720;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const width = 760;
  const height = 290;
  const pad = { l: 10, r: 68, t: 16, b: 28 };
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const values = drawn.rows.flatMap((row) => row.points);
  const low = Math.min(...values, drawn.low);
  const high = Math.max(...values, drawn.high);
  const span = Math.max(high - low, 1);
  const yMin = Math.max(0, low - span * 0.10);
  const yMax = high + span * 0.14;
  const x = (index: number) => pad.l + (index / Math.max(1, count - 1)) * plotW;
  const y = (value: number) => pad.t + ((yMax - value) / Math.max(1e-6, yMax - yMin)) * plotH;

  const grid = [0, 1, 2, 3].map((step) => ({
    key: step,
    value: yMin + ((yMax - yMin) * step) / 3,
  }));

  function linePath(points: number[]) {
    if (hasRealSeries) {
      return points
        .map((point, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(point).toFixed(1)}`)
        .join(" ");
    }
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

  const activeIdx = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < count ? hoverIdx : null;
  const activeMonth = activeIdx !== null && hasRealSeries ? monthlySeries![activeIdx] : null;

  function handlePointerMove(event: React.MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const relX = ((event.clientX - rect.left) / rect.width) * width;
    const norm = Math.max(0, Math.min(1, (relX - pad.l) / plotW));
    setHoverIdx(Math.round(norm * (count - 1)));
  }

  return (
    <figure>
      {/* Interactive Crosshair Readout Strip */}
      <div className="mb-2 flex min-h-7 flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/45 px-3 py-1.5 text-[11.5px]">
        {activeIdx !== null ? (
          <>
            <span className="font-mono font-semibold text-foreground">
              {activeMonth ? activeMonth.month : ticks[activeIdx]}
              {activeMonth
                ? activeMonth.berthHrs !== undefined
                  ? ` · 정박 ${activeMonth.berthHrs}h · 부산 ${activeMonth.meanTempC ?? activeMonth.meanWindMs}°C`
                  : ` · 운항 ${activeMonth.seaDays}일 · 해상 풍속 ${activeMonth.meanWindMs} m/s`
                : ""}
            </span>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              {drawn.rows.map((row) => (
                <span key={row.publisher} className="inline-flex items-center gap-1">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: row.outlier ? "var(--hold)" : SERIES_COLOR[row.publisher] }}
                  />
                  <span className={row.outlier ? "font-semibold text-hold" : "text-foreground/90"}>
                    {tonnes(row.points[activeIdx] ?? 0)} t
                  </span>
                </span>
              ))}
            </div>
          </>
        ) : (
          <span className="text-muted-foreground">
            차트 위에 마우스를 올리면 월별 4개 출처 누적 감축량과 운항·기상 지표를 확인할 수 있습니다.
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full cursor-crosshair select-none"
        role="img"
        aria-label="4개 독립 출처의 월별 누적 감축량 추이와 95% 신뢰구간"
        onMouseMove={handlePointerMove}
        onMouseLeave={() => setHoverIdx(null)}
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
              className="fill-muted-foreground font-mono"
              fontSize="10.5"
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
            opacity="0.12"
          />
        ) : null}
        {drawn.status !== "pending" ? (
          <line
            x1={pad.l}
            x2={pad.l + plotW}
            y1={y(drawn.median)}
            y2={y(drawn.median)}
            className="stroke-wake"
            strokeWidth="1.4"
            strokeDasharray="5 4"
          />
        ) : null}
        {drawn.rows.map((row) => (
          <path
            key={row.publisher}
            d={linePath(row.points)}
            fill="none"
            stroke={row.outlier ? "var(--hold)" : SERIES_COLOR[row.publisher]}
            strokeWidth={row.outlier ? 2.4 : 1.8}
            strokeDasharray={row.publisher === "ais" ? "5 3" : row.publisher === "shipdata" ? "2 3" : undefined}
            opacity={row.outlier ? 1 : 0.92}
          />
        ))}

        {activeIdx !== null ? (
          <g>
            <line
              x1={x(activeIdx)}
              x2={x(activeIdx)}
              y1={pad.t}
              y2={pad.t + plotH}
              className="stroke-foreground/40"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            {drawn.rows.map((row) => {
              const val = row.points[activeIdx];
              if (val === undefined) return null;
              return (
                <circle
                  key={row.publisher}
                  cx={x(activeIdx)}
                  cy={y(val)}
                  r="4"
                  fill={row.outlier ? "var(--hold)" : SERIES_COLOR[row.publisher]}
                  stroke="var(--card)"
                  strokeWidth="1.8"
                />
              );
            })}
          </g>
        ) : null}

        {ticks.map((label, index) => {
          const show = hasRealSeries
            ? index === 0 || index === count - 1 || index % 2 === 0
            : index % 5 === 0;
          if (!show) return null;
          return (
            <text
              key={`${label}-${index}`}
              x={x(index)}
              y={height - 6}
              textAnchor={index === count - 1 ? "end" : index === 0 ? "start" : "middle"}
              className="fill-muted-foreground font-mono"
              fontSize="10.5"
            >
              {label}
            </text>
          );
        })}
      </svg>

      <figcaption className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-muted-foreground">
        {drawn.rows.map((row) => (
          <span key={row.publisher} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-1 w-4 rounded-full"
              style={{ backgroundColor: row.outlier ? "var(--hold)" : SERIES_COLOR[row.publisher] }}
            />
            <span className={cn(row.outlier && "font-medium text-hold")}>
              {labels?.[row.publisher] ?? PUBLISHER_LABEL[row.publisher]}
              {row.outlier ? " · 이상값" : ""}
            </span>
          </span>
        ))}
        {drawn.status !== "pending" ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-4 rounded-sm bg-wake/25" />
            중간값 {tonnes(drawn.median)} t · 95% 신뢰구간
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
