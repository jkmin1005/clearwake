import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "투자자 안내" };

const rows = [
  ["투자 대상", "선박 탈탄소 설비의 리스 현금흐름을 보유 수량에 비례해 배분받는 풀 증서입니다. (액면 1 USDC 기준 시뮬레이션)"],
  ["탄소 수익 구조", "풀마다 유럽 배출권(EU ETS) 준수비용 절감 배분 또는 조건부 탄소크레딧 매각 대금 배분 중 하나만 채택합니다."],
  ["제외 항목", "탄소배출권 현물 수탁, 탄소크레딧 현물 보유, 선물·옵션·스왑 등 파생상품 노출은 모두 제외됩니다."],
  ["가격 연동 범위", "탄소 절감 배분이 활성화된 풀만 해당 탄소 시세에 간접 연동되며, EU 비적용 항로나 비교 풀은 연동되지 않습니다."],
  ["SEA ZHOUSHAN", "연간 감축량은 공개 범위(2,550–3,400 t) 내에 수렴하지만 브라질–중국 항로라 유럽 배출권 절감 배분액은 0입니다."],
  ["증서 이전 제한", "Solana Token-2022 Transfer Hook을 통해 KYC가 허용된 지갑 간에만 증서를 이전할 수 있습니다."],
];

export default function InvestorsPage() {
  return (
    <div className="shell max-w-3xl py-10">
      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-wake">INVESTOR STRUCTURE</p>
      <h1 className="mt-1 text-[32px] font-semibold tracking-tight sm:text-[36px]">투자자 구조 안내</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        권리·위험 공시 표에 명시된 권리만 부여되며, 모든 리스 조건은 공개 금리 기반 시뮬레이션입니다.
      </p>
      <dl className="surface-card mt-8 divide-y divide-border rounded-2xl px-5">
        {rows.map(([term, detail]) => (
          <div key={term} className="grid gap-1 py-4 sm:grid-cols-[150px_1fr] sm:gap-6">
            <dt className="text-[14px] font-semibold">{term}</dt>
            <dd className="text-[14px] leading-7 text-muted-foreground">{detail}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 flex flex-wrap gap-5 text-[14px] font-medium">
        <Link href="/portfolio" className="text-wake underline underline-offset-4">
          포트폴리오 · Devnet 현황 보기
        </Link>
        <Link href="/oracle/sc-2026" className="underline underline-offset-4 hover:text-wake">
          이상값 검증 시뮬레이션 체험
        </Link>
      </div>
    </div>
  );
}
