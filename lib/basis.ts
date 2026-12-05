/** Researched lease, capex, unit and fee. Figures are copied from the cited pages. */

export const EURIBOR_3M = 0.02783;
export const EURIBOR_AS_OF = "2026-12-01";
export const SHIP_SPREAD = 0.0125;
export const LEASE_APR = 0.04033;
export const EUR_USD = 1.0907;
export const EUR_USD_AS_OF = "2026-12-01";
export const VLSFO_USD_PER_T = 830.5;
export const VLSFO_AS_OF = "2026-12-01";
export const TOKEN_FACE_USD = 1;
export const PLATFORM_FEE = 0.003;

export const rateSources = [
  {
    label: "유럽 은행 간 3개월 금리 2.783% (2026-12-01)",
    href: "https://www.euribor-rates.eu/en/current-euribor-rates/2/euribor-rate-3-months/",
  },
  {
    label: "같은 날 2.783%, 유럽중앙은행 통계를 옮긴 금리 게시판",
    href: "https://euribor-rates.info/it/tasso-euribor/euribor-3-mesi/",
  },
  {
    label: "소시에테제네랄, 상위 선사 가산금리 1.00–1.50%p (2026-02-02)",
    href: "https://www.societegenerale.asia/en/newsroom/press-releases/press-releases-details/news/why-ship-finance-will-keep-steaming-ahead-in-2026/",
  },
  {
    label: "르 마랭 기고, 우량 선사 약 SOFR+1.50%p (2026-11-27)",
    href: "https://lemarin.ouest-france.fr/shipping/tribune-financer-la-flotte-de-demain-etat-des-lieux-de-loffre-de-financement-7d06ff60-ea48-11f1-8e4e-f44a9b15a834",
  },
] as const;

export const fxSources = [
  {
    label: "유럽중앙은행 기준환율 1유로 = 1.0907달러 (2026-12-01)",
    href: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html",
  },
] as const;

export const fuelSources = [
  {
    label: "Ship & Bunker, 싱가포르 VLSFO 830.50달러/t (2026-12-01)",
    href: "https://shipandbunker.com/prices/sg-singapore",
  },
  {
    label: "같은 날 20개 항구 평균 816.50달러/t (같은 게시판, 독립 기관은 아님)",
    href: "https://shipandbunker.com/prices",
  },
] as const;

export const feeSources = [
  {
    label: "블랙록 BUIDL, 운용보수 0.20%p(앱토스) · 0.50%p(아비트럼)",
    href: "https://securitize.io/blackrock/buidl",
  },
  {
    label: "프랭클린 BENJI, 순비용 0.15% · 총비용 0.19% (2026-11-30)",
    href: "https://www.franklintempleton.com/investments/options/money-market-funds/products/29386/SINGLCLASS/franklin-on-chain-u-s-government-money-fund/FOBXX",
  },
  {
    label: "카사, 거래 수수료 0.22% (부가세 포함)",
    href: "https://brand.kasa.co.kr/event/bank-connect?status=in_progress",
  },
  {
    label: "금융위 인용, 조각투자 거래 수수료 부동산 0.2% · 음원 0.8%",
    href: "https://www.dataeconomy.co.kr/news/articleView.html?idxno=40070",
  },
] as const;

export const unitSources = [
  {
    label: "프랭클린 BENJI, 좌당 1달러를 목표로 하는 펀드",
    href: "https://www.franklintempleton.com/investments/options/money-market-funds/products/29386/SINGLCLASS/franklin-on-chain-u-s-government-money-fund/FOBXX",
  },
  {
    label: "블랙록 BUIDL, 좌당 1달러 유동성 펀드",
    href: "https://securitize.io/blackrock/buidl",
  },
] as const;

export type ShipBasis = {
  device: string;
  range: string;
  point: string;
  capexEur: number | null;
  capexUsd: number;
  fuelReportedT: number;
  rate: number;
  allowanceT: number;
  sources: { label: string; href: string }[];
};

export const shipBasis: Record<string, ShipBasis> = {
  estraden: {
    device: "로터 세일 2기 (18m)",
    range: "로터 한 세트 100만–200만 유로",
    point: "공개 설치비 구간의 중간값 150만 유로 적용 (개별 계약서 비공개)",
    capexEur: 1_500_000,
    capexUsd: Math.round(1_500_000 * EUR_USD),
    fuelReportedT: 6999.86,
    rate: 0.061,
    allowanceT: 1014,
    sources: [
      {
        label: "유럽연합 CORDIS, 노르스파워 대표 인터뷰. 통상 2–3기 한 세트 100만–200만 유로 (2019)",
        href: "https://cordis.europa.eu/article/id/293961-mechanical-sails-can-help-decarbonise-the-oceans",
      },
      {
        label: "도이칠란트풍크, 같은 대표. 로터 한 세트 100만–200만 유로 (2018)",
        href: "https://www.deutschlandfunk.de/tolle-idee-was-wurde-daraus-saeulen-statt-segel-als-100.html",
      },
    ],
  },
  "sc-connector": {
    device: "접히는 로터 세일 2기 (35m)",
    range: "노르스파워가 말한 평균 설치 200만 유로. 카길은 로터·고정 돛 1기당 100만–150만 달러",
    point: "제조사 공개 평균 설치비 200만 유로 적용 (개별 계약서 비공개)",
    capexEur: 2_000_000,
    capexUsd: Math.round(2_000_000 * EUR_USD),
    fuelReportedT: 3966.25,
    rate: 0.25,
    allowanceT: 2706.46,
    sources: [
      {
        label: "노르스파워 대표 발표 자료, 평균 설치 200만 유로 (2022-05-10)",
        href: "https://rgo.dk/wp-content/uploads/3_Norsepower-Copenhagen-2022-05-10-Riski.pdf",
      },
      {
        label: "아거스, 카길 인용. 로터와 고정 돛은 1기당 100만–150만 달러 (2023-09-05)",
        href: "https://www.argusmedia.com/en/news-and-insights/latest-market-news/2486006-rigid-sail-kamsarmax-makes-its-first-voyage-to-brazil",
      },
    ],
  },
  "pyxis-ocean": {
    device: "윈드윙 2기",
    range: "1기당 100만–150만 달러",
    point: "두 기이므로 구간의 한가운데 125만 달러 × 2 = 250만 달러.",
    capexEur: null,
    capexUsd: 2_500_000,
    fuelReportedT: 716.14,
    rate: 0.14,
    allowanceT: 133.86,
    sources: [
      {
        label: "아거스, 카길 해양운송 사장 얀 딜레만. 1기 100만–150만 달러 (2023-09-05)",
        href: "https://www.argusmedia.com/en/news-and-insights/latest-market-news/2486006-rigid-sail-kamsarmax-makes-its-first-voyage-to-brazil",
      },
    ],
  },
};

/** Ship-side shore-power retrofit for HMM NURI. Not part of shipBasis or programRaiseUsd. */
export const AMP_CAPEX_EUR = 1_000_000;
export const AMP_EUR_USD = 1.0801;
export const AMP_EUR_USD_AS_OF = "2026-12-04";
export const AMP_RAISE_USD = Math.round(AMP_CAPEX_EUR * AMP_EUR_USD);

export const ampSources = [
  {
    label: "DNV, Shore Power in Shipping (2026). 15,000 TEU 아시아–유럽 컨테이너선 개조비 100만 유로",
    href: "https://maritimecyprus.com/wp-content/uploads/2026/08/Shore_Power_White_Paper_c.pdf",
  },
  {
    label: "유럽중앙은행 기준환율 1유로 = 1.0801달러 (2026-12-04, Frankfurter)",
    href: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html",
  },
] as const;

export const financedIds = Object.keys(shipBasis);

export function monthlyLeaseBase(raiseUsd: number): bigint {
  const base = BigInt(Math.round(raiseUsd * 1_000_000));
  return (base * BigInt(4033)) / BigInt(100_000) / BigInt(12);
}

export function carbonMonthBase(allowanceT: number, euaEur: number, eurUsd = EUR_USD): bigint {
  const usd = allowanceT * euaEur * eurUsd / 12;
  return BigInt(Math.round(usd * 1_000_000));
}

export function programRaiseUsd(): number {
  return financedIds.reduce((sum, id) => sum + shipBasis[id].capexUsd, 0);
}

export type Cover = {
  fuelSavedT: number;
  fuelUsd: number;
  etsUsd: number | null;
  leaseUsd: number;
  benefitUsd: number | null;
  ratio: number | null;
  paybackYears: number | null;
};

export function cover(id: string, euaEur: number | null, eurUsd = EUR_USD): Cover | null {
  const row = shipBasis[id];
  if (!row) return null;
  const fuelSavedT = (row.fuelReportedT * row.rate) / (1 - row.rate);
  const fuelUsd = fuelSavedT * VLSFO_USD_PER_T;
  const etsUsd = euaEur === null ? null : row.allowanceT * euaEur * eurUsd;
  const leaseUsd = row.capexUsd * LEASE_APR;
  const benefitUsd = etsUsd === null ? null : fuelUsd + etsUsd;
  const ratio = benefitUsd === null || leaseUsd === 0 ? null : benefitUsd / leaseUsd;
  const paybackYears = benefitUsd === null || benefitUsd <= 0 ? null : row.capexUsd / benefitUsd;
  return { fuelSavedT, fuelUsd, etsUsd, leaseUsd, benefitUsd, ratio, paybackYears };
}
