"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Database, ShieldCheck, Waves } from "lucide-react";
import { AbstractBanner } from "@/components/art";
import { MarketTicker } from "@/components/market-board";
import { PoolMark } from "@/components/marks";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { programRaiseUsd, LEASE_APR } from "@/lib/basis";
import { featuredPoolIds, feed, getPool, pools, reports, type FeedKind } from "@/lib/data";
import { percent, usdCompact, usdWhole } from "@/lib/format";
import { getMrvDataset } from "@/lib/mrv/load";
import { aggregate } from "@/lib/oracle";
import { cn } from "cn";

const chips: { id: "all" | FeedKind; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "verify", label: "MRV 검증" },
  { id: "dist", label: "분배" },
  { id: "notice", label: "공지" },
];

const kindLabel: Record<FeedKind, string> = {
  verify: "검증 완료",
  dist: "분배",
  notice: "공지",
};

const steps = [
  {
    num: "01",
    icon: Database,
    title: "4-출처 공개 데이터 역산",
    body: "EMSA THETIS 연료·배출계수, Global Fishing Watch 실제 항차·정박시간, Open-Meteo ERA5 일별 풍력·기온, 동종 선대 원단위에서 감축량을 독립 산출합니다.",
  },
  {
    num: "02",
    icon: ShieldCheck,
    title: "MAD · 95% 신뢰구간 온체인 게이트",
    body: "4개 출처의 중앙값과 Student-t 95% 신뢰구간을 Solana 프로그램에서 계산합니다. 이상값이 감지되거나 구간 반폭이 15%를 넘으면 해당 회차 지급을 자동 정지합니다.",
  },
  {
    num: "03",
    icon: Waves,
    title: "Token-2022 KYC 리스·절감 배분",
    body: "투자자는 배출권 자체를 보유하지 않고 설비 리스 청구권과 검증된 준수비용 절감 몫만 받습니다. 증서는 Transfer Hook으로 KYC 허용 지갑 간에만 이전됩니다.",
  },
];

function bestReportForPool(poolId: string) {
  const poolReports = reports.filter((report) => report.poolId === poolId);
  return (
    poolReports.find((r) => r.period === "2026" && aggregate(r.observations).status === "verified") ??
    poolReports.find((r) => aggregate(r.observations).status === "verified") ??
    poolReports[0]
  );
}

export function HomeView() {
  const slides = featuredPoolIds.map((id) => getPool(id)).filter((pool) => pool !== undefined);
  const [index, setIndex] = useState(0);
  const [chip, setChip] = useState<(typeof chips)[number]["id"]>("all");
  const items = feed.filter((item) => chip === "all" || item.kind === chip);

  const mrv = getMrvDataset();
  const verifiedReports = mrv.reports.filter(
    (r) => aggregate(r.publishers.map((p) => ({ publisher: p.publisher, value: p.value }))).status === "verified",
  );
  const totalVerifiedTonnes2025 = mrv.reports
    .filter((r) => r.period === "2025")
    .reduce((sum, r) => {
      const agg = aggregate(r.publishers.map((p) => ({ publisher: p.publisher, value: p.value })));
      return sum + agg.median;
    }, 0);

  return (
    <div className="shell pb-12 pt-6 sm:pt-8">
      <MarketTicker verifiedCount={verifiedReports.length} totalReports={mrv.reports.length} />

      {/* Institutional Hero */}
      <section className="animate-rise-in motion-reduce:animate-none">
        <div className="inline-flex items-center gap-2 rounded-full border border-wake/25 bg-wake-soft/80 px-3 py-1 text-[11.5px] font-medium text-wake">
          <span className="size-1.5 rounded-full bg-wake" />
          Busan RWA · Solana Token-2022 · 4-Source MRV Oracle
        </div>
        <div className="mt-4 grid items-end gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div>
            <h1 className="font-serif text-[32px] leading-[1.28] font-medium tracking-tight text-balance sm:text-[42px]">
              검증된 해양 탈탄소만큼만
              <br />
              투자자에게 배분합니다.
            </h1>
            <p className="mt-3 max-w-2xl text-[15.5px] leading-relaxed text-muted-foreground">
              로터세일·윈드윙·부산항 육상전원(AMP) 설비의 리스 현금흐름을 풀 토큰으로 나누고,
              위성 AIS·기상 재분석·EU MRV 공개 데이터 4곳이 수렴할 때만 온체인 분배를 엽니다.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button
                nativeButton={false}
                className="h-11 rounded-lg bg-wake px-5 text-[14px] font-medium text-white hover:bg-wake/90"
                render={<Link href="/pools" />}
              >
                설비 풀 탐색
                <ArrowRight className="size-4" />
              </Button>
              <Button
                nativeButton={false}
                variant="outline"
                className="h-11 rounded-lg bg-card px-5 text-[14px] font-medium"
                render={<Link href="/oracle/sc-2026" />}
              >
                온체인 오라클 검증 시연
                <ArrowUpRight className="size-4" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <KpiCard
              label="온체인 설비 모집 규모"
              value={usdCompact(programRaiseUsd())}
              sub={`연 리스 ${percent(LEASE_APR, 2)} · 3개 Devnet 풀`}
            />
            <KpiCard
              label="2025 역산 감축 중앙값"
              value={`${Math.round(totalVerifiedTonnes2025).toLocaleString("en-US")} t`}
              sub={`CO₂ · 6척 공개 데이터 합성`}
            />
            <KpiCard
              label="MRV 오라클 검증 현황"
              value={`${verifiedReports.length} / ${mrv.reports.length}`}
              sub="이상값·폭 15% 초과 시 자동 보류"
            />
            <KpiCard
              label="실시간 추적 선대"
              value={`${pools.length}척`}
              sub="유럽 북해 · 대서양 · 부산신항"
            />
          </div>
        </div>
      </section>

      {/* Featured Pool Showcase + Live Activity Feed */}
      <div className="mt-10 grid items-start gap-8 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[16px] font-semibold tracking-tight">대표 설비 풀</h2>
            <div className="flex items-center gap-2">
              <div className="flex gap-1.5" role="tablist" aria-label="대표 풀">
                {slides.map((item, itemIndex) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.name}
                    onClick={() => setIndex(itemIndex)}
                    className={cn(
                      "h-1 rounded-full transition-[width,background-color] duration-300",
                      itemIndex === index ? "w-6 bg-wake" : "w-2.5 bg-foreground/20",
                    )}
                  />
                ))}
              </div>
              <div className="ml-1 flex gap-1">
                <IconButton label="이전 풀" onClick={() => setIndex((current) => (current + slides.length - 1) % slides.length)}>
                  <ChevronLeft className="size-4" />
                </IconButton>
                <IconButton label="다음 풀" onClick={() => setIndex((current) => (current + 1) % slides.length)}>
                  <ChevronRight className="size-4" />
                </IconButton>
              </div>
            </div>
          </div>

          <div className="surface-card relative overflow-hidden rounded-2xl bg-black text-white">
            <div
              className="flex transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ transform: `translateX(-${index * 100}%)` }}
            >
              {slides.map((item) => {
                const best = bestReportForPool(item.id);
                const status = best ? aggregate(best.observations).status : "pending";
                return (
                  <article key={item.id} className="w-full shrink-0">
                    <div className="relative aspect-[16/10]">
                      <AbstractBanner tone={item.tone} seed={item.id} scrim className="absolute inset-0" />
                      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-5">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium backdrop-blur-md">
                            {item.equipmentLabel}
                          </span>
                          <span className="rounded-full bg-black/45 px-2.5 py-1 font-mono text-[11px] text-white/85 backdrop-blur-md">
                            ${item.token}
                          </span>
                        </div>
                        <StatusPill status={status} className="border-white/20 bg-black/50 text-white backdrop-blur-md" />
                      </div>
                      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                        <p className="text-[12px] text-white/75">{item.route}</p>
                        <h3 className="mt-1 font-serif text-[28px] leading-tight font-medium sm:text-[36px]">
                          {item.name}
                        </h3>
                        <p className="mt-2 max-w-lg text-[13.5px] leading-relaxed text-white/85 line-clamp-2">
                          {item.summary}
                        </p>
                        <div className="mt-5 flex flex-wrap items-end justify-between gap-4 rounded-xl bg-black/40 p-3.5 backdrop-blur-md">
                          <div className="flex gap-6">
                            <div>
                              <p className="text-[11px] text-white/65">검증 감축량</p>
                              <p className="mt-0.5 font-mono text-[17px] font-semibold tabular-nums">
                                {item.reductionLabel}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-white/65">연 리스료</p>
                              <p className="mt-0.5 font-mono text-[17px] font-semibold tabular-nums">
                                {item.leaseApr === null ? "구조 안내" : percent(item.leaseApr, 2)}
                              </p>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              nativeButton={false}
                              className="h-9 rounded-lg bg-white px-4 text-[13px] font-medium text-black hover:bg-white/90"
                              render={<Link href={`/pools/${item.id}`} />}
                            >
                              풀 상세 · 투자
                            </Button>
                            {best ? (
                              <Button
                                nativeButton={false}
                                variant="outline"
                                className="h-9 rounded-lg border-white/30 bg-white/10 px-3 text-[13px] text-white hover:bg-white/20"
                                render={<Link href={`/oracle/${best.id}`} />}
                              >
                                MRV
                                <ArrowUpRight className="size-3.5" />
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold tracking-tight">실시간 MRV 검증 피드</h2>
            <Link href="/oracle" className="text-[12px] font-medium text-wake hover:underline">
              전체 보기
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="활동">
            {chips.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setChip(item.id)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors",
                  chip === item.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <ul key={chip} className="mt-3 divide-y divide-border">
            {items.length === 0 ? (
              <li className="py-10 text-center text-[13px] text-muted-foreground">이 분류의 소식이 없습니다.</li>
            ) : (
              items.map((item) => {
                const pool = item.poolId ? getPool(item.poolId) : undefined;
                const inner = (
                  <div className="flex gap-3 py-3 transition-colors">
                    {pool ? (
                      <PoolMark equipment={pool.equipment} className="mt-0.5 size-8" />
                    ) : (
                      <span className="inline-flex size-8 items-center justify-center rounded-full border border-border text-[11px] text-muted-foreground">
                        공지
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ok">
                          <span className="size-1.5 rounded-full bg-ok" />
                          {kindLabel[item.kind]}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">{item.date}</span>
                      </div>
                      <p className="mt-0.5 text-[13.5px] font-medium leading-snug">{item.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">{item.body}</p>
                    </div>
                  </div>
                );
                return (
                  <li key={item.id}>
                    {item.href ? (
                      <Link href={item.href} className="-mx-2 block rounded-lg px-2 hover:bg-muted/60">
                        {inner}
                      </Link>
                    ) : (
                      inner
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </section>
      </div>

      {/* 3-Step Architecture Strip */}
      <section className="mt-14">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="text-[20px] font-semibold tracking-tight">작동 구조</h2>
          <Link href="/investors" className="text-[13px] font-medium text-wake hover:underline">
            투자자 보호·법적 구조 보기
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <article key={step.num} className="surface-card rounded-xl p-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex size-9 items-center justify-center rounded-lg bg-wake-soft text-wake">
                    <Icon className="size-4.5" />
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-muted-foreground">{step.num}</span>
                </div>
                <h3 className="mt-4 text-[15.5px] font-semibold tracking-tight">{step.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{step.body}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* All 7 Active Pools Institutional Table */}
      <section className="mt-14">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-[20px] font-semibold tracking-tight">전체 선박 설비 풀 ({pools.length})</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              공개 설치비·금리 기반 Devnet 리스 풀 3척, 부산항 AMP 1척, 역산 비교·참조 풀 3척으로 구성됩니다.
            </p>
          </div>
          <Link href="/pools" className="inline-flex items-center gap-1 text-[13px] font-medium text-wake hover:underline">
            필터로 탐색하기
            <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <div className="surface-card overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[780px] text-left text-[13.5px]">
            <thead className="border-b border-border bg-muted/40 text-[11.5px] font-medium text-muted-foreground">
              <tr>
                <th className="px-4 py-3">선박 / 설비 풀</th>
                <th className="px-4 py-3">설비 · 탄소 구조</th>
                <th className="px-4 py-3">오라클 상태</th>
                <th className="px-4 py-3 text-right">연 리스료</th>
                <th className="px-4 py-3 text-right">설비 모집액</th>
                <th className="px-4 py-3 text-right">감축량</th>
                <th className="px-4 py-3 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {pools.map((pool) => {
                const best = bestReportForPool(pool.id);
                const status = best ? aggregate(best.observations).status : null;
                return (
                  <tr key={pool.id} className="transition-colors hover:bg-muted/35">
                    <td className="px-4 py-3.5">
                      <Link href={`/pools/${pool.id}`} className="flex items-center gap-3 group">
                        <PoolMark equipment={pool.equipment} className="size-9" />
                        <div className="min-w-0">
                          <p className="font-semibold group-hover:text-wake transition-colors">
                            {pool.name}{" "}
                            <span className="font-mono text-[11px] font-normal text-muted-foreground">${pool.token}</span>
                          </p>
                          <p className="truncate text-[12px] text-muted-foreground">{pool.route}</p>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-block rounded-md bg-muted px-2 py-0.5 text-[12px] font-medium">
                        {pool.equipmentLabel}
                      </span>
                      <span className="ml-1.5 text-[12px] text-muted-foreground">
                        {pool.carbonMode === "allowance" ? "절감 배분" : pool.carbonMode === "credit" ? "조건부 크레딧" : "비교 풀"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      {status ? <StatusPill status={status} /> : <span className="text-[12px] text-muted-foreground">비교 기준</span>}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {pool.leaseApr === null ? "—" : percent(pool.leaseApr, 2)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {pool.raisedUsd === null ? "—" : usdWhole(pool.raisedUsd)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-medium tabular-nums">
                      {pool.reductionLabel}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        nativeButton={false}
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-lg px-3 text-[12px]"
                        render={<Link href={`/pools/${pool.id}`} />}
                      >
                        보기
                        <ArrowRight className="size-3" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function KpiCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="surface-card rounded-xl px-4 py-3.5">
      <p className="text-[11.5px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-[22px] font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-0.5 text-[11.5px] text-muted-foreground">{sub}</p>
    </div>
  );
}

function IconButton({
  children,
  label,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card transition-colors hover:border-wake/40 hover:bg-muted"
    >
      {children}
    </button>
  );
}
