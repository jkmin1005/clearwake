import { cover, EUR_USD, EURIBOR_3M, EURIBOR_AS_OF, feeSources, fuelSources, fxSources, LEASE_APR, PLATFORM_FEE, programRaiseUsd, rateSources, shipBasis, SHIP_SPREAD, TOKEN_FACE_USD, unitSources, VLSFO_AS_OF, VLSFO_USD_PER_T } from "@/lib/basis";
import { percent, usdWhole } from "@/lib/format";

export function BasisPanel({ poolId, euaEur, eurUsd }: { poolId: string; euaEur: number | null; eurUsd?: number | null }) {
  const fx = eurUsd ?? EUR_USD;
  const row = shipBasis[poolId];
  const paid = row ? cover(poolId, euaEur, fx) : null;

  return (
    <section id="근거" className="scroll-mt-24 space-y-8 text-[14px] leading-relaxed">
      <div>
        <h2 className="text-[18px] font-medium">이 숫자의 근거</h2>
        <p className="mt-2 text-muted-foreground">
          리스료, 모집액, 증서 가격, 수수료를 공개된 자료로 다시 잡았습니다. 계약서는 없고, 그 부분만 가정입니다.
        </p>
      </div>

      <article className="space-y-2">
        <h3 className="font-medium">연 리스료 {percent(LEASE_APR, 2)}</h3>
        <p>
          {percent(EURIBOR_3M, 3)} ({EURIBOR_AS_OF} 3개월 유리보) + {percent(SHIP_SPREAD, 2)} (상위 선사
          가산금리 1.00–1.50%p의 한가운데) = {percent(LEASE_APR, 2)}.
        </p>
        <p className="text-muted-foreground">
          예전 화면의 8%는 이 합보다 커서 버렸습니다. 가산금리의 한가운데를 고른 것은 설계이고, 서명된 대출 계약은
          없습니다.
        </p>
        <Sources items={rateSources} />
      </article>

      <article className="space-y-2">
        <h3 className="font-medium">모집액 {row ? usdWhole(row.capexUsd) : "비움"}</h3>
        {row ? (
          <>
            <p>
              {row.device}. 공개 범위는 {row.range}. 고른 값: {row.point}
              {row.capexEur !== null ? ` ${row.capexEur.toLocaleString("ko-KR")}유로 × ${EUR_USD} = ` : " "}
              {usdWhole(row.capexUsd)}.
            </p>
            <p className="text-muted-foreground">
              설치비가 공개된 세 척을 더하면 {usdWhole(programRaiseUsd())}입니다. 예비비는 더하지 않았습니다. 근거가
              없습니다.
            </p>
            <Sources items={row.sources} />
            <Sources items={fxSources} />
          </>
        ) : (
          <p>
            이 배의 설비 설치비는 제조사 자료와 보도에서 확인하지 못했습니다. 숫자를 만들지 않고 모집액을 비웠습니다.
            <span className="ml-1 rounded-md bg-secondary px-1.5 py-0.5 text-[12px]">가정</span> 계약이 없다는 뜻이지,
            설치비가 0이라는 뜻은 아닙니다.
          </p>
        )}
      </article>

      {paid ? (
        <article className="space-y-2">
          <h3 className="font-medium">리스료가 절감액으로 갚아지는지</h3>
          <p>
            절감 연료 {paid.fuelSavedT.toLocaleString("ko-KR", { maximumFractionDigits: 0 })}t × 싱가포르 저유황유{" "}
            {VLSFO_USD_PER_T.toLocaleString("ko-KR")}달러 ({VLSFO_AS_OF}) = {usdWhole(paid.fuelUsd)}.
          </p>
          <p>
            2025년 배출권 절감{" "}
            {paid.etsUsd === null
              ? "경매가를 아직 받지 못했습니다."
              : `${usdWhole(paid.etsUsd)} (절감 톤 × 오늘 경매가 × ${fx.toFixed(4)}).`}
          </p>
          <p>
            한 해 리스료 {usdWhole(paid.leaseUsd)} = 모집액 × {percent(LEASE_APR, 2)}.
            {paid.ratio === null || paid.paybackYears === null
              ? " 경매가가 없어 배수를 계산하지 않았습니다."
              : ` 절감액은 리스료의 ${paid.ratio.toFixed(1)}배이고, 설치비는 약 ${paid.paybackYears.toFixed(1)}년이면 절감액과 같아집니다.`}
          </p>
          <p className="text-muted-foreground">
            연료는 유럽에 보고된 양에만 감축률을 되돌린 값입니다. 전 세계 운항 연료가 더 크면 절감액도 더 큽니다. 그
            부분은 키우지 않았습니다.
          </p>
          <Sources items={fuelSources} />
        </article>
      ) : null}

      <article className="space-y-2">
        <h3 className="font-medium">증서 1개 = {TOKEN_FACE_USD}달러</h3>
        <p>
          장부에서 달러 코인 1개와 맞추려고 액면 1달러로 적습니다. 시장에서 형성된 가격이 아닙니다. 국채 토큰 펀드도
          좌당 1달러로 적습니다.
        </p>
        <Sources items={unitSources} />
      </article>

      <article className="space-y-2">
        <h3 className="font-medium">수수료 {percent(PLATFORM_FEE, 2)}</h3>
        <p>
          살 때 한 번 떼는 비율입니다. 공개된 운용보수는 0.15%(프랭클린 순비용)에서 0.50%p(BUIDL 아비트럼)이고,
          국내 조각투자 거래 수수료는 0.22–1.0%입니다. 0.30%는 그 안에 둔 설계값입니다. 이 서비스의 수수료 약관은
          없습니다.
        </p>
        <Sources items={feeSources} />
      </article>

      <article className="space-y-2">
        <h3 className="font-medium">아직 가정인 것</h3>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>선사와 서명한 리스 계약은 없습니다. 금리만 공개 대출 금리로 바꿔 넣었습니다.</li>
          <li>가산금리 1.25%p는 공개된 1.00–1.50%p의 한가운데입니다.</li>
          <li>에스트라덴과 픽시스의 모집액은 공개 범위의 한가운데입니다. 청구서가 아닙니다.</li>
          <li>수수료 0.30%는 공개된 수수료 구간 안에서 고른 값입니다.</li>
          <li>저유황유 가격은 Ship & Bunker 한 곳입니다. 같은 날의 다른 기관 고시는 확인하지 못했습니다.</li>
        </ul>
      </article>
    </section>
  );
}

function Sources({ items }: { items: readonly { label: string; href: string }[] }) {
  return (
    <ul className="space-y-1 text-[13px]">
      {items.map((item) => (
        <li key={item.href + item.label}>
          <a href={item.href} target="_blank" rel="noreferrer" className="text-accent underline-offset-2 hover:underline">
            {item.label}
          </a>
        </li>
      ))}
    </ul>
  );
}
