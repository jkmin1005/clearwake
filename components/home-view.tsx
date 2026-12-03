"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { AbstractBanner } from "@/components/art";
import { MarketBoard } from "@/components/market-board";
import { PoolMark, SamplePill } from "@/components/marks";
import { Button } from "@/components/ui/button";
import { featuredPoolIds, feed, getPool, pools, reports, type FeedKind } from "@/lib/data";
import { aggregate } from "@/lib/oracle";
import { percent, usdWhole } from "@/lib/format";
import { cn } from "cn";

const chips: { id: "all" | FeedKind; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "verify", label: "검증" },
  { id: "dist", label: "분배" },
  { id: "notice", label: "공지" },
];

const kindLabel: Record<FeedKind, string> = {
  verify: "검증",
  dist: "분배",
  notice: "공지",
};

export function HomeView() {
  const slides = featuredPoolIds.map((id) => getPool(id)).filter((pool) => pool !== undefined);
  const [index, setIndex] = useState(0);
  const [chip, setChip] = useState<(typeof chips)[number]["id"]>("all");
  const exploreRef = useRef<HTMLDivElement>(null);
  const items = feed.filter((item) => chip === "all" || item.kind === chip);

  return (
    <div className="shell pb-8 pt-8 sm:pt-10">
      <MarketBoard />
      <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-14">
        <section>
          <h1 className="animate-rise-in font-serif text-[28px] leading-[1.35] font-medium tracking-tight text-balance motion-reduce:animate-none sm:text-[32px]">
            감축 설비의 리스료를
            <br />
            토큰으로 나눕니다.
          </h1>
          <div className="relative mt-8 overflow-hidden rounded-xl bg-black text-white">
            <div
              className="flex transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ transform: `translateX(-${index * 100}%)` }}
            >
              {slides.map((item) => {
                const poolReports = reports.filter((report) => report.poolId === item.id);
                const reportId = (poolReports.find((r) => r.period === "2026" && aggregate(r.observations).status === "verified") ?? poolReports.find((r) => aggregate(r.observations).status === "verified") ?? poolReports[0])?.id;
                return (
                  <article key={item.id} className="w-full shrink-0">
                    <div className="relative aspect-[16/10.2]">
                      <AbstractBanner tone={item.tone} seed={item.id} scrim className="absolute inset-0" />
                      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                        <p className="text-[12px] text-white/75">대표 풀</p>
                        <h2 className="mt-1 font-serif text-[32px] leading-none font-medium sm:text-[40px]">
                          {item.name}
                        </h2>
                        <p className="mt-2 max-w-md text-[14px] text-white/80">{item.summary}</p>
                        <div className="mt-5 flex items-end justify-between gap-4">
                          <div>
                            <p className="text-[12px] text-white/70">
                              {item.realShip ? "1년 감축" : "연 리스료"}
                            </p>
                            <p className="text-[20px] font-medium">
                              {item.realShip ? item.reductionLabel : item.leaseApr === null ? "—" : percent(item.leaseApr, 2)}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              nativeButton={false}
                              className="h-10 rounded-md bg-white px-4 text-black hover:bg-white/90"
                              render={<Link href={`/pools/${item.id}`} />}
                            >
                              투자
                            </Button>
                            {reportId ? (
                              <Button
                                nativeButton={false}
                                variant="outline"
                                size="icon"
                                className="size-10 border-white/30 bg-white/10 text-white hover:bg-white/20"
                                render={<Link href={`/oracle/${reportId}`} />}
                                aria-label="감축 보고"
                              >
                                <ArrowUpRight />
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
          <div className="mt-4 flex items-center justify-between">
            <div className="flex gap-1.5" role="tablist" aria-label="대표 풀">
              {slides.map((item, itemIndex) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.name}
                  onClick={() => setIndex(itemIndex)}
                  className={cn(
                    "h-[3px] rounded-full transition-[width,background-color] duration-300",
                    itemIndex === index ? "w-6 bg-wake" : "w-3 bg-foreground/15",
                  )}
                />
              ))}
            </div>
            <div className="flex gap-1">
              <IconButton label="이전 풀" onClick={() => setIndex((current) => (current + slides.length - 1) % slides.length)}>
                <ChevronLeft className="size-4" />
              </IconButton>
              <IconButton label="다음 풀" onClick={() => setIndex((current) => (current + 1) % slides.length)}>
                <ChevronRight className="size-4" />
              </IconButton>
            </div>
          </div>
        </section>

        <section>
          <h2 className="animate-rise-in font-serif text-[28px] leading-[1.35] font-medium tracking-tight text-balance motion-reduce:animate-none sm:text-[32px]">
            확인된 감축만큼만
            <br />
            투자자에게 들어옵니다.
          </h2>
          <div className="mt-8">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="활동">
              {chips.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setChip(item.id)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-[13px]",
                    chip === item.id ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/80",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <ul key={chip} className="animate-rise-in mt-2 motion-reduce:animate-none">
              {items.length === 0 ? (
                <li className="py-8 text-[14px] text-muted-foreground">이 분류의 소식이 없습니다.</li>
              ) : (
                items.map((item) => {
                  const pool = item.poolId ? getPool(item.poolId) : undefined;
                  const body = (
                    <div className="flex gap-3 py-3.5">
                      {pool ? (
                        <PoolMark equipment={pool.equipment} className="size-8" />
                      ) : (
                        <span className="inline-flex size-8 items-center justify-center rounded-md border border-border text-[11px] text-muted-foreground">
                          공지
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-[12px] text-muted-foreground">{kindLabel[item.kind]}</span>
                          <span className="text-[12px] text-muted-foreground">{item.date}</span>
                        </div>
                        <p className="mt-0.5 text-[14px] font-medium">{item.title}</p>
                        <p className="text-[13px] leading-snug text-muted-foreground">{item.body}</p>
                      </div>
                    </div>
                  );
                  return (
                    <li key={item.id} className="border-b border-border last:border-b-0">
                      {item.href ? (
                        <Link href={item.href} className="block hover:bg-muted/60">
                          {body}
                        </Link>
                      ) : (
                        body
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </section>
      </div>

      <section className="mt-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-[22px] font-medium tracking-tight">모집 중인 풀</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
              <SamplePill />
              리스료는 유리보에 선사 가산금리를 더했습니다. 모집액은 공개된 설치비입니다. 서명된 계약은 없습니다.
            </p>
          </div>
          <div className="flex gap-1">
            <IconButton
              label="목록 위로"
              onClick={() => exploreRef.current?.scrollBy({ top: -92, behavior: "smooth" })}
            >
              <ChevronLeft className="size-4" />
            </IconButton>
            <IconButton
              label="목록 아래로"
              onClick={() => exploreRef.current?.scrollBy({ top: 92, behavior: "smooth" })}
            >
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
        </div>
        <div ref={exploreRef} className="mt-4 max-h-[460px] space-y-3 overflow-auto pr-1">
          {pools.map((pool) => (
            <article
              key={pool.id}
              className="grid items-center gap-3 rounded-xl border border-border px-3 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:px-4"
            >
              <PoolMark equipment={pool.equipment} />
              <div className="min-w-0">
                <Link href={`/pools/${pool.id}`} className="text-[15px] font-medium hover:underline">
                  {pool.name}
                </Link>
                <p className="truncate text-[13px] text-muted-foreground">{pool.summary}</p>
              </div>
              <div className="flex gap-6 text-[13px] sm:justify-end">
                <Stat label="연 리스료" value={pool.leaseApr === null ? "—" : percent(pool.leaseApr, 2)} />
                <Stat label="모집액" value={pool.raisedUsd === null ? "—" : usdWhole(pool.raisedUsd)} />
              </div>
              <Button nativeButton={false} variant="outline" className="h-9 rounded-md px-3" render={<Link href={`/pools/${pool.id}`} />}>
                투자
                <ArrowRight className="size-3.5" />
              </Button>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="font-medium">{value}</p>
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
      className="inline-flex size-8 items-center justify-center rounded-md border border-border hover:bg-muted"
    >
      {children}
    </button>
  );
}
