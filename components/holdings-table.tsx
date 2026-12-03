import type { Pool } from "@/lib/data";
import { holdingRows, type LabelRow } from "@/lib/labels";
import { cn } from "cn";

function toneClass(tone: LabelRow["tone"]) {
  if (tone === "ok") return "text-ok";
  if (tone === "hold") return "text-hold";
  return tone === "muted" ? "text-muted-foreground" : "text-foreground";
}

export function HoldingsTable({ pool, paused }: { pool: Pool; paused: boolean }) {
  const rows = holdingRows(pool, paused);
  return (
    <div>
      <div
        className={cn(
          "mb-4 rounded-xl border px-3.5 py-2.5 text-[13px] font-medium transition-colors duration-300",
          paused ? "border-hold/30 bg-hold-soft text-hold" : "border-ok/25 bg-ok-soft text-ok",
        )}
      >
        {paused
          ? "검증 보류 · 이번 회차 수익 배분이 일시 정지되었습니다. 투자자 권리는 유지됩니다."
          : "검증 완료 · 이번 회차 수익 배분이 정상 개방되어 있습니다. (리스 조건은 공개 금리 기반 시뮬레이션)"}
      </div>
      <div className="surface-card divide-y divide-border rounded-xl px-4">
        {rows.map((row) => (
          <div
            key={row.key}
            className="grid gap-1 py-3.5 sm:grid-cols-[152px_124px_minmax(0,1fr)] sm:items-baseline sm:gap-4"
          >
            <div className="text-[13px] text-muted-foreground">{row.item}</div>
            <div className={cn("text-[13.5px] font-semibold", toneClass(row.tone))}>{row.value}</div>
            <div className="text-[13px] leading-relaxed text-muted-foreground">{row.detail}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-muted-foreground">
        투자자는 탄소배출권 자체를 직접 보유하지 않으며, 파생상품(옵션·선물·스왑) 노출이 없는 현금흐름 청구권 구조입니다.
      </p>
    </div>
  );
}
