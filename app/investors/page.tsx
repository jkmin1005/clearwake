import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "투자자" };

const rows = [
  ["사는 것", "풀 증서입니다. 설비 리스료를 가진 수량만큼 받을 권리로 둔 가정입니다."],
  ["따라올 수 있는 것", "풀마다 배출권을 아낀 돈, 또는 탄소 크레딧을 판 돈 중 하나만 옵니다."],
  ["없는 것", "배출권 자체, 크레딧 자체, 선물·옵션 같은 파생상품."],
  ["가격", "아낀 돈이나 크레딧 대금이 있는 풀만 그 가격을 간접으로 따라갑니다. 그렇지 않은 풀도 있습니다."],
  ["SEA ZHOUSHAN", "공개된 한 해 감축은 2,550–3,400 t입니다. 브라질–중국이라 유럽 배출권을 아낀 돈은 0입니다."],
  ["남에게 넘길 때", "증서를 넘기려면 신원을 확인하도록 시험 중입니다. 이 페이지에서는 돈을 보내지 않습니다."],
];

export default function InvestorsPage() {
  return (
    <div className="shell max-w-3xl py-10">
      <h1 className="text-[34px] font-medium tracking-tight">투자자</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        보유물 라벨이 말하는 그대로만 보유합니다. 투자 권유가 아닙니다.
      </p>
      <dl className="mt-8 divide-y divide-border border-y border-border">
        {rows.map(([term, detail]) => (
          <div key={term} className="grid gap-1 py-4 sm:grid-cols-[160px_1fr] sm:gap-6">
            <dt className="text-[14px] font-medium">{term}</dt>
            <dd className="text-[14px] leading-7 text-muted-foreground">{detail}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 flex gap-4 text-[14px]">
        <Link href="/portfolio" className="underline underline-offset-4">
          보유 라벨
        </Link>
        <Link href="/oracle/sc-2026" className="underline underline-offset-4">
          틀린 값 넣어 보기
        </Link>
      </div>
    </div>
  );
}
