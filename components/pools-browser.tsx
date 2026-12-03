"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import { AbstractBanner } from "@/components/art";
import { PoolMark, SamplePill } from "@/components/marks";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  equipmentFilters,
  modeFilters,
  pools,
  type CarbonMode,
  type Equipment,
} from "@/lib/data";
import { percent, usdWhole } from "@/lib/format";
import { cn } from "cn";

const pageSize = 6;

export function PoolsBrowser() {
  const [query, setQuery] = useState("");
  const [equipment, setEquipment] = useState<Equipment | "all">("all");
  const [mode, setMode] = useState<CarbonMode | "all">("all");
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return pools.filter((pool) => {
      const hay = `${pool.name} ${pool.token} ${pool.equipmentLabel} ${pool.route}`.toLowerCase();
      if (needle && !hay.includes(needle)) return false;
      if (equipment !== "all" && pool.equipment !== equipment) return false;
      if (mode !== "all" && pool.carbonMode !== mode) return false;
      return true;
    });
  }, [query, equipment, mode]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const visible = filtered.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const activeFilters = Number(equipment !== "all") + Number(mode !== "all");

  function update<T>(setter: (value: T) => void, value: T) {
    setter(value);
    setPage(0);
  }

  return (
    <div className="shell pb-16 pt-8">
      <h1 className="text-[34px] font-medium tracking-tight">풀</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted-foreground">
        탄소를 줄이는 설비를 부산 선사에 리스하고, 그 리스료를 나눕니다.
      </p>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
        <SamplePill />
        배출과 절감 톤수는 2025년 공개 보고와 공개 감축률입니다. 리스료와 모집액의 계산은 각 배의 근거 탭에 있습니다.
      </p>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => update(setQuery, event.target.value)}
            placeholder="풀 검색"
            className="h-10 pl-9"
            aria-label="풀 검색"
          />
        </div>
        <Popover>
          <PopoverTrigger
            className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-3 text-[14px] hover:bg-muted"
          >
            <SlidersHorizontal className="size-4" />
            필터{activeFilters > 0 ? ` ${activeFilters}` : ""}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72">
            <FilterGroup
              label="설비"
              value={equipment}
              options={equipmentFilters}
              onChange={(value) => update(setEquipment, value)}
            />
            <FilterGroup
              label="탄소 구조"
              value={mode}
              options={modeFilters}
              onChange={(value) => update(setMode, value)}
            />
            <button
              type="button"
              className="mt-2 text-[13px] text-muted-foreground underline-offset-2 hover:underline"
              onClick={() => {
                setEquipment("all");
                setMode("all");
                setPage(0);
              }}
            >
              필터 지우기
            </button>
          </PopoverContent>
        </Popover>
      </div>

      {visible.length === 0 ? (
        <div className="mt-16 rounded-xl border border-dashed border-border px-6 py-16 text-center">
          <p className="text-[16px] font-medium">조건에 맞는 풀이 없습니다.</p>
          <p className="mt-1 text-[14px] text-muted-foreground">검색어나 필터를 비우면 여섯 풀이 다시 보입니다.</p>
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((pool) => (
            <Link
              key={pool.id}
              href={`/pools/${pool.id}`}
              className="flex flex-col rounded-xl border border-border p-2.5 transition-colors hover:bg-muted/40"
            >
              <div className="overflow-hidden rounded-lg">
                <AbstractBanner tone={pool.tone} seed={pool.id} className="aspect-[16/8]" />
              </div>
              <div className="flex items-center gap-2 px-1.5 pt-3">
                <PoolMark equipment={pool.equipment} className="size-7" />
                <h2 className="truncate text-[15px] font-medium">{pool.name}</h2>
              </div>
              <p className="line-clamp-2 px-1.5 pt-1 text-[13px] text-muted-foreground">{pool.summary}</p>
              <div className="mt-3 grid grid-cols-3 divide-x divide-border overflow-hidden rounded-lg border border-border">
                <Cell label="연 리스료" value={pool.leaseApr === null ? "—" : percent(pool.leaseApr, 2)} />
                <Cell label="모집액" value={pool.raisedUsd === null ? "—" : usdWhole(pool.raisedUsd)} />
                <Cell label="검증 감축량" value={pool.reductionLabel} />
              </div>
            </Link>
          ))}
        </div>
      )}

      <div className="mt-8 flex items-center justify-center gap-2">
        <PagerButton label="이전" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
          <ChevronLeft className="size-4" />
        </PagerButton>
        {Array.from({ length: pages }, (_, item) => (
          <button
            key={item}
            type="button"
            aria-label={`${item + 1}페이지`}
            aria-current={item === safePage ? "page" : undefined}
            onClick={() => setPage(item)}
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-[4px] border text-[13px]",
              item === safePage
                ? "border-wake bg-wake text-white"
                : "border-border bg-background hover:bg-muted",
            )}
          >
            {item + 1}
          </button>
        ))}
        <PagerButton
          label="다음"
          disabled={safePage >= pages - 1}
          onClick={() => setPage(safePage + 1)}
        >
          <ChevronRight className="size-4" />
        </PagerButton>
      </div>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-2 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="truncate text-[13px] font-medium">{value}</p>
    </div>
  );
}

function FilterGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="mb-3">
      <legend className="mb-1.5 text-[12px] text-muted-foreground">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            className={cn(
              "rounded-md border px-2 py-1 text-[12px]",
              value === option.id ? "border-foreground bg-foreground text-background" : "border-border",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function PagerButton({
  children,
  label,
  disabled,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-8 items-center justify-center rounded-md border border-border disabled:opacity-40"
    >
      {children}
    </button>
  );
}
