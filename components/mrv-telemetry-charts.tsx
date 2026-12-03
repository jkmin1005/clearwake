"use client";

import type { MrvPeriodSynthesis } from "@/lib/mrv/types";

export function MrvTelemetryCharts({ synthesis }: { synthesis: MrvPeriodSynthesis }) {
  const isShore = synthesis.mode === "shore";
  const months = synthesis.monthlySeries;
  const ports = synthesis.ports;
  const arcs = synthesis.arcs;

  // --- Chart 1: Monthly Sea Days (or Berth Hrs) Bars + ERA5 Wind (or Temp) Line ---
  const w = 440;
  const h = 190;
  const pad = { l: 34, r: 38, t: 18, b: 26 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  const barVals = months.map((m) => (isShore ? (m.berthHrs ?? 0) : m.seaDays));
  const lineVals = months.map((m) => (isShore ? (m.meanTempC ?? m.meanWindMs) : m.meanWindMs));
  const maxBar = Math.max(...barVals, 1) * 1.15;
  const minLine = Math.min(...lineVals, 0);
  const maxLine = Math.max(...lineVals, 1) * 1.12;
  const lineSpan = Math.max(maxLine - minLine, 1);

  const stepW = plotW / Math.max(1, months.length);
  const barW = Math.max(8, stepW * 0.54);
  const barX = (i: number) => pad.l + i * stepW + (stepW - barW) / 2;
  const centerX = (i: number) => pad.l + i * stepW + stepW / 2;
  const barY = (v: number) => pad.t + plotH - (v / maxBar) * plotH;
  const lineY = (v: number) => pad.t + ((maxLine - v) / lineSpan) * plotH;

  const linePath = lineVals
    .map((v, i) => `${i === 0 ? "M" : "L"} ${centerX(i).toFixed(1)} ${lineY(v).toFixed(1)}`)
    .join(" ");

  // --- Chart 2: GFW Real Port Coordinates & Voyage Arcs Mini-Map ---
  const mw = 440;
  const mh = 190;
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

  return (
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      <figure className="rounded-lg border border-border p-3">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[13px] font-medium">
            {isShore ? "월별 한국항 정박시간 · ERA5 부산 기온" : "월별 해상 운항일 · ERA5 풍속"}
          </p>
          <span className="text-[11px] text-muted-foreground">
            {isShore ? "막대: 정박(h) · 선: 기온(°C)" : "막대: 운항(일) · 선: 풍속(m/s)"}
          </span>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-auto w-full" role="img" aria-label="월별 운항 및 기상 추이">
          {[0, 0.5, 1].map((frac) => {
            const yPos = pad.t + plotH * (1 - frac);
            return (
              <g key={frac}>
                <line x1={pad.l} x2={w - pad.r} y1={yPos} y2={yPos} className="stroke-border" strokeWidth="1" />
                <text x={pad.l - 4} y={yPos + 3} textAnchor="end" fontSize="9.5" className="fill-muted-foreground">
                  {Math.round(maxBar * frac)}
                </text>
                <text x={w - pad.r + 4} y={yPos + 3} textAnchor="start" fontSize="9.5" className="fill-muted-foreground">
                  {(minLine + lineSpan * frac).toFixed(1)}
                </text>
              </g>
            );
          })}
          {barVals.map((v, i) => (
            <rect
              key={months[i].month}
              x={barX(i)}
              y={barY(v)}
              width={barW}
              height={Math.max(0, pad.t + plotH - barY(v))}
              rx="2"
              className="fill-wake"
              opacity="0.32"
            />
          ))}
          <path d={linePath} fill="none" stroke="var(--foreground)" strokeWidth="1.6" />
          {lineVals.map((v, i) => (
            <circle key={months[i].month} cx={centerX(i)} cy={lineY(v)} r="2.2" fill="var(--foreground)" />
          ))}
          {months.map((m, i) =>
            i === 0 || i === months.length - 1 || i % 2 === 0 ? (
              <text key={m.month} x={centerX(i)} y={h - 6} textAnchor="middle" fontSize="9.5" className="fill-muted-foreground">
                {m.label}
              </text>
            ) : null,
          )}
        </svg>
      </figure>

      <figure className="rounded-lg border border-border p-3">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[13px] font-medium">GFW 실제 기항 항만 · 항차 좌표</p>
          <span className="text-[11px] text-muted-foreground">
            항만 {ports.length}곳 · 경로 {arcs.length}개
          </span>
        </div>
        <svg viewBox={`0 0 ${mw} ${mh}`} className="mt-2 h-auto w-full rounded-md bg-muted/30" role="img" aria-label="GFW 실제 기항 좌표 미니맵">
          {[0.25, 0.5, 0.75].map((f) => {
            const gx = mpad + f * (mw - mpad * 2);
            const gy = mpad + f * (mh - mpad * 2);
            const latLabel = `${(maxLat - f * (maxLat - minLat)).toFixed(0)}°`;
            const lonLabel = `${(minLon + f * (maxLon - minLon)).toFixed(0)}°`;
            return (
              <g key={f}>
                <line x1={gx} x2={gx} y1={mpad} y2={mh - mpad} className="stroke-border" strokeWidth="0.7" strokeDasharray="2 3" />
                <line x1={mpad} x2={mw - mpad} y1={gy} y2={gy} className="stroke-border" strokeWidth="0.7" strokeDasharray="2 3" />
                <text x={gx} y={mh - 7} textAnchor="middle" fontSize="8.5" className="fill-muted-foreground">{lonLabel}</text>
                <text x={4} y={gy + 3} textAnchor="start" fontSize="8.5" className="fill-muted-foreground">{latLabel}</text>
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
                strokeWidth={arc.etsWeight > 0 ? 1.2 : 0.9}
                opacity={arc.etsWeight > 0 ? 0.55 : 0.25}
              />
            );
          })}
          {ports.map((p, idx) => {
            const cx = mapX(p.lon);
            const cy = mapY(p.lat);
            const r = 2.6 + (p.calls / maxCalls) * 4.2;
            const isKor = p.flag === "KOR";
            return (
              <g key={`${p.port}-${idx}`}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  className={isKor ? "fill-ok" : "fill-wake"}
                  opacity="0.82"
                />
                {idx < 5 ? (
                  <text
                    x={cx + r + 3}
                    y={cy + 3}
                    fontSize="8.5"
                    className="fill-foreground"
                    opacity="0.85"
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
