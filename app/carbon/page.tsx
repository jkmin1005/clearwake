import type { Metadata } from "next";
import { Suspense } from "react";
import { CarbonDesk } from "@/components/carbon-desk";

export const metadata: Metadata = {
  title: "탄소배출권 발행 · 매입 · 차입",
  description:
    "4개 독립 공공 데이터로 검증된 해양 탄소 감축량을 온체인 배출권(cwEUA · cwKAU)으로 발행하고, 실시간 시세 매입·영구 소각·담보 차입까지 Solana Devnet에서 실행합니다.",
};

export default function CarbonPage() {
  return (
    <Suspense
      fallback={
        <div className="shell py-12">
          <div className="h-10 w-72 animate-pulse rounded-lg bg-muted" />
          <div className="mt-6 grid gap-4 md:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted/60" />
            ))}
          </div>
        </div>
      }
    >
      <CarbonDesk />
    </Suspense>
  );
}
