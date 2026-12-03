"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { LayoutGrid, List, Search } from "lucide-react";
import { PoolMark } from "@/components/marks";
import { StatusPill } from "@/components/status-pill";
import { Input } from "@/components/ui/input";
import { getPool, reports } from "@/lib/data";
import { useDemo } from "@/lib/demo-state";
import { tonnes } from "@/lib/format";
import { resolveReport } from "@/lib/resolve";
import type { OracleStatus } from "@/lib/oracle";
import { cn } from "cn";

type Scope = "all" | "live" | "resolved";

const scopes: { id: Scope; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "live", label: "진행 · 보류" },
  { id: "resolved", label: "검증 완료" },
];

function inScope(status: OracleStatus, scope: Scope) {
  if (scope === "all") return true;
  if (scope === "resolved") return status === "verified";
  return status === "pending" || status === "hold";
}

export function OracleBrowser() {
  const demo = useDemo();
  const [scope, setScope] = useState<Scope>("all");
  const [query, setQuery] = useState("");
  const [grid, setGrid] = useState(false);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return reports
      .map((report) => {
        const pool = getPool(report.poolId);
        const { result } = resolveReport(report, demo.isInjected(report.id));
        return { report, pool, result };
      })
      .filter((row) => {
        if (!inScope(row.result.status, scope)) return false;
        const hay = `${row.pool?.name ?? ""} ${row.report.periodLabel} ${row.pool?.equipmentLabel ?? ""}`.toLowerCase();
        return needle.length === 0 || hay.includes(needle);
      });
  }, [demo, query, scope]);

  return (
    <div className="shell pb-16 pt-8">
      <h1 className="text-[34px] font-medium tracking-tight">감축 확인</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted-foreground">
        EMSA THETIS-MRV, Global Fishing Watch 실제 항차, Open-Meteo ERA5 해양 풍력, 동종 선대 원단위 4개 공개 데이터로 감축량을 독립 역산하고 MAD·95% 신뢰구간으로 회차를 닫습니다.
      </p>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
        <span>실제 풍속 저하나 항로·속력 변화로 출처 간 편차가 ±15%를 넘으면 자동으로 보류됩니다.</span>
        <a href="/api/mrv" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
          /api/mrv 원본 보기
        </a>
      </p>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex w-fit rounded-md border border-border p-0.5" role="tablist" aria-label="보고 상태">
          {scopes.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setScope(item.id)}
              className={cn(
                "rounded-[5px] px-4 py-1.5 text-[14px]",
                scope === item.id ? "bg-primary text-primary-foreground" : "text-foreground/80",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 lg:w-64 lg:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="보고 검색"
              aria-label="보고 검색"
              className="h-10 pl-9"
            />
          </div>
          <div className="inline-flex rounded-md border border-border p-0.5">
            <button
              type="button"
              aria-label="목록"
              aria-pressed={!grid}
              onClick={() => setGrid(false)}
              className={cn("inline-flex size-8 items-center justify-center rounded-[5px]", !grid && "bg-muted")}
            >
              <List className="size-4" />
            </button>
            <button
              type="button"
              aria-label="카드"
              aria-pressed={grid}
              onClick={() => setGrid(true)}
              className={cn("inline-flex size-8 items-center justify-center rounded-[5px]", grid && "bg-muted")}
            >
              <LayoutGrid className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="mt-16 rounded-xl border border-dashed border-border px-6 py-16 text-center">
          <p className="text-[16px] font-medium">이 조건의 보고가 없습니다.</p>
          <p className="mt-1 text-[14px] text-muted-foreground">
            진행에는 아직 닫히지 않은 달과 보류만 있습니다.
          </p>
        </div>
      ) : grid ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {rows.map(({ report, pool, result }) => (
            <Link
              key={report.id}
              href={`/oracle/${report.id}`}
              className="surface-card rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:border-wake/45"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  {pool ? <PoolMark equipment={pool.equipment} className="size-8" /> : null}
                  <div>
                    <p className="text-[14px] font-medium">{pool?.name}</p>
                    <p className="text-[12px] text-muted-foreground">{report.periodLabel}</p>
                  </div>
                </div>
                <StatusPill status={result.status} />
              </div>
              <p className="mt-4 text-[18px] font-medium">
                {result.status === "pending" ? "아직 모이는 중" : `${tonnes(result.median)} tCO2`}
              </p>
              <p className="text-[12px] text-muted-foreground">
                공개 데이터 역산 {result.publisherCount}곳
              </p>
            </Link>
          ))}
        </div>
      ) : (
        <div className="surface-card mt-4 overflow-x-auto rounded-2xl px-3 py-1">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-[minmax(0,1.5fr)_0.85fr_1fr_0.45fr_0.7fr] gap-3 px-2 py-2 text-[12px] text-muted-foreground">
              <span>선박/풀</span>
              <span>기간</span>
              <span>감축량 ± 신뢰구간</span>
              <span>출처 수</span>
              <span>상태</span>
            </div>
            <ul>
              {rows.map(({ report, pool, result }) => {
                const half = (result.ci95.high - result.ci95.low) / 2;
                return (
                  <li key={report.id} className="border-t border-border">
                    <Link
                      href={`/oracle/${report.id}`}
                      className="grid grid-cols-[minmax(0,1.5fr)_0.85fr_1fr_0.45fr_0.7fr] items-center gap-3 px-2 py-4 hover:bg-muted/50"
                    >
                      <span className="flex items-center gap-2.5">
                        {pool ? <PoolMark equipment={pool.equipment} className="size-8" /> : null}
                        <span>
                          <span className="block text-[14px] font-medium">{pool?.name}</span>
                          <span className="block text-[12px] text-muted-foreground">
                            {pool?.equipmentLabel} · {pool?.route}
                          </span>
                        </span>
                      </span>
                      <span className="text-[14px]">{report.periodLabel}</span>
                      <span className="text-[14px] tabular-nums">
                        {result.status === "pending"
                          ? "—"
                          : `${tonnes(result.median)} ± ${tonnes(half)} t`}
                      </span>
                      <span className="text-[14px]">{result.publisherCount}</span>
                      <span>
                        <StatusPill status={result.status} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
