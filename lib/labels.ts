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
        item: "이번 달 지급",
        value: "보류",
        detail: "한 값이 너무 멀어 이번 회차의 리스료와 탄소 몫이 함께 멈췄습니다.",
        tone: "hold",
      }
    : {
        key: "payout",
        item: "이번 달 지급",
        value: "정상",
        detail: "이 보고는 보류가 아닙니다. 리스 지급액은 가정이라 숫자로 적지 않습니다.",
        tone: "ok",
      };

  const lease: LabelRow = {
    key: "lease",
    item: "리스 청구권",
    value: "예",
    detail: paused
      ? "권리는 그대로입니다. 이번 달 돈만 나가지 않습니다."
      : "설비 리스료를 가진 수량만큼 받습니다.",
    tone: paused ? "hold" : "neutral",
  };

  const held: LabelRow = {
    key: "held",
    item: "배출권 보유",
    value: "아니오",
    detail: "투자자는 EU ETS·K-ETS 배출권을 보유하지 않습니다.",
    tone: "neutral",
  };

  const derivative: LabelRow = {
    key: "derivative",
    item: "파생상품 노출",
    value: "없음",
    detail: "옵션, 선물, 스왑이 붙어 있지 않습니다.",
    tone: "neutral",
  };

  let allowance: LabelRow;
  let credit: LabelRow;
  let price: LabelRow;

  if (pool.carbonMode === "allowance" && pool.allowanceSavingsT === 0) {
    allowance = {
      key: "allowance",
      item: "배출권 절감 배분",
      value: "0",
      detail: pool.allowanceNote,
      tone: "muted",
    };
    credit = {
      key: "credit",
      item: "탄소크레딧",
      value: "비활성",
      detail: "이 풀은 절감 배분 쪽만 켜 두었고, 크레딧은 꺼져 있습니다.",
      tone: "muted",
    };
    price = {
      key: "price",
      item: "가격 노출",
      value: "없음",
      detail: "절감액이 0이라 배출권 가격에 연동되는 금액이 없습니다.",
      tone: "neutral",
    };
  } else if (pool.carbonMode === "allowance") {
    allowance = {
      key: "allowance",
      item: "배출권 절감 배분",
      value: paused ? "예 · 잠김" : "예",
      detail: paused
        ? `${pool.allowanceNote} 이번 달은 잠겼습니다.`
        : pool.allowanceNote,
      tone: paused ? "hold" : "neutral",
    };
    credit = {
      key: "credit",
      item: "탄소크레딧",
      value: "비활성",
      detail: "한 풀은 절감 배분과 크레딧 중 하나만 둡니다. 여기는 절감 배분입니다.",
      tone: "muted",
    };
    price = {
      key: "price",
      item: "가격 노출",
      value: "간접",
      detail:
        pool.regime === "K-ETS"
          ? "절감 배분이 K-ETS 가격을 따라 움직입니다. 배출권 자체는 없습니다."
          : "절감 배분이 EUA 가격을 따라 움직입니다. 배출권 자체는 없습니다.",
      tone: "neutral",
    };
  } else if (pool.carbonMode === "credit") {
    allowance = {
      key: "allowance",
      item: "배출권 절감 배분",
      value: "아니오",
      detail: "이 풀은 배출권 절감 배분을 켜지 않았습니다.",
      tone: "muted",
    };
    credit = {
      key: "credit",
      item: "탄소크레딧",
      value: paused ? "조건부 · 잠김" : "조건부",
      detail: paused
        ? "검증이 보류라 이번 달 크레딧 몫은 열리지 않습니다. 크레딧 자체는 받지 않습니다."
        : "검증된 감축이 크레딧으로 나와 팔릴 때만 대금의 몫을 나눕니다. 크레딧 자체는 받지 않습니다.",
      tone: paused ? "hold" : "neutral",
    };
    price = {
      key: "price",
      item: "가격 노출",
      value: "간접",
      detail: "크레딧 매각 단가에 간접으로 닿습니다. 크레딧 자체는 없습니다.",
      tone: "neutral",
    };
  } else {
    allowance = {
      key: "allowance",
      item: "배출권 절감 배분",
      value: "아니오",
      detail: "탄소 청구를 만들지 않습니다.",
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
      item: "가격 노출",
      value: "없음",
      detail: "탄소 가격에 연동되는 금액이 없습니다. 리스료만 있습니다.",
      tone: "neutral",
    };
  }

  return [payout, lease, allowance, held, credit, price, derivative];
}

export function shortLabel(pool: Pool, paused: boolean): string {
  if (pool.carbonMode === "none") return paused ? "리스만 · 지급 보류" : "리스만";
  if (pool.carbonMode === "allowance" && pool.allowanceSavingsT === 0) {
    return paused ? "리스 · 절감 0 · 지급 보류" : "리스 · 절감 0";
  }
  if (pool.carbonMode === "allowance") {
    return paused ? `${pool.regime} 절감 · 잠김` : `${pool.regime} 절감 · 간접`;
  }
  return paused ? "조건부 크레딧 · 잠김" : "조건부 크레딧 · 간접";
}

export function legalParagraphs(pool: Pool): { heading: string; body: string }[] {
  return [
    {
      heading: "토큰으로 받는 것",
      body: `${pool.token}는 이 풀 리스료를 수량대로 받을 권리로 둔 가정입니다. 설비를 직접 갖는 증서가 아닙니다. 증서 1개는 장부 단위로 1달러이며, 서명된 계약은 없습니다.`,
    },
    {
      heading: "탄소는 한 가지만",
      body:
        pool.carbonMode === "allowance"
          ? "이 풀은 배출권 절감 배분만 둡니다. 탄소크레딧은 없습니다. 배출권은 투자자에게 오지 않고, 선사가 아낀 준수 비용만 현금으로 나눕니다."
          : pool.carbonMode === "credit"
            ? "이 풀은 조건부 탄소크레딧만 둡니다. 배출권 절감 배분은 없습니다. 크레딧이 실제로 나와 팔리기 전에는 탄소 쪽 돈이 없습니다."
            : "탄소 쪽은 둘 다 없습니다. ICCT 2020은 HFO와 스크러버의 직접 CO₂가 MGO보다 4% 높다고 했습니다. 이 파일은 그 배가 스크러버를 달았는지 말하지 않습니다.",
    },
    {
      heading: "가격과 파생상품",
      body: "절감 배분이나 크레딧 매각 대금이 켜진 풀은 그 가격에 간접으로만 노출됩니다. 배출권이나 크레딧을 보유하지 않고, 옵션·선물·스왑도 없습니다.",
    },
    {
      heading: "지급이 멈추는 때",
      body: "감축 확인이 보류가 되면 그 회차의 리스료와 탄소 몫이 함께 멈춥니다. 권리는 남고, 이번 회차 지급만 보류로 바뀝니다.",
    },
    {
      heading: "이전과 KYC",
      body: "풀 증서를 다른 사람에게 넘기려면 신원을 확인하도록 시험 중입니다. 지갑 없이도 화면은 열립니다.",
    },
  ];
}

export function reportCaption(
  report: Report,
  result: AggregateResult,
  injected: boolean,
): string {
  if (result.status === "pending") {
    return `값이 ${result.publisherCount}곳뿐입니다. 중간값은 아직 정하지 않았고, 지급도 열리지 않았습니다.`;
  }
  const median = tonnes(result.median);
  const low = tonnes(result.ci95.low);
  const high = tonnes(result.ci95.high);
  if (injected && result.status === "hold") {
    return "한 값이 예상 범위 밖으로 나갔습니다. 중간값은 나머지 값으로 다시 잡았고, 이번 회차 지급은 멈춥니다.";
  }
  if (result.status === "hold") {
    return `${report.periodLabel} 중간값 ${median} tCO2, 예상 범위 ${low}–${high}. 값의 폭이 넓어 이번 회차 지급을 멈춥니다.`;
  }
  return `${report.periodLabel} 중간값 ${median} tCO2, 예상 범위 ${low}–${high}. 값들이 모여 확인이 끝났습니다.`;
}

export const PUBLISHER_LABEL = {
  onboard: "첫째 계산",
  ais: "둘째 계산",
  verifier: "셋째 계산",
  shipdata: "넷째 계산",
} as const;
