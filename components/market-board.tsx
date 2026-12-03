"use client";

import { useEffect, useState } from "react";
import { getPool } from "@/lib/data";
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

export function MarketBoard({ poolId }: { poolId?: string }) {
  const { market, error } = useMarket();
  const derived = useDerived();

  const allowance = market?.allowances.find((quote) => quote.poolId === poolId);

  return (
    <section className="mb-8 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-medium">시세와 공개 보고</h2>
        {market ? <span className="text-[12px] text-muted-foreground">받은 시각 {market.fetchedAt}</span> : null}
      </div>
      {error ? <p className="mt-2 text-[13px] text-hold">{error}</p> : null}
      {!market && !error ? <p className="mt-2 text-[13px] text-muted-foreground">시세를 받는 중</p> : null}
      {market ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          <article className="rounded-lg bg-muted/50 px-3 py-3">
            <p className="text-[12px] text-muted-foreground">{market.eu.sourceLabel}</p>
            <p className="mt-1 text-[20px] font-medium tabular-nums">
              {market.eu.eurPerTonne === null ? "—" : `€${market.eu.eurPerTonne.toLocaleString("en-US")}`}
              <span className="ml-2 text-[12px] font-normal text-muted-foreground">/ t</span>
            </p>
            <p className="text-[12px] text-muted-foreground">
              경매일 {market.eu.auctionDate ?? "—"} · {market.eu.detail}
              {market.eu.monthly ? ` · ${market.eu.monthly.month} 월평균 €${market.eu.monthly.eurPerTonne}` : ""}
            </p>
          </article>
          <article className="rounded-lg bg-muted/50 px-3 py-3">
            <p className="text-[12px] text-muted-foreground">{market.fx.sourceLabel}</p>
            <p className="mt-1 text-[20px] font-medium tabular-nums">
              {market.fx.eurUsd.toFixed(4)}
              <span className="ml-2 text-[12px] font-normal text-muted-foreground">USD / EUR</span>
            </p>
            <p className="text-[12px] text-muted-foreground">
              {market.fx.detail} · {market.fx.status === "live" ? "실시간 고시" : "기준값 폴백"}
            </p>
          </article>
          <article className="rounded-lg bg-muted/50 px-3 py-3">
            <p className="text-[12px] text-muted-foreground">달러 코인 1개가 지금 몇 달러인지</p>
            <p className="mt-1 text-[20px] font-medium tabular-nums">
              {market.pyth.usdPerUsdc === null ? "—" : market.pyth.usdPerUsdc.toFixed(5)}
              <span className="ml-2 text-[12px] font-normal text-muted-foreground">달러</span>
            </p>
            <p className="text-[12px] text-muted-foreground">
              오차 {market.pyth.confUsd === null ? "—" : market.pyth.confUsd.toFixed(5)} · 올린 시각 {market.pyth.publishTime ?? "—"}
            </p>
            <a className="text-[12px] underline underline-offset-2" href={market.pyth.explorerUrl} target="_blank" rel="noreferrer">
              자세히 보기
            </a>
          </article>
          {(poolId ? market.fleet.filter((ship) => ship.imo === poolIdImo(poolId)) : market.fleet).map((ship) => (
          <article key={ship.imo} className="rounded-lg border border-border px-3 py-3 lg:col-span-3">
            <div className="flex items-center gap-2">
              <p className="text-[12px] text-muted-foreground">{ship.sourceLabel} · IMO {ship.imo}</p>
              {ship.status !== "live" ? <span className="text-[11px] text-muted-foreground">조회 없음</span> : null}
            </div>
            {ship.status === "live" ? (
              <>
                <p className="mt-1 text-[14px] font-medium">{ship.shipName}</p>
                <p className="text-[13px] text-muted-foreground">
                  {ship.flag ?? "국적 없음"}
                  {ship.lengthM !== null ? ` · 길이 ${ship.lengthM} m` : ""}
                  {ship.tonnageGt !== null ? ` · ${ship.tonnageGt.toLocaleString("en-US")} 총톤` : ""}
                </p>
                <p className="text-[12px] text-muted-foreground">마지막 위치 신호 {ship.lastTransmission ?? "—"}</p>
                {ship.visits.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-[12px]">
                    {ship.visits.slice(0, 3).map((visit) => (
                      <li key={`${visit.start}-${visit.port}`}>
                        {visit.port ?? "항구 이름 없음"} {visit.flag ? `(${visit.flag})` : ""}
                        {" · "}{visit.end?.slice(0, 10) ?? "날짜 없음"}
                        {visit.lat !== null && visit.lon !== null ? ` · ${visit.lat}, ${visit.lon}` : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[12px] text-muted-foreground">{ship.detail}</p>
                )}
              </>
            ) : (
              <p className="mt-1 text-[13px] text-muted-foreground">{ship.detail}</p>
            )}
          </article>
          ))}
        </div>
      ) : null}
      {allowance ? <p className="mt-3 text-[13px] leading-6">{allowance.detail}</p> : null}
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
      <p className="text-[13px] font-medium">{derived.zhouLabel}</p>
      <p className="mt-1 text-[12px] text-muted-foreground">{derived.sourceLabel}</p>
      <p className="mt-2 text-[13px] leading-6 text-muted-foreground">{derived.windAssistDetail} {derived.sizeDetail}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead className="text-[12px] text-muted-foreground">
            <tr>
              <th className="py-1 font-medium">선종</th>
              <th className="py-1 font-medium">IMO</th>
              <th className="py-1 font-medium">이름</th>
              <th className="py-1 font-medium">총 CO₂</th>
              <th className="py-1 font-medium">EU ETS 보고분</th>
            </tr>
          </thead>
          <tbody>
            {derived.comparables.map((ship) => (
              <tr key={ship.imo} className="border-t border-border">
                <td className="py-2">{ship.shipType === "Bulk carrier" ? "벌크선" : "유조선"}</td>
                <td className="py-2 tabular-nums">{ship.imo}</td>
                <td className="py-2">{ship.name}</td>
                <td className="py-2 tabular-nums">{ship.totalCo2.toLocaleString("en-US")} {ship.unit}</td>
                <td className="py-2 tabular-nums">{ship.etsCo2 === null ? "—" : ship.etsCo2.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
