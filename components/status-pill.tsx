import type { OracleStatus } from "@/lib/oracle";
import { cn } from "cn";

const copy: Record<OracleStatus, string> = {
  verified: "검증 완료",
  hold: "보류 · 지급 잠김",
  pending: "집계 중",
};

export function StatusPill({
  status,
  label,
  className,
}: {
  status: OracleStatus;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap transition-colors duration-300",
        status === "verified" && "border-ok/25 bg-ok-soft text-ok",
        status === "hold" && "border-hold/25 bg-hold-soft text-hold",
        status === "pending" && "border-border bg-muted text-muted-foreground",
        className,
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          status === "verified" && "bg-ok",
          status === "hold" && "bg-hold",
          status === "pending" && "bg-muted-foreground",
        )}
        aria-hidden
      />
      {label ?? copy[status]}
    </span>
  );
}
