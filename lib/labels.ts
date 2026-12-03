import type { AggregateResult } from "./oracle";
import { tonnes } from "./format";
import type { Pool, Report } from "./data";

export interface LabelRow {
  key: string;
  item: string;
  value: string;
  detail: string;
  tone: "neutral" | "ok" | "hold" | "muted";
}

export function holdingRows(pool: Pool, paused: boolean): LabelRow[] {
  const payout: LabelRow = paused
    ? {
        key: "payout",
        item: "이번 회차 배분",
        value: "보류",
        detail: "출처 간 편차가 허용 기준을 초과해 이번 회차 리스료 및 탄소 절감 배분이 자동 정지되었습니다.",
        tone: "hold",
      }
    : {
        key: "payout",
        item: "이번 회차 배분",
        value: "정상",
        detail: "감축 검증이 정상 통과되었습니다. 실제 송금은 시뮬레이션 환경에서만 실행됩니다.",
        tone: "ok",
      };

  const lease: LabelRow = {
    key: "lease",
    item: "리스 청구권",
    value: "보유",
    detail: paused
      ? "증서의 권리는 유지되며, 이번 회차 배분 집행만 일시 보류됩니다."
      : "보유 증서 수량에 비례해 설비 리스 수익을 배분받을 권리가 부여됩니다.",
    tone: paused ? "hold" : "neutral",
  };

  const held: LabelRow = {
    key: "held",
    item: "배출권 직접 보유",
    value: "없음",
    detail: "투자자는 EU ETS·K-ETS 배출권 자체를 수탁하거나 보유하지 않습니다.",
    tone: "neutral",
  };

  const derivative: LabelRow = {
    key: "derivative",
    item: "파생상품 노출",
    value: "없음",
    detail: "옵션·선물·스왑 등 레버리지 및 파생계약이 포함되어 있지 않습니다.",
    tone: "neutral",
  };

  let allowance: LabelRow;
  let credit: LabelRow;
  let price: LabelRow;

  if (pool.carbonMode === "allowance" && pool.allowanceSavingsT === 0) {
    allowance = {
      key: "allowance",
      item: "배출권 절감 배분",
      value: "해당 없음 (0)",
      detail: pool.allowanceNote,
      tone: "muted",
    };
    credit = {
      key: "credit",
      item: "탄소크레딧",
      value: "비활성",
      detail: "이 풀은 배출권 절감 배분 구조만 선택했으며, 크레딧 배분은 꺼져 있습니다.",
      tone: "muted",
    };
    price = {
      key: "price",
      item: "탄소가격 노출",
      value: "없음",
      detail: "적용 배출권 절감액이 없어 탄소 시세 변동에 연동되지 않습니다.",
      tone: "neutral",
    };
  } else if (pool.carbonMode === "allowance") {
    allowance = {
      key: "allowance",
      item: "배출권 절감 배분",
      value: paused ? "활성 · 잠김" : "활성",
      detail: paused
        ? `${pool.allowanceNote} (이번 회차는 검증 보류로 잠겨 있습니다.)`
        : pool.allowanceNote,
      tone: paused ? "hold" : "neutral",
    };
    credit = {
      key: "credit",
      item: "탄소크레딧",
      value: "비활성",
      detail: "한 풀은 절감 배분과 크레딧 중 하나만 채택합니다. 이 풀은 절감 배분 전용입니다.",
      tone: "muted",
    };
    price = {
      key: "price",
      item: "탄소가격 노출",
      value: "간접 연동",
      detail:
        pool.regime === "K-ETS"
          ? "절감 배분 금액이 K-ETS 시세에 간접 연동됩니다. 배출권 자체는 보유하지 않습니다."
          : "절감 배분 금액이 유럽 탄소배출권(EUA) 경매가에 간접 연동됩니다. 배출권 자체는 보유하지 않습니다.",
      tone: "neutral",
    };
  } else if (pool.carbonMode === "credit") {
    allowance = {
      key: "allowance",
      item: "배출권 절감 배분",
      value: "비활성",
      detail: "이 풀은 배출권 절감 배분을 사용하지 않습니다.",
      tone: "muted",
    };
    credit = {
      key: "credit",
      item: "탄소크레딧",
      value: paused ? "조건부 · 잠김" : "조건부 활성",
      detail: paused
        ? "검증 보류로 이번 회차 크레딧 배분이 정지되었습니다. 크레딧 자체는 지급하지 않습니다."
        : "외부 검증을 거친 감축량이 크레딧으로 매각될 때만 대금을 현금 배분합니다.",
      tone: paused ? "hold" : "neutral",
    };
    price = {
      key: "price",
      item: "탄소가격 노출",
      value: "간접 연동",
      detail: "크레딧 매각 단가에 간접 연동되며, 크레딧 자체는 수탁하지 않습니다.",
      tone: "neutral",
    };
  } else {
    allowance = {
      key: "allowance",
      item: "배출권 절감 배분",
      value: "없음",
      detail: "탄소 감축 관련 현금흐름 청구권이 포함되지 않은 비교 풀입니다.",
      tone: "muted",
    };
    credit = {
      key: "credit",
      item: "탄소크레딧",
      value: "없음",
      detail: pool.creditNote,
      tone: "muted",
    };
    price = {
      key: "price",
      item: "탄소가격 노출",
      value: "없음",
      detail: "탄소 가격에 연동되는 수익 없이 설비 리스 구조만 비교합니다.",
      tone: "neutral",
    };
  }

  return [payout, lease, allowance, held, credit, price, derivative];
}

export function shortLabel(pool: Pool, paused: boolean): string {
  if (pool.carbonMode === "none") return paused ? "리스 비교 · 보류" : "리스 비교";
  if (pool.carbonMode === "allowance" && pool.allowanceSavingsT === 0) {
    return paused ? "리스 · EU 외 항로 · 보류" : "리스 · EU 외 항로";
  }
  if (pool.carbonMode === "allowance") {
    return paused ? `${pool.regime} 절감 · 잠김` : `${pool.regime} 절감 · 간접 연동`;
  }
  return paused ? "조건부 크레딧 · 잠김" : "조건부 크레딧 · 간접 연동";
}

export function legalParagraphs(pool: Pool): { heading: string; body: string }[] {
  return [
    {
      heading: "증서의 법적 성격",
      body: `${pool.token}는 설비 리스 현금흐름을 보유 수량에 비례해 배분받는 수익청구권 시뮬레이션 증서입니다. 선박이나 설비의 직접 소유권이 아니며, 장부 액면 1 USDC 기준으로 설계되었습니다.`,
    },
    {
      heading: "단일 탄소 수익 원칙",
      body:
        pool.carbonMode === "allowance"
          ? "이 풀은 배출권 준수비용 절감 배분 구조만 채택합니다. 탄소크레딧은 발행하지 않으며, 투자자는 배출권을 직접 보유하지 않고 절감된 현금 몫만 배분받습니다."
          : pool.carbonMode === "credit"
            ? "이 풀은 조건부 탄소크레딧 매각 대금 배분 구조만 채택합니다. 배출권 절감 배분은 포함되지 않으며, 크레딧이 실제로 발행·매각되기 전에는 탄소 배분금이 발생하지 않습니다."
            : "이 비교 풀에는 탄소 절감 배분과 크레딧이 모두 포함되지 않습니다. 황산화물 세정장치(스크러버)는 연료 특성상 직접 CO₂가 증가할 수 있어 감축 자산으로 분류하지 않습니다.",
    },
    {
      heading: "가격 노출 및 파생상품 배제",
      body: "탄소 절감 배분 또는 크레딧 매각이 활성화된 풀은 해당 시세에 간접적으로만 연동됩니다. 배출권 현물 수탁이나 옵션·선물·스왑 등 파생계약은 포함되지 않습니다.",
    },
    {
      heading: "검증 보류 시 배분 정지",
      body: "4개 독립 출처 간 편차가 기준(±15%)을 초과하거나 이상값이 감지되면 해당 회차의 리스료와 탄소 몫 배분이 함께 자동 보류됩니다. 증서의 기본 권리는 소멸하지 않습니다.",
    },
    {
      heading: "증서 이전 제한 (KYC Transfer Hook)",
      body: "Solana Token-2022 Transfer Hook을 통해 본인 확인(KYC)이 허용된 지갑 간에만 증서 이전이 가능하도록 온체인에서 제어합니다.",
    },
  ];
}

export function reportCaption(
  report: Report,
  result: AggregateResult,
  injected: boolean,
): string {
  if (result.status === "pending") {
    return `제출된 출처가 ${result.publisherCount}곳으로 최소 정족수(3곳) 미만입니다. 정족수 충족 전까지 배분이 열리지 않습니다.`;
  }
  const median = tonnes(result.median);
  const low = tonnes(result.ci95.low);
  const high = tonnes(result.ci95.high);
  if (injected && result.status === "hold") {
    return "출처 1곳에서 이상값이 감지되어 중앙값을 나머지 출처 기준으로 재산출하고, 이번 회차 수익 배분을 자동 보류했습니다.";
  }
  if (result.status === "hold") {
    return `${report.periodLabel} 중앙값 ${median} tCO₂ (95% 신뢰구간 ${low}–${high} t). 출처 간 편차가 허용 기준(±15%)을 초과해 이번 회차 배분을 자동 보류했습니다.`;
  }
  return `${report.periodLabel} 중앙값 ${median} tCO₂ (95% 신뢰구간 ${low}–${high} t). 4개 독립 출처가 허용 오차 내에 수렴해 검증이 완료되었습니다.`;
}

export const PUBLISHER_LABEL = {
  onboard: "연료·배출 공식 보고",
  ais: "위성 항적 · 운항 분석",
  verifier: "해상 기상 · 물리 모델",
  shipdata: "동종 선박 효율 비교",
} as const;
