import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "선사 안내" };

const sections = [
  {
    heading: "설비 리스 조달 구조",
    body: "로터세일·윈드윙·육상전원(AMP) 같은 선박 탈탄소 설비의 초기 설치비를 풀 토큰으로 조달하고, 선사가 납부하는 월 리스료를 보유 수량에 비례해 배분하는 구조입니다.",
  },
  {
    heading: "배출권 비수탁 원칙",
    body: "EU ETS나 K-ETS 배출권 자체는 풀로 이전되지 않습니다. 투자자는 배출권을 보유하지 않으며, 선사가 감축으로 절감한 준수 비용의 현금 몫 또는 매각된 크레딧 대금만 배분받습니다.",
  },
  {
    heading: "단일 탄소 수익 규칙",
    body: "한 풀에는 배출권 절감 배분과 조건부 크레딧 중 하나만 적용합니다. 예를 들어 부산신항 기항 HMM NURI 육상전원 풀은 조건부 크레딧 전용이며, 유럽 외 항로인 SEA ZHOUSHAN은 EU 절감액이 0으로 처리됩니다.",
  },
  {
    heading: "스크러버 제외 기준",
    body: "배기가스 세정장치(스크러버)는 황산화물을 줄이지만, 연료 특성상 직접 이산화탄소 배출은 오히려 약 4% 늘어날 수 있어 탄소 감축 수익 대상에서 제외합니다.",
  },
  {
    heading: "검증 보류 시 자동 보호",
    body: "배출 보고·위성 항적·해상 기상·동종 선박 4개 독립 출처 간 편차가 기준(±15%)을 넘으면 해당 회차 리스료 및 탄소 배분이 자동 보류되어 허위 보고 위험을 차단합니다.",
  },
];

export default function OwnersPage() {
  return (
    <div className="shell max-w-3xl py-10">
      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-wake">SHIPOWNER FINANCING</p>
      <h1 className="mt-1 text-[32px] font-semibold tracking-tight sm:text-[36px]">선사 안내</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        선사가 초기 설비 투자 부담 없이 탈탄소 장비를 도입하고, 객관적으로 검증된 감축 성과에 연동해 투명하게 정산하는 구조입니다.
      </p>
      <div className="mt-8 space-y-4">
        {sections.map((section) => (
          <section key={section.heading} className="surface-card rounded-2xl p-5">
            <h2 className="text-[16px] font-semibold">{section.heading}</h2>
            <p className="mt-1.5 text-[14px] leading-7 text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </div>
      <Link href="/pools" className="mt-8 inline-block text-[14px] font-medium text-wake underline underline-offset-4">
        전체 설비 풀 둘러보기
      </Link>
    </div>
  );
}
