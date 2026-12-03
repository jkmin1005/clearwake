"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, X } from "lucide-react";
import { AbstractBanner } from "@/components/art";
import { PoolMark } from "@/components/marks";
import { StatusPill } from "@/components/status-pill";
import { Input } from "@/components/ui/input";
import {
  equipmentFilters,
  modeFilters,
  pools,
  reports,
  type CarbonMode,
  type Equipment,
} from "@/lib/data";
import { percent, usdWhole } from "@/lib/format";
import { aggregate } from "@/lib/oracle";
import { cn } from "cn";

function poolStatus(poolId: string) {
  const list = reports.filter((r) => r.poolId === poolId);
  const best =
    list.find((r) => r.period === "2026" && aggregate(r.observations).status === "verified") ??
    list.find((r) => aggregate(r.observations).status === "verified") ??
    list[0];
  return best ? aggregate(best.observations).status : null;
}

export function PoolsBrowser() {
  const [query, setQuery] = useState("");
  const [equipment, setEquipment] = useState<Equipment | "all">("all");
  const [mode, setMode] = useState<CarbonMode | "all">("all");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return pools.filter((pool) => {
      const hay = `${pool.name} ${pool.token} ${pool.equipmentLabel} ${pool.route} ${pool.imo ?? ""}`.toLowerCase();
      if (needle && !hay.includes(needle)) return false;
      if (equipment !== "all" && pool.equipment !== equipment) return false;
      if (mode !== "all" && pool.carbonMode !== mode) return false;
      return true;
    });
  }, [query, equipment, mode]);

  const hasFilter = query.trim().length > 0 || equipment !== "all" || mode !== "all";

  return (
    <div className="shell pb-16 pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-wake">
            MARITIME DECARBONIZATION POOLS
          </p>
          <h1 className="mt-1 text-[32px] font-semibold tracking-tight sm:text-[36px]">설비 풀</h1>
          <p className="mt-2 max-w-2xl text-[15px] text-muted-foreground">
            로터세일·윈드윙·부산항 육상전원(AMP) 등 실제 운항 선박의 감축 설비 풀을 탐색합니다. 각 풀은 절감 배분·조건부 크레딧·리스 비교 중 하나의 구조만 가집니다.
          </p>
        </div>
        <span className="font-mono text-[12px] text-muted-foreground">
          {filtered.length} / {pools.length}개 풀 표시
        </span>
      </div>

      {/* Inline Institutional Filter Bar */}
      <div className="surface-card mt-6 rounded-xl p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative min-w-0 flex-1 lg:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="선박명, IMO, 토큰, 항로 검색..."
              className="h-9 bg-background pl-9 text-[13.5px]"
              aria-label="풀 검색"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="설비 필터">
              {equipmentFilters.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEquipment(opt.id)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors",
                    equipment === opt.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:border-wake/40 hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="hidden h-5 w-px bg-border sm:inline-block" aria-hidden />
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="탄소 구조 필터">
              {modeFilters.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors",
                    mode === opt.id
                      ? "border-wake bg-wake text-white"
                      : "border-border bg-background text-muted-foreground hover:border-wake/40 hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {hasFilter ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setEquipment("all");
                  setMode("all");
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
                초기화
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card mt-10 rounded-2xl border-dashed px-6 py-16 text-center">
          <p className="text-[16px] font-medium">조건에 맞는 풀이 없습니다.</p>
          <p className="mt-1 text-[13.5px] text-muted-foreground">
            검색어나 필터를 초기화하면 전체 {pools.length}개 풀이 다시 보입니다.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((pool) => {
            const status = poolStatus(pool.id);
            const onDevnet = pool.id === "sc-connector" || pool.id === "estraden" || pool.id === "pyxis-ocean";
            return (
              <Link
                key={pool.id}
                href={`/pools/${pool.id}`}
                className="surface-card group flex flex-col overflow-hidden rounded-2xl transition-all duration-200 hover:-translate-y-0.5 hover:border-wake/45"
              >
                <div className="relative overflow-hidden">
                  <AbstractBanner tone={pool.tone} seed={pool.id} scrim className="aspect-[16/8.2]" />
                  <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-black/50 px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-white backdrop-blur-md">
                      ${pool.token}{onDevnet ? " · DEVNET" : ""}
                    </span>
                    {status ? (
                      <StatusPill status={status} className="border-white/20 bg-black/50 text-white backdrop-blur-md" />
                    ) : (
                      <span className="rounded-full bg-black/50 px-2.5 py-0.5 text-[10.5px] text-white/85 backdrop-blur-md">
                        비교 풀
                      </span>
                    )}
                  </div>
                  <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-white">
                    <span className="truncate text-[11.5px] text-white/85">{pool.route}</span>
                    <ArrowUpRight className="size-4 shrink-0 opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center gap-2.5">
                    <PoolMark equipment={pool.equipment} className="size-8" />
                    <div className="min-w-0">
                      <h2 className="truncate text-[15.5px] font-semibold tracking-tight group-hover:text-wake transition-colors">
                        {pool.name}
                      </h2>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {pool.equipmentLabel} · IMO {pool.imo ?? "—"}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 line-clamp-2 flex-1 text-[13px] leading-relaxed text-muted-foreground">
                    {pool.summary}
                  </p>
                  <div className="mt-4 grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-muted/30">
                    <Cell label="연 리스료" value={pool.leaseApr === null ? "—" : percent(pool.leaseApr, 2)} />
                    <Cell label="모집액" value={pool.raisedUsd === null ? "—" : usdWhole(pool.raisedUsd)} />
                    <Cell label="감축량" value={pool.reductionLabel} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-2.5 py-2">
      <p className="text-[10.5px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate font-mono text-[12.5px] font-semibold tabular-nums">{value}</p>
    </div>
  );
}
