"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowUpRight, ChevronDown, ChevronUp, Ship } from "lucide-react";
import { getPool, pools } from "@/lib/data";
import type { MarketSnapshot } from "@/lib/market/types";
import type { ThetisDerived } from "@/lib/market/thetis";

export function useMarket(): { market: MarketSnapshot | null; error: string } {
  const [market, setMarket] = useState<MarketSnapshot | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancel = false;
    fetch("/api/market")
      .then((response) => {
        if (!response.ok) throw new Error(`시세 응답 ${response.status}`);
        return response.json() as Promise<MarketSnapshot>;
      })
      .then((body) => {
        if (!cancel) setMarket(body);
      })
      .catch((reason: unknown) => {
        if (!cancel) setError(reason instanceof Error ? reason.message : "시세를 읽지 못했습니다.");
      });
    return () => {
      cancel = true;
    };
  }, []);
  return { market, error };
}

/** Compact single-row live telemetry ticker bar for the Home page. */
export function MarketTicker({ verifiedCount, totalReports }: { verifiedCount: number; totalReports: number }) {
  const { market, error } = useMarket();
  const [expanded, setExpanded] = useState(false);
  const liveFleet = market ? market.fleet.filter((s) => s.status === "live").length : 0;

  return (
    <div className="surface-card mb-8 rounded-xl px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-[12.5px]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wide text-wake">
            <span className="size-1.5 rounded-full bg-ok animate-pulse" />
            LIVE FEEDS
          </span>
          {!market && !error ? (
            <div className="flex items-center gap-3">
              <span className="h-4 w-24 animate-pulse rounded bg-muted" />
              <span className="h-4 w-24 animate-pulse rounded bg-muted" />
              <span className="h-4 w-24 animate-pulse rounded bg-muted" />
            </div>
          ) : error ? (
            <span className="text-hold">{error}</span>
          ) : market ? (
            <>
              <span className="inline-flex items-baseline gap-1.5">
                <span className="text-muted-foreground">EU ETS</span>
                <span className="font-mono font-semibold tabular-nums">
                  {market.eu.eurPerTonne === null ? "—" : `€${market.eu.eurPerTonne.toFixed(2)}`}
                </span>
                <span className="text-[11px] text-muted-foreground">/t</span>
              </span>
              <span className="inline-flex items-baseline gap-1.5">
                <span className="text-muted-foreground">ECB EUR/USD</span>
                <span className="font-mono font-semibold tabular-nums">{market.fx.eurUsd.toFixed(4)}</span>
              </span>
              <span className="inline-flex items-baseline gap-1.5">
                <span className="text-muted-foreground">Pyth USDC</span>
                <span className="font-mono font-semibold tabular-nums">
                  {market.pyth.usdPerUsdc === null ? "—" : `$${market.pyth.usdPerUsdc.toFixed(5)}`}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Ship className="size-3.5 text-wake" />
                <span className="text-muted-foreground">GFW AIS</span>
                <span className="font-mono font-semibold tabular-nums">{liveFleet}/{market.fleet.length}척</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Activity className="size-3.5 text-ok" />
                <span className="text-muted-foreground">MRV</span>
                <span className="font-mono font-semibold tabular-nums">{verifiedCount}/{totalReports} 검증</span>
              </span>
            </>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {expanded ? "접기" : "선대·시세 상세"}
          {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </button>
      </div>

      {expanded && market ? (
        <div className="mt-3 border-t border-border pt-3">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {market.fleet.map((ship) => {
              const matchedPool = pools.find((p) => p.imo === ship.imo);
              const latest = ship.visits[0];
              return (
                <Link
                  key={ship.imo}
                  href={matchedPool ? `/pools/${matchedPool.id}` : "/pools"}
                  className="rounded-lg border border-border/80 bg-background/70 px-3 py-2 text-[12px] transition-colors hover:border-wake/40 hover:bg-muted/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{matchedPool?.name ?? ship.shipName ?? ship.imo}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{ship.flag ?? "—"}</span>
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                    IMO {ship.imo}
                    {ship.tonnageGt ? ` · ${ship.tonnageGt.toLocaleString("en-US")} GT` : ""}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    최근 기항: {latest ? `${latest.port ?? latest.flag ?? "항만"} (${latest.end?.slice(0, 10) ?? "—"})` : "—"}
                  </p>
                </Link>
              );
            })}
          </div>
          <p className="mt-2.5 text-[11px] text-muted-foreground">
            출처: CarbonPrice.co.uk (EEX 경매) · Frankfurter (ECB 기준환율) · Pyth devnet · Global Fishing Watch v3 · 갱신 {market.fetchedAt.slice(0, 19).replace("T", " ")} UTC
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Detailed Market & Ship AIS Board used on /pools/[id]. */
export function MarketBoard({ poolId }: { poolId?: string }) {
  const { market, error } = useMarket();
  const derived = useDerived();

  const allowance = market?.allowances.find((quote) => quote.poolId === poolId);
  const visibleFleet = market
    ? (poolId ? market.fleet.filter((ship) => ship.imo === poolIdImo(poolId)) : market.fleet)
    : [];

  return (
    <section className="surface-card mb-8 rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-ok animate-pulse" />
          <h2 className="text-[14px] font-semibold tracking-tight">실시간 시세 · 선박 AIS 텔레메트리</h2>
        </div>
        {market ? (
          <span className="font-mono text-[11px] text-muted-foreground">
            {market.fetchedAt.slice(0, 19).replace("T", " ")} UTC
          </span>
        ) : null}
      </div>
      {error ? <p className="mt-2 text-[13px] text-hold">{error}</p> : null}
      {!market && !error ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg bg-muted/60" />
          ))}
        </div>
      ) : null}
      {market ? (
        <div className="mt-3.5 grid gap-3 lg:grid-cols-3">
          <article className="rounded-lg border border-border/70 bg-background/60 px-3.5 py-3">
            <p className="text-[11.5px] text-muted-foreground">{market.eu.sourceLabel}</p>
            <p className="mt-1 font-mono text-[20px] font-semibold tabular-nums">
              {market.eu.eurPerTonne === null ? "—" : `€${market.eu.eurPerTonne.toLocaleString("en-US")}`}
              <span className="ml-1.5 font-sans text-[12px] font-normal text-muted-foreground">/ tCO₂</span>
            </p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              경매일 {market.eu.auctionDate ?? "—"}
              {market.eu.monthly ? ` · 월평균 €${market.eu.monthly.eurPerTonne}` : ""}
            </p>
          </article>
          <article className="rounded-lg border border-border/70 bg-background/60 px-3.5 py-3">
            <p className="text-[11.5px] text-muted-foreground">{market.fx.sourceLabel}</p>
            <p className="mt-1 font-mono text-[20px] font-semibold tabular-nums">
              {market.fx.eurUsd.toFixed(4)}
              <span className="ml-1.5 font-sans text-[12px] font-normal text-muted-foreground">USD / EUR</span>
            </p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {market.fx.detail} · {market.fx.status === "live" ? "실시간 고시" : "기준값 폴백"}
            </p>
          </article>
          <article className="rounded-lg border border-border/70 bg-background/60 px-3.5 py-3">
            <p className="text-[11.5px] text-muted-foreground">Pyth devnet USDC/USD</p>
            <p className="mt-1 font-mono text-[20px] font-semibold tabular-nums">
              {market.pyth.usdPerUsdc === null ? "—" : `$${market.pyth.usdPerUsdc.toFixed(5)}`}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <span>±{market.pyth.confUsd === null ? "—" : market.pyth.confUsd.toFixed(5)}</span>
              <span>·</span>
              <a
                className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-foreground"
                href={market.pyth.explorerUrl}
                target="_blank"
                rel="noreferrer"
              >
                Explorer
                <ArrowUpRight className="size-3" />
              </a>
            </p>
          </article>

          {visibleFleet.map((ship) => (
            <article key={ship.imo} className="rounded-lg border border-border/80 bg-background/60 px-3.5 py-3 lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] text-muted-foreground">
                  {ship.sourceLabel} · <span className="font-mono">IMO {ship.imo}</span>
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-2 py-0.5 font-mono text-[10.5px] font-medium text-ok">
                  <span className="size-1.5 rounded-full bg-ok" />
                  {ship.status === "live" ? "AIS LIVE" : "NO SIGNAL"}
                </span>
              </div>
              {ship.status === "live" ? (
                <div className="mt-2 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                  <div>
                    <p className="text-[15px] font-semibold">{ship.shipName}</p>
                    <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                      선적 {ship.flag ?? "—"}
                      {ship.lengthM !== null ? ` · 전장 ${ship.lengthM} m` : ""}
                      {ship.tonnageGt !== null ? ` · ${ship.tonnageGt.toLocaleString("en-US")} GT` : ""}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                      마지막 AIS 신호 {ship.lastTransmission ?? "—"}
                    </p>
                  </div>
                  {ship.visits.length > 0 ? (
                    <ul className="grid gap-1.5 sm:grid-cols-2 text-[12px]">
                      {ship.visits.slice(0, 4).map((visit) => (
                        <li
                          key={`${visit.start}-${visit.port}`}
                          className="rounded-md border border-border/60 bg-card px-2.5 py-1.5"
                        >
                          <p className="truncate font-medium">
                            {visit.port ?? "항만 정박"} {visit.flag ? `(${visit.flag})` : ""}
                          </p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {visit.end?.slice(0, 10) ?? "—"}
                            {visit.lat !== null && visit.lon !== null ? ` · ${visit.lat.toFixed(2)}, ${visit.lon.toFixed(2)}` : ""}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[12px] text-muted-foreground">{ship.detail}</p>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-[13px] text-muted-foreground">{ship.detail}</p>
              )}
            </article>
          ))}
        </div>
      ) : null}
      {allowance ? (
        <p className="mt-3 rounded-lg bg-wake-soft/60 px-3 py-2 text-[12.5px] leading-relaxed text-foreground/90">
          {allowance.detail}
        </p>
      ) : null}
      {poolId === "zhou-shan" && derived ? <ThetisReference derived={derived} /> : null}
    </section>
  );
}

function poolIdImo(id: string) {
  return getPool(id)?.imo ?? "";
}

function useDerived(): ThetisDerived | null {
  const [derived, setDerived] = useState<ThetisDerived | null>(null);
  useEffect(() => {
    let cancel = false;
    fetch("/api/thetis")
      .then((response) => response.json() as Promise<ThetisDerived | null>)
      .then((body) => {
        if (!cancel) setDerived(body);
      })
      .catch(() => {
        if (!cancel) setDerived(null);
      });
    return () => {
      cancel = true;
    };
  }, []);
  return derived;
}

function ThetisReference({ derived }: { derived: ThetisDerived }) {
  return (
    <div className="mt-4 border-t border-border pt-4">
      <p className="text-[13px] font-semibold">{derived.zhouLabel}</p>
      <p className="mt-1 text-[12px] text-muted-foreground">{derived.sourceLabel}</p>
      <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
        {derived.windAssistDetail} {derived.sizeDetail}
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead className="text-[12px] text-muted-foreground">
            <tr>
              <th className="py-1.5 font-medium">선종</th>
              <th className="py-1.5 font-medium">IMO</th>
              <th className="py-1.5 font-medium">이름</th>
              <th className="py-1.5 font-medium">총 CO₂</th>
              <th className="py-1.5 font-medium">EU ETS 보고분</th>
            </tr>
          </thead>
          <tbody>
            {derived.comparables.map((ship) => (
              <tr key={ship.imo} className="border-t border-border">
                <td className="py-2">{ship.shipType === "Bulk carrier" ? "벌크선" : "유조선"}</td>
                <td className="py-2 font-mono tabular-nums">{ship.imo}</td>
                <td className="py-2 font-medium">{ship.name}</td>
                <td className="py-2 font-mono tabular-nums">{ship.totalCo2.toLocaleString("en-US")} {ship.unit}</td>
                <td className="py-2 font-mono tabular-nums">{ship.etsCo2 === null ? "—" : ship.etsCo2.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
