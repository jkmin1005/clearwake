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
          "mb-4 rounded-lg border px-3 py-2 text-[13px] transition-colors duration-500",
          paused ? "border-hold/30 bg-hold-soft text-hold" : "border-ok/20 bg-ok-soft text-ok",
        )}
      >
        {paused
          ? "보류 · 이번 달 돈이 멈췄습니다. 권리 줄은 그대로입니다."
          : "이번 창은 열려 있습니다. 리스료 금액은 가정이라 여기 적지 않습니다."}
      </div>
      <div className="divide-y divide-border border-y border-border">
        {rows.map((row) => (
          <div
            key={row.key}
            className="grid gap-1 py-3 sm:grid-cols-[148px_112px_minmax(0,1fr)] sm:items-baseline sm:gap-4"
          >
            <div className="text-[13px] text-muted-foreground">{row.item}</div>
            <div className={cn("text-[14px] font-medium", toneClass(row.tone))}>{row.value}</div>
            <div className="text-[13px] leading-relaxed text-muted-foreground">{row.detail}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-muted-foreground">
        배출권 보유는 항상 아니오입니다. 가격 노출은 없음 또는 간접뿐이고, 파생상품 노출은 없습니다.
      </p>
    </div>
  );
}
