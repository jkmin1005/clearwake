import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "선사" };

const sections = [
  {
    heading: "올리는 것",
    body: "감축 설비의 리스료를 나누는 구조입니다. 배와 배출량은 2025년 공개 보고이고, 리스 계약 자체는 공개되어 있지 않아 가정입니다.",
  },
  {
    heading: "넘기지 않는 것",
    body: "EU ETS나 K-ETS 배출권 자체는 풀로 오지 않습니다. 투자자는 배출권을 보유하지 않습니다. 절감 배분은 준수 비용이 줄어든 만큼의 현금이고, 크레딧 배분은 팔린 대금의 몫입니다.",
  },
  {
    heading: "한 풀에 하나",
    body: "절감 배분과 조건부 크레딧은 함께 켜지지 않습니다. 브라질–중국 항로의 SEA ZHOUSHAN은 절감 배분 구조이지만 적용 항로가 아니라 실현액이 0입니다.",
  },
  {
    heading: "스크러버",
    body: "배기가스 세정기는 황산화물은 줄일 수 있지만, ICCT는 이산화탄소가 오히려 4% 늘 수 있다고 정리했습니다. 비교 풀은 그 차이를 두고 탄소 몫 없이 리스료만 가정합니다.",
  },
  {
    heading: "감축 확인이 멈추면",
    body: "그 회차의 리스료와 탄소 몫이 함께 보류됩니다. 설비 계약이 사라지는 것은 아닙니다.",
  },
];

export default function OwnersPage() {
  return (
    <div className="shell max-w-3xl py-10">
      <h1 className="text-[34px] font-medium tracking-tight">선사</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        부산 선사가 감축 설비를 리스로 들이고, 확인된 돈만 나누는 자리입니다.
      </p>
      <div className="mt-8 space-y-6">
        {sections.map((section) => (
          <section key={section.heading}>
            <h2 className="text-[18px] font-medium">{section.heading}</h2>
            <p className="mt-1 text-[15px] leading-7 text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </div>
      <Link href="/pools" className="mt-8 inline-block text-[14px] underline underline-offset-4">
        풀 목록
      </Link>
    </div>
  );
}
