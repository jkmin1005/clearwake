import type { OracleStatus } from "@/lib/oracle";
import { cn } from "cn";

const copy: Record<OracleStatus, string> = {
  verified: "검증 완료 ✓",
  hold: "보류 ⏸",
  pending: "아직 모이는 중",
};

export function StatusPill({
  status,
  className,
}: {
  status: OracleStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[12px] font-medium whitespace-nowrap transition-colors duration-500",
        status === "verified" && "border-ok/20 bg-ok-soft text-ok",
        status === "hold" && "border-hold/20 bg-hold-soft text-hold",
        status === "pending" && "border-border bg-muted text-muted-foreground",
        className,
      )}
    >
      {copy[status]}
    </span>
  );
}
