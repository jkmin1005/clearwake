"use client";

import { useState } from "react";
import type { MrvPeriodSynthesis } from "@/lib/mrv/types";

export function MrvTelemetryCharts({ synthesis }: { synthesis: MrvPeriodSynthesis }) {
  const isShore = synthesis.mode === "shore";
  const months = synthesis.monthlySeries;
  const ports = synthesis.ports;
  const arcs = synthesis.arcs;

  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [hoveredPort, setHoveredPort] = useState<number | null>(null);

  // --- Chart 1: Monthly Sea Days (or Berth Hrs) Bars + ERA5 Wind (or Temp) Line ---
  const w = 440;
  const h = 195;
  const pad = { l: 34, r: 38, t: 18, b: 26 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  const barVals = months.map((m) => (isShore ? (m.berthHrs ?? 0) : m.seaDays));
  const lineVals = months.map((m) => (isShore ? (m.meanTempC ?? m.meanWindMs) : m.meanWindMs));
  const maxBar = Math.max(...barVals, 1) * 1.18;
  const minLine = Math.min(...lineVals, 0);
  const maxLine = Math.max(...lineVals, 1) * 1.12;
  const lineSpan = Math.max(maxLine - minLine, 1);

  const stepW = plotW / Math.max(1, months.length);
  const barW = Math.max(9, stepW * 0.56);
  const barX = (i: number) => pad.l + i * stepW + (stepW - barW) / 2;
  const centerX = (i: number) => pad.l + i * stepW + stepW / 2;
  const barY = (v: number) => pad.t + plotH - (v / maxBar) * plotH;
  const lineY = (v: number) => pad.t + ((maxLine - v) / lineSpan) * plotH;

  const linePath = lineVals
    .map((v, i) => `${i === 0 ? "M" : "L"} ${centerX(i).toFixed(1)} ${lineY(v).toFixed(1)}`)
    .join(" ");

  // --- Chart 2: GFW Real Port Coordinates & Voyage Arcs Mini-Map ---
  const mw = 440;
  const mh = 195;
  const mpad = 24;
  const allLats = [...ports.map((p) => p.lat), ...arcs.flatMap((a) => [a.fromLat, a.toLat])];
  const allLons = [...ports.map((p) => p.lon), ...arcs.flatMap((a) => [a.fromLon, a.toLon])];
  const rawMinLat = allLats.length ? Math.min(...allLats) : 35;
  const rawMaxLat = allLats.length ? Math.max(...allLats) : 60;
  const rawMinLon = allLons.length ? Math.min(...allLons) : -10;
  const rawMaxLon = allLons.length ? Math.max(...allLons) : 15;
  const latSpan = Math.max(rawMaxLat - rawMinLat, 8);
  const lonSpan = Math.max(rawMaxLon - rawMinLon, 14);
  const minLat = rawMinLat - latSpan * 0.14;
  const maxLat = rawMaxLat + latSpan * 0.14;
  const minLon = rawMinLon - lonSpan * 0.12;
  const maxLon = rawMaxLon + lonSpan * 0.12;

  const mapX = (lon: number) => mpad + ((lon - minLon) / (maxLon - minLon)) * (mw - mpad * 2);
  const mapY = (lat: number) => mpad + ((maxLat - lat) / (maxLat - minLat)) * (mh - mpad * 2);
  const maxCalls = Math.max(...ports.map((p) => p.calls), 1);

  const activeMo = hoveredMonth !== null ? months[hoveredMonth] : null;
  const activePt = hoveredPort !== null ? ports[hoveredPort] : null;

  return (
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      <figure className="rounded-xl border border-border bg-background/60 p-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[13px] font-semibold">
            {isShore ? "월별 한국항 정박시간 · ERA5 부산 기온" : "월별 해상 운항일 · ERA5 풍속"}
          </p>
          <span className="font-mono text-[11px] text-wake">
            {activeMo
              ? isShore
                ? `${activeMo.month} · ${activeMo.berthHrs ?? 0}h · ${activeMo.meanTempC ?? activeMo.meanWindMs}°C`
                : `${activeMo.month} · ${activeMo.seaDays}일 · ${activeMo.meanWindMs} m/s`
              : isShore
                ? "막대: 정박(h) · 선: 기온(°C)"
                : "막대: 운항(일) · 선: 풍속(m/s)"}
          </span>
        </div>
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="mt-2 h-auto w-full select-none"
          role="img"
          aria-label="월별 운항 및 기상 추이"
          onMouseLeave={() => setHoveredMonth(null)}
        >
          {[0, 0.5, 1].map((frac) => {
            const yPos = pad.t + plotH * (1 - frac);
            return (
              <g key={frac}>
                <line x1={pad.l} x2={w - pad.r} y1={yPos} y2={yPos} className="stroke-border" strokeWidth="1" />
                <text x={pad.l - 4} y={yPos + 3} textAnchor="end" fontSize="9.5" className="fill-muted-foreground font-mono">
                  {Math.round(maxBar * frac)}
                </text>
                <text x={w - pad.r + 4} y={yPos + 3} textAnchor="start" fontSize="9.5" className="fill-muted-foreground font-mono">
                  {(minLine + lineSpan * frac).toFixed(1)}
                </text>
              </g>
            );
          })}
          {barVals.map((v, i) => {
            const isActive = hoveredMonth === i;
            return (
              <g key={months[i].month} onMouseEnter={() => setHoveredMonth(i)} className="cursor-pointer">
                <rect x={pad.l + i * stepW} y={pad.t} width={stepW} height={plotH} fill="transparent" />
                <rect
                  x={barX(i)}
                  y={barY(v)}
                  width={barW}
                  height={Math.max(0, pad.t + plotH - barY(v))}
                  rx="2.5"
                  className="fill-wake transition-opacity"
                  opacity={isActive ? 0.8 : 0.32}
                />
              </g>
            );
          })}
          <path d={linePath} fill="none" stroke="var(--chart-4)" strokeWidth="1.8" pointerEvents="none" />
          {lineVals.map((v, i) => (
            <circle
              key={months[i].month}
              cx={centerX(i)}
              cy={lineY(v)}
              r={hoveredMonth === i ? 3.8 : 2.3}
              fill="var(--chart-4)"
              stroke="var(--card)"
              strokeWidth={hoveredMonth === i ? 1.5 : 0}
              pointerEvents="none"
            />
          ))}
          {months.map((m, i) =>
            i === 0 || i === months.length - 1 || i % 2 === 0 ? (
              <text key={m.month} x={centerX(i)} y={h - 6} textAnchor="middle" fontSize="9.5" className="fill-muted-foreground font-mono">
                {m.label}
              </text>
            ) : null,
          )}
        </svg>
      </figure>

      <figure className="rounded-xl border border-border bg-background/60 p-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[13px] font-semibold">GFW 실제 기항 항만 · 항차 좌표</p>
          <span className="font-mono text-[11px] text-wake">
            {activePt
              ? `${activePt.port} (${activePt.flag || "—"}) · ${activePt.calls}회 · ${activePt.lat.toFixed(1)}°, ${activePt.lon.toFixed(1)}°`
              : `항만 ${ports.length}곳 · 경로 ${arcs.length}개`}
          </span>
        </div>
        <svg
          viewBox={`0 0 ${mw} ${mh}`}
          className="mt-2 h-auto w-full rounded-lg bg-muted/35 select-none"
          role="img"
          aria-label="GFW 실제 기항 좌표 미니맵"
          onMouseLeave={() => setHoveredPort(null)}
        >
          {[0.25, 0.5, 0.75].map((f) => {
            const gx = mpad + f * (mw - mpad * 2);
            const gy = mpad + f * (mh - mpad * 2);
            const latLabel = `${(maxLat - f * (maxLat - minLat)).toFixed(0)}°`;
            const lonLabel = `${(minLon + f * (maxLon - minLon)).toFixed(0)}°`;
            return (
              <g key={f}>
                <line x1={gx} x2={gx} y1={mpad} y2={mh - mpad} className="stroke-border" strokeWidth="0.7" strokeDasharray="2 3" />
                <line x1={mpad} x2={mw - mpad} y1={gy} y2={gy} className="stroke-border" strokeWidth="0.7" strokeDasharray="2 3" />
                <text x={gx} y={mh - 7} textAnchor="middle" fontSize="8.5" className="fill-muted-foreground font-mono">{lonLabel}</text>
                <text x={4} y={gy + 3} textAnchor="start" fontSize="8.5" className="fill-muted-foreground font-mono">{latLabel}</text>
              </g>
            );
          })}
          {arcs.map((arc, idx) => {
            const x1 = mapX(arc.fromLon);
            const y1 = mapY(arc.fromLat);
            const x2 = mapX(arc.toLon);
            const y2 = mapY(arc.toLat);
            const cx = (x1 + x2) / 2;
            const cy = (y1 + y2) / 2 - Math.min(18, Math.hypot(x2 - x1, y2 - y1) * 0.12);
            return (
              <path
                key={`${idx}-${arc.fromLat}-${arc.toLon}`}
                d={`M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`}
                fill="none"
                className={arc.etsWeight > 0 ? "stroke-wake" : "stroke-foreground"}
                strokeWidth={arc.etsWeight > 0 ? 1.25 : 0.9}
                opacity={arc.etsWeight > 0 ? 0.55 : 0.25}
              />
            );
          })}
          {ports.map((p, idx) => {
            const cx = mapX(p.lon);
            const cy = mapY(p.lat);
            const r = 2.8 + (p.calls / maxCalls) * 4.2;
            const isKor = p.flag === "KOR";
            const isHover = hoveredPort === idx;
            return (
              <g
                key={`${p.port}-${idx}`}
                onMouseEnter={() => setHoveredPort(idx)}
                className="cursor-pointer"
              >
                {isHover ? (
                  <circle cx={cx} cy={cy} r={r + 4} className={isKor ? "fill-ok" : "fill-wake"} opacity="0.22" />
                ) : null}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHover ? r + 1 : r}
                  className={isKor ? "fill-ok" : "fill-wake"}
                  opacity={isHover ? 1 : 0.85}
                  stroke="var(--card)"
                  strokeWidth="1"
                />
                {idx < 5 || isHover ? (
                  <text
                    x={cx + r + 4}
                    y={cy + 3}
                    fontSize={isHover ? "9.5" : "8.5"}
                    fontWeight={isHover ? 600 : 400}
                    className="fill-foreground"
                    opacity={isHover ? 1 : 0.85}
                  >
                    {p.port.slice(0, 12)} ({p.calls})
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </figure>
    </div>
  );
}
