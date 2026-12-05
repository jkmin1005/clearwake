import { AMP_CAPEX_EUR, AMP_EUR_USD, AMP_EUR_USD_AS_OF, AMP_RAISE_USD, ampSources, cover, EUR_USD, EURIBOR_3M, EURIBOR_AS_OF, feeSources, fuelSources, fxSources, LEASE_APR, PLATFORM_FEE, programRaiseUsd, rateSources, shipBasis, SHIP_SPREAD, TOKEN_FACE_USD, unitSources, VLSFO_AS_OF, VLSFO_USD_PER_T } from "@/lib/basis";
import { percent, usdWhole } from "@/lib/format";

export function BasisPanel({ poolId, euaEur, eurUsd }: { poolId: string; euaEur: number | null; eurUsd?: number | null }) {
  const fx = eurUsd ?? EUR_USD;
  const row = shipBasis[poolId];
  const paid = row ? cover(poolId, euaEur, fx) : null;

  return (
    <section id="근거" className="scroll-mt-24 space-y-8 text-[14px] leading-relaxed">
      <div>
        <h2 className="text-[18px] font-semibold">수익·비용 산출 근거</h2>
        <p className="mt-2 text-muted-foreground">
          연 리스료, 설비 모집액, 증서 액면가, 매입 수수료는 모두 공개 금융 지표를 기준으로 산출했습니다. 실제 체결된 계약서가 아닌 시뮬레이션 기준입니다.
        </p>
      </div>

      <article className="space-y-2">
        <h3 className="font-semibold">연 리스료 {percent(LEASE_APR, 2)}</h3>
        <p>
          {percent(EURIBOR_3M, 3)} ({EURIBOR_AS_OF} 유럽 은행 간 3개월 금리) + {percent(SHIP_SPREAD, 2)} (상위 선사
          가산금리 1.00–1.50%p 구간 중간값) = {percent(LEASE_APR, 2)}.
        </p>
        <p className="text-muted-foreground">
          유럽 선박금융 시장의 공개 가산금리 중간값을 적용한 기준 금리입니다.
        </p>
        <Sources items={rateSources} />
      </article>

      <article className="space-y-2">
        <h3 className="font-semibold">설비 모집액 {row ? usdWhole(row.capexUsd) : "미산정"}</h3>
        {row ? (
          <>
            <p>
              {row.device}. 공개 설치비 범위: {row.range}. 적용 기준: {row.point}
              {row.capexEur !== null ? ` (${row.capexEur.toLocaleString("ko-KR")}유로 × ${EUR_USD} = ${usdWhole(row.capexUsd)})` : ` (${usdWhole(row.capexUsd)})`}.
            </p>
            <p className="text-muted-foreground">
              설치비가 공식 확인된 3척 합계는 {usdWhole(programRaiseUsd())}이며, 근거 없는 예비비는 임의로 더하지 않았습니다.
            </p>
            <Sources items={row.sources} />
            <Sources items={fxSources} />
          </>
        ) : poolId === "busan-amp" ? (
          <>
            <p>
              선박 쪽 육상전원 개조비 {usdWhole(AMP_RAISE_USD)}.
              <span className="ml-1.5 rounded-md bg-secondary px-1.5 py-0.5 text-[11.5px] font-medium">가정</span>
            </p>
            <p>
              DNV 백서 Shore Power in Shipping(2026)은 15,000 TEU 아시아–유럽 컨테이너선의 개조비를 100만 유로로 둡니다. HMM NURI는 16,000 TEU라 그 금액을 그대로 썼습니다. {AMP_CAPEX_EUR.toLocaleString("ko-KR")}유로 × {AMP_EUR_USD} ({AMP_EUR_USD_AS_OF} 유럽중앙은행 환율) = {usdWhole(AMP_RAISE_USD)}.
            </p>
            <p className="text-muted-foreground">
              이 배의 청구서는 없습니다. 한국 언론이 선박 쪽 육상전원 장비를 약 10억 원으로 적은 경우가 있으나, 그 금액은 쓰지 않았습니다. 바람 설비 세 척 합계 {usdWhole(programRaiseUsd())}에도 더하지 않았습니다. 절감 방식이 다릅니다.
            </p>
            <Sources items={ampSources} />
          </>
        ) : (
          <p>
            공식 제조사 자료 및 보도에서 설비 설치비가 확인되지 않아 임의로 추정하지 않고 모집액을 비워 두었습니다.
            <span className="ml-1.5 rounded-md bg-secondary px-1.5 py-0.5 text-[11.5px] font-medium">안내</span> 설치비가 0원이라는 뜻이 아니라 공개 단가가 없다는 의미입니다.
          </p>
        )}
      </article>

      {paid ? (
        <article className="space-y-2">
          <h3 className="font-semibold">절감액 대비 리스 상환 여력</h3>
          <p>
            절감 연료 {paid.fuelSavedT.toLocaleString("ko-KR", { maximumFractionDigits: 0 })} t × 싱가포르 저유황유{" "}
            {VLSFO_USD_PER_T.toLocaleString("ko-KR")}달러 ({VLSFO_AS_OF}) = {usdWhole(paid.fuelUsd)}.
          </p>
          <p>
            2025년 배출권 절감{" "}
            {paid.etsUsd === null
              ? "실시간 경매가 조회 중입니다."
              : `${usdWhole(paid.etsUsd)} (절감 톤수 × 실시간 경매가 × 환율 ${fx.toFixed(4)}).`}
          </p>
          <p>
            연간 리스료 {usdWhole(paid.leaseUsd)} = 모집액 × {percent(LEASE_APR, 2)}.
            {paid.ratio === null || paid.paybackYears === null
              ? " 경매가 수신 후 상환 배수를 산출합니다."
              : ` 총 절감액은 연간 리스료의 ${paid.ratio.toFixed(1)}배이며, 설비 투자비 회수 기간은 약 ${paid.paybackYears.toFixed(1)}년 수준입니다.`}
          </p>
          <p className="text-muted-foreground">
            유럽 공식 보고 연료량만을 기준으로 보수적으로 계산했으며, 글로벌 전체 운항 연료를 포함하면 실제 절감 규모는 더 커집니다.
          </p>
          <Sources items={fuelSources} />
        </article>
      ) : null}

      <article className="space-y-2">
        <h3 className="font-semibold">증서 액면가 = {TOKEN_FACE_USD} USDC</h3>
        <p>
          정산 기준을 단순화하기 위해 증서 1좌의 액면가를 1 USDC로 고정했습니다. 유통 시장에서 형성된 가격이 아니며, 주요 토큰화 국채 펀드의 좌당 1달러 회계 단위와 동일한 방식입니다.
        </p>
        <Sources items={unitSources} />
      </article>

      <article className="space-y-2">
        <h3 className="font-semibold">매입 수수료 {percent(PLATFORM_FEE, 2)}</h3>
        <p>
          증서 매입 시 1회 부과되는 수수료율입니다. 글로벌 토큰화 펀드 운용보수(0.15–0.50%)와 국내 조각투자 거래 수수료(0.22–1.0%) 구간을 참고해 설정했습니다.
        </p>
        <Sources items={feeSources} />
      </article>

      <article className="space-y-2">
        <h3 className="font-semibold">시뮬레이션 기준 안내</h3>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>실제 선사와 체결된 리스 계약은 없으며, 공개 선박금융 금리 지표를 적용했습니다.</li>
          <li>가산금리 1.25%p와 일부 설비 설치비는 공개 범위의 중간값을 사용했습니다.</li>
          <li>수수료 0.30%는 공개 시장 수수료 구간을 참고한 시뮬레이션 기준값입니다.</li>
          <li>싱가포르 저유황유(VLSFO) 단가는 Ship & Bunker 공시 기준입니다.</li>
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
