import type { Equipment } from "@/lib/data";
import { cn } from "cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-wake" />
      <path
        d="M5 21.5c4.2-6.2 7.6-6.2 10.4 0s6.4 6.2 11.2 0"
        fill="none"
        stroke="#fff"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M8 14.5c3-4.2 5.6-4.2 7.6 0"
        fill="none"
        stroke="#fff"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PoolMark({
  equipment,
  className,
}: {
  equipment: Equipment;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" aria-hidden>
        {equipment === "rotor" && (
          <>
            <path d="M12 4v16" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M8.5 7.5c1.1 1.8 2 2.7 3.5 2.7s2.4-.9 3.5-2.7" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M8.5 16.5c1.1-1.8 2-2.7 3.5-2.7s2.4.9 3.5 2.7" strokeWidth="1.6" strokeLinecap="round" />
          </>
        )}
        {equipment === "shore" && (
          <>
            <path d="M5 16h14" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M7 16V9h4v7" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M14 16v-4h3v4" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M9 9V6" strokeWidth="1.6" strokeLinecap="round" />
          </>
        )}
        {equipment === "ess" && (
          <>
            <rect x="7" y="6" width="10" height="14" rx="1.5" strokeWidth="1.6" />
            <path d="M10 4.5h4" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M12 10v5" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M9.8 12.5h4.4" strokeWidth="1.6" strokeLinecap="round" />
          </>
        )}
        {equipment === "scrubber" && (
          <>
            <circle cx="12" cy="12" r="6.5" strokeWidth="1.6" />
            <path d="M8 15.5 16 8.5" strokeWidth="1.6" strokeLinecap="round" />
          </>
        )}
      </svg>
    </span>
  );
}

export function UsdcMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-5 items-center justify-center rounded-full bg-[#2775CA] text-[10px] font-semibold text-white",
        className,
      )}
      aria-hidden
    >
      $
    </span>
  );
}

export function SamplePill({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border border-wake/30 bg-wake-soft px-1.5 py-0.5 text-[11px] font-medium tracking-tight text-wake",
        className,
      )}
    >
      시뮬레이션
    </span>
  );
}
