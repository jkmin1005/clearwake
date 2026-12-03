import { LEASE_APR, shipBasis } from "./basis";
import type { Observation, PublisherId } from "./oracle";

export type Equipment = "rotor" | "shore" | "ess" | "scrubber";
export type CarbonMode = "allowance" | "credit" | "none";
export type Regime = "EU ETS" | "K-ETS" | null;
export type BannerTone = "ink" | "sea" | "coast" | "harbor" | "cell" | "ash";
export type FeedKind = "verify" | "dist" | "notice";

export interface Pool {
  id: string;
  name: string;
  token: string;
  equipment: Equipment;
  equipmentLabel: string;
  summary: string;
  paragraphs: string[];
  route: string;
  shipLabel: string;
  realShip: boolean;
  imo?: string;
  carbonMode: CarbonMode;
  regime: Regime;
  allowanceSavingsT: number;
  allowanceHeld: false;
  allowanceNote: string;
  creditNote: string;
  reductionLabel: string;
  reductionSort: number;
  leaseApr: number | null;
  raisedUsd: number | null;
  priceUsd: number;
  tone: BannerTone;
  holders: number;
  fuelT: number | null;
  totalCo2T: number | null;
  etsCo2T: number | null;
  sources: { label: string; href: string }[];
}

export interface Report {
  id: string;
  poolId: string;
  period: string;
  periodLabel: string;
  observations: Observation[];
  note: string;
  publisherLabels?: Partial<Record<PublisherId, string>>;
}

export interface FeedItem {
  id: string;
  kind: FeedKind;
  title: string;
  body: string;
  date: string;
  href?: string;
  poolId?: string;
}

export interface Distribution {
  id: string;
  poolId: string;
  dateLabel: string;
  kind: "lease" | "allowance" | "credit";
  amountUsd: number;
  reportId?: string;
  note: string;
}

export interface Holding {
  poolId: string;
  tokens: number;
}

const ETS = "https://eur-lex.europa.eu/eli/dir/2023/959/2023-05-16/eng";
const THETIS = "https://mrv.emsa.europa.eu/";
const DNV = "https://www.dnv.com/expert-story/maritime-impact/more-commercial-ships-utilize-wind-technologies-to-cut-emissions/";
const NORSE_RANGE = "https://www.norsepower.com/app/uploads/2025/04/Norsepower-Brochure-91-Screen-version.pdf";
const NORSE_ESTRADEN = "https://www.norsepower.com/roro/";
const NAPA_ESTRADEN = "https://www.napa.fi/news/norsepower-and-bore-successfully-test-wind-power-technology-for-ships/";
const CARGILL = "https://www.cargill.com/2024/first-wind-powered-ocean-vessel-maiden-voyage";
const ICCT = "https://theicct.org/publication/air-emissions-and-water-pollution-discharges-from-ships-with-scrubbers/";
const GFW = "https://globalfishingwatch.org/";

const thetisSource = { label: "EMSA THETIS-MRV 2025 (v101, 2026-11-30)", href: THETIS };
const etsLaw = { label: "EU 2023/959 제3ga·제3gb조", href: ETS };

const scEts = 11599.09961;
const scTotal = 12715.7975;
const estEts = 22298.5298;
const pyxEts = 1174.69669;
const pyxTotal = 2241.5756;

export const pools: Pool[] = [
  {
    id: "sc-connector",
    name: "SC CONNECTOR",
    token: "SCC",
    equipment: "rotor",
    equipmentLabel: "로터세일",
    summary: "노르웨이 로로선. 2025년 EU MRV 배출량에 DNV가 적은 기대 감축률 25%를 적용했습니다.",
    paragraphs: [
      "SC CONNECTOR(IMO 9131993)는 Ro-ro선이고, Norsepower 로터세일을 단 배로 공개되어 있습니다. EMSA THETIS-MRV 2025 전체 보고의 연료는 3,966.25 t, 총 CO₂는 12,715.7975 t입니다.",
      "지침 2003/87/EC 보고분 11,599.09961 t는 역내·정박 100%와 역외 기항 50%를 더한 값과 같습니다. 2025년 배출의 상쇄 의무는 그 범위의 70%입니다. 2026년 배출의 100%는 이 파일에 없습니다.",
      "DNV는 이 배의 기대 감축을 25%로 적었고, 그 글은 실측 검증이 진행 중이라고 했습니다. 보고 배출량은 이미 운항 결과이므로, 추정 감축은 보고량 × 0.25 / 0.75 입니다. 2025년 상쇄분에 해당하는 추정 절감은 2,706.46 t입니다.",
    ],
    route: "2025년 EU MRV · 역내 비중이 큼",
    shipLabel: "SC CONNECTOR · IMO 9131993 · Ro-ro",
    realShip: true,
    imo: "9131993",
    carbonMode: "allowance",
    regime: "EU ETS",
    allowanceSavingsT: 2706.46,
    allowanceHeld: false,
    allowanceNote: "2025년 상쇄 의무 70%에, DNV가 기대로 적은 25%를 보고 배출량에서 되돌린 추정치입니다. 배출권은 보유하지 않습니다.",
    creditNote: "이 풀에는 크레딧이 없습니다.",
    reductionLabel: "2,706.46 t",
    reductionSort: 2706.46,
    leaseApr: LEASE_APR,
    raisedUsd: shipBasis["sc-connector"].capexUsd,
    priceUsd: 1,
    tone: "sea",
    holders: 0,
    fuelT: 3966.25,
    totalCo2T: scTotal,
    etsCo2T: scEts,
    sources: [
      thetisSource,
      etsLaw,
      { label: "DNV, SC Connector 기대 25% (검증은 진행 중이라고 적음)", href: DNV },
      { label: "Norsepower, 일반 범위 5–25%", href: NORSE_RANGE },
      { label: "Global Fishing Watch", href: GFW },
    ],
  },
  {
    id: "estraden",
    name: "ESTRADEN",
    token: "EST",
    equipment: "rotor",
    equipmentLabel: "로터세일",
    summary: "북해 로로선. NAPA가 항로에서 확인한 6.1%를 2025년 보고 배출량에 적용했습니다.",
    paragraphs: [
      "ESTRADEN(IMO 9181077)은 Bore의 Ro-ro선이고 Norsepower 로터세일이 있습니다. THETIS 2025 연료는 6,999.86 t, 총 CO₂와 지침 보고분이 모두 22,298.5298 t입니다. 역외 항차 배출은 0입니다.",
      "로터 하나일 때 NAPA·VTT 시험은 2.6%였습니다. 로터 둘인 뒤 Norsepower는 NAPA 확인값으로 그 항로에서 6.1%라고 적습니다. 2025년 한 해를 다시 검증한 숫자는 이 파일에 없습니다.",
      "6.1%를 보고 배출량에서 되돌리면 1,448.57 t이고, 2025년 상쇄 의무 70%를 곱하면 1,014.00 t입니다.",
    ],
    route: "네덜란드–영국 · 2025년 EU MRV",
    shipLabel: "ESTRADEN · IMO 9181077 · Ro-ro",
    realShip: true,
    imo: "9181077",
    carbonMode: "allowance",
    regime: "EU ETS",
    allowanceSavingsT: 1014,
    allowanceHeld: false,
    allowanceNote: "NAPA가 확인한 6.1%를 2025년 지침 보고분에 되돌리고, 그해 상쇄 의무 70%를 곱한 추정치입니다.",
    creditNote: "이 풀에는 크레딧이 없습니다.",
    reductionLabel: "1,014 t",
    reductionSort: 1014,
    leaseApr: LEASE_APR,
    raisedUsd: shipBasis.estraden.capexUsd,
    priceUsd: 1,
    tone: "ink",
    holders: 0,
    fuelT: 6999.86,
    totalCo2T: estEts,
    etsCo2T: estEts,
    sources: [
      thetisSource,
      etsLaw,
      { label: "Norsepower, NAPA 확인 6.1%", href: NORSE_ESTRADEN },
      { label: "NAPA·VTT, 로터 하나 시험 2.6%", href: NAPA_ESTRADEN },
      { label: "Global Fishing Watch", href: GFW },
    ],
  },
  {
    id: "pyxis-ocean",
    name: "PYXIS OCEAN",
    token: "PYX",
    equipment: "rotor",
    equipmentLabel: "윈드윙",
    summary: "벌크선 두 장의 WindWings. Cargill이 약 14%라고 한 평균을 2025년 보고분에 적용했습니다.",
    paragraphs: [
      "PYXIS OCEAN(IMO 9798856)은 BAR Technologies WindWings 두 장을 단 벌크선입니다. THETIS 2025 연료는 716.14 t, 총 CO₂는 2,241.5756 t, 지침 보고분은 1,174.69669 t입니다.",
      "지침 보고분은 역외로 나가거나 들어오는 배출의 50%와 정박 배출을 더한 값과 같습니다. 역내 항차 배출은 0입니다.",
      "Cargill은 처음 여섯 달 평균을 하루 연료 3 t, 약 14%라고 했습니다. 좋은 조건의 32%는 연간 평균이 아니라 그 구간의 값이라 연간 절감에는 넣지 않았습니다. 14%를 지침 보고분에서 되돌리고 2025년 70%를 곱하면 133.86 t입니다.",
    ],
    route: "2025년 EU MRV · 역외 기항 50%",
    shipLabel: "PYXIS OCEAN · IMO 9798856 · 벌크선",
    realShip: true,
    imo: "9798856",
    carbonMode: "allowance",
    regime: "EU ETS",
    allowanceSavingsT: 133.86,
    allowanceHeld: false,
    allowanceNote: "Cargill이 약 14%라고 한 평균을 2025년 지침 보고분에 되돌리고 상쇄 의무 70%를 곱한 추정치입니다.",
    creditNote: "이 풀에는 크레딧이 없습니다.",
    reductionLabel: "133.86 t",
    reductionSort: 133.86,
    leaseApr: LEASE_APR,
    raisedUsd: shipBasis["pyxis-ocean"].capexUsd,
    priceUsd: 1,
    tone: "coast",
    holders: 0,
    fuelT: 716.14,
    totalCo2T: pyxTotal,
    etsCo2T: pyxEts,
    sources: [
      thetisSource,
      etsLaw,
      { label: "Cargill, 평균 약 14% · 하루 3 t", href: CARGILL },
      { label: "Global Fishing Watch", href: GFW },
    ],
  },
  {
    id: "zhou-shan",
    name: "SEA ZHOUSHAN",
    token: "ZHOU",
    equipment: "rotor",
    equipmentLabel: "로터세일",
    summary: "브라질–중국 벌크선. 공개된 연간 감축 범위만 있고, EU 보고분은 없습니다.",
    paragraphs: [
      "SEA ZHOUSHAN(IMO 9844112)은 로터세일을 단 벌크선이고 브라질과 중국을 오갑니다. THETIS-MRV 2025 전체·부분 시트에 이 IMO는 없습니다.",
      "Norsepower·Vale·DNV가 공개한 연간 감축 범위는 2,550–3,400 tCO2입니다. 그 사이 값은 만들지 않았습니다.",
      "EU ETS와 K-ETS 밖이라 절감액은 0입니다. 배출권은 보유하지 않습니다.",
    ],
    route: "브라질–중국 · EU MRV 대상 아님",
    shipLabel: "SEA ZHOUSHAN · IMO 9844112",
    realShip: true,
    imo: "9844112",
    carbonMode: "allowance",
    regime: null,
    allowanceSavingsT: 0,
    allowanceHeld: false,
    allowanceNote: "브라질–중국은 EU ETS 밖입니다. 경매가가 있어도 절감액은 0입니다.",
    creditNote: "이 풀에는 크레딧이 없습니다.",
    reductionLabel: "2,550–3,400 t",
    reductionSort: 3400,
    leaseApr: null,
    raisedUsd: null,
    priceUsd: 1,
    tone: "harbor",
    holders: 0,
    fuelT: null,
    totalCo2T: null,
    etsCo2T: null,
    sources: [
      thetisSource,
      { label: "DNV, 로터 다섯 기의 벌크선 기대 약 8%", href: DNV },
      { label: "Global Fishing Watch", href: GFW },
    ],
  },
  {
    id: "canopee",
    name: "CANOPEE",
    token: "CAN",
    equipment: "rotor",
    equipmentLabel: "OceanWings",
    summary: "Ariane 부품을 나르는 로로선. 날개 네 장의 하루 연료 절감만 공개되어 연간으로 늘리지 않았습니다.",
    paragraphs: [
      "CANOPEE(IMO 9924120)는 OceanWings 네 장을 단 Ro-ro선입니다. THETIS 2025 연료는 3,378.6 t, 총 CO₂는 10,831.7916 t, 지침 보고분은 5,527.68902 t입니다.",
      "OceanWings는 보통 운항에서 날개마다 하루 1.3 t, 네 장 합계 하루 5.2 t의 연료를 아낀다고 2025년 6월에 적었습니다. 그 해의 운항 일수는 이 파일에 없어 365를 곱하지 않았습니다.",
      "연간 절감 톤수와 유로 절감액은 만들지 않았습니다.",
    ],
    route: "유럽–프랑스령 기아나 · 2025년 EU MRV",
    shipLabel: "CANOPEE · IMO 9924120 · Ro-ro",
    realShip: true,
    imo: "9924120",
    carbonMode: "allowance",
    regime: "EU ETS",
    allowanceSavingsT: 0,
    allowanceHeld: false,
    allowanceNote: "하루 연료 절감은 공개되어 있으나 연간 운항 일수가 없어 상쇄 톤수를 만들지 않았습니다. 절감액은 0으로 둡니다.",
    creditNote: "이 풀에는 크레딧이 없습니다.",
    reductionLabel: "하루 5.2 t 연료",
    reductionSort: 5.2,
    leaseApr: null,
    raisedUsd: null,
    priceUsd: 1,
    tone: "cell",
    holders: 0,
    fuelT: 3378.6,
    totalCo2T: 10831.7916,
    etsCo2T: 5527.68902,
    sources: [
      thetisSource,
      { label: "OceanWings, 2025-06-20 운항 결과", href: "https://www.oceanwings.com/news/two-years-four-oceanwings-one-clear-result-wind-propulsion-delivers" },
    ],
  },
  {
    id: "scrubber",
    name: "WINDSOR KNUTSEN",
    token: "WKN",
    equipment: "scrubber",
    equipmentLabel: "스크러버 비교",
    summary: "유조선의 2025년 보고 배출량에, ICCT의 스크러버 CO₂ 차이를 가정으로만 올립니다.",
    paragraphs: [
      "WINDSOR KNUTSEN(IMO 9316115)은 유조선입니다. THETIS 2025 총 CO₂는 6,639.9822 t, 지침 보고분은 3,319.9911 t입니다. 스크러버를 달았는지는 이 파일에 없습니다.",
      "ICCT 2020은 HFO와 스크러버의 직접 CO₂가 MGO보다 4% 높다고 했습니다. 이 배의 총 CO₂에 4%를 곱하면 265.60 t입니다. 이 배는 스크러버선이라고 단정하지 않습니다.",
      "비교 풀은 절감 배분도 크레딧도 열지 않습니다. SOx가 줄어도 CO₂ 몫은 만들지 않습니다.",
    ],
    route: "2025년 EU MRV · 유조선",
    shipLabel: "WINDSOR KNUTSEN · IMO 9316115 · 유조선",
    realShip: true,
    imo: "9316115",
    carbonMode: "none",
    regime: null,
    allowanceSavingsT: 0,
    allowanceHeld: false,
    allowanceNote: "절감 배분을 켜지 않습니다.",
    creditNote: "탄소 청구가 없습니다. 아래 4%는 이 배가 스크러버를 달았다는 뜻이 아닙니다.",
    reductionLabel: "비교 +265.60 t",
    reductionSort: 265.6,
    leaseApr: null,
    raisedUsd: null,
    priceUsd: 1,
    tone: "ash",
    holders: 0,
    fuelT: 2132.3,
    totalCo2T: 6639.9822,
    etsCo2T: 3319.9911,
    sources: [
      thetisSource,
      { label: "ICCT 2020, 직접 CO₂ 4% 높음", href: ICCT },
    ],
  },
];

export const reports: Report[] = [
  {
    id: "sc-2025",
    poolId: "sc-connector",
    period: "2025",
    periodLabel: "2025년 연간",
    observations: [
      { publisher: "onboard", value: 3866.4 },
      { publisher: "ais", value: 610.5 },
      { publisher: "verifier", value: 4238.6 },
      { publisher: "shipdata", value: 2706.5 },
    ],
    publisherLabels: {
      onboard: "DNV 기대 25% · 유럽 보고 배출",
      ais: "제조사 하한 5% · 유럽 보고 배출",
      verifier: "DNV 기대 25% · 한 해 총 배출",
      shipdata: "2025년에 내야 하는 70%",
    },
    note: "네 값은 서로 다른 공개 비율을 2025년 보고 배출량에 되돌린 것입니다. 센서 계측이 아닙니다. 폭이 넓으면 보류가 맞습니다.",
  },
  {
    id: "est-2025",
    poolId: "estraden",
    period: "2025",
    periodLabel: "2025년 연간",
    observations: [
      { publisher: "onboard", value: 1448.6 },
      { publisher: "ais", value: 595.2 },
      { publisher: "shipdata", value: 1014 },
    ],
    publisherLabels: {
      onboard: "확인된 6.1% · 유럽 보고 배출",
      ais: "로터 하나였을 때 2.6%",
      shipdata: "2025년에 내야 하는 70%",
    },
    note: "6.1%는 로터 둘의 항로 확인값이고, 2.6%는 로터 하나였을 때의 시험입니다. 2025년 재검증은 아닙니다.",
  },
  {
    id: "est-202612",
    poolId: "estraden",
    period: "2026-12",
    periodLabel: "2026년 12월",
    observations: [
      { publisher: "onboard", value: 1014 },
      { publisher: "ais", value: 1014 },
      { publisher: "verifier", value: 1014 },
      { publisher: "shipdata", value: 1014 },
    ],
    publisherLabels: {
      onboard: "공개된 1,014톤",
      ais: "공개된 1,014톤",
      verifier: "공개된 1,014톤",
      shipdata: "공개된 1,014톤",
    },
    note: "이번 달 나눔만, 이미 공개된 1,014톤을 네 계산이 같이 적었습니다. 연간 세 계산은 그대로 서로 달라 보류입니다. 한 값으로 맞춘 것은 나눔 시연을 위한 가정입니다.",
  },
  {
    id: "pyx-2025",
    poolId: "pyxis-ocean",
    period: "2025",
    periodLabel: "2025년 연간",
    observations: [
      { publisher: "onboard", value: 191.2 },
      { publisher: "verifier", value: 364.9 },
      { publisher: "shipdata", value: 133.9 },
    ],
    publisherLabels: {
      onboard: "평균 약 14% · 유럽 보고 배출",
      verifier: "평균 약 14% · 한 해 총 배출",
      shipdata: "2025년에 내야 하는 70%",
    },
    note: "Cargill이 약 14%라고 한 평균만 썼습니다. 좋은 조건의 32%는 연간 값으로 넣지 않았습니다.",
  },
  {
    id: "zhou-2025",
    poolId: "zhou-shan",
    period: "2025",
    periodLabel: "공개 연간 범위",
    observations: [
      { publisher: "onboard", value: 2550 },
      { publisher: "verifier", value: 3400 },
    ],
    publisherLabels: {
      onboard: "공개 범위 하한",
      verifier: "공개 범위 상한",
    },
    note: "2,550 t와 3,400 t만 공개되어 있습니다. 가운데 값은 만들지 않아 출처가 둘이고 보고는 닫히지 않습니다.",
  },
];

export const feed: FeedItem[] = [
  {
    id: "f1",
    kind: "verify",
    title: "SC CONNECTOR 2025",
    body: "THETIS 총 CO₂ 12,715.7975 t. DNV 기대 25%를 되돌린 2025년 상쇄분은 2,706.46 t입니다.",
    date: "2026-11-30",
    href: "/oracle/sc-2025",
    poolId: "sc-connector",
  },
  {
    id: "f2",
    kind: "notice",
    title: "ESTRADEN 6.1%",
    body: "NAPA가 항로에서 확인한 6.1%입니다. 2025년 상쇄분 추정은 1,014 t입니다.",
    date: "2026-11-30",
    href: "/oracle/est-2025",
    poolId: "estraden",
  },
  {
    id: "f3",
    kind: "notice",
    title: "PYXIS OCEAN",
    body: "Cargill 평균 약 14%. 2025년 상쇄분 추정은 133.86 t입니다. 32%는 연간에 넣지 않았습니다.",
    date: "2026-11-30",
    href: "/pools/pyxis-ocean",
    poolId: "pyxis-ocean",
  },
  {
    id: "f4",
    kind: "notice",
    title: "SEA ZHOUSHAN",
    body: "THETIS 2025에 없습니다. 공개 범위는 2,550–3,400 t이고 EU 절감액은 0입니다.",
    date: "2026-11-30",
    href: "/pools/zhou-shan",
    poolId: "zhou-shan",
  },
];

export const distributions: Distribution[] = [];

export const holdings: Holding[] = [];

export const featuredPoolIds = ["sc-connector", "estraden", "pyxis-ocean"];


export function getPool(id: string): Pool | undefined {
  return pools.find((pool) => pool.id === id);
}

export function getReport(id: string): Report | undefined {
  return reports.find((report) => report.id === id);
}

export function reportsForPool(poolId: string): Report[] {
  return reports.filter((report) => report.poolId === poolId);
}

export const equipmentFilters: { id: Equipment | "all"; label: string }[] = [
  { id: "all", label: "모든 설비" },
  { id: "rotor", label: "로터세일" },
  { id: "shore", label: "육상전원" },
  { id: "ess", label: "ESS" },
  { id: "scrubber", label: "스크러버" },
];

export const modeFilters: { id: CarbonMode | "all"; label: string }[] = [
  { id: "all", label: "모든 구조" },
  { id: "allowance", label: "절감 배분" },
  { id: "credit", label: "조건부 크레딧" },
  { id: "none", label: "리스만" },
];

export const DEMO_ADDRESS = "7cWk3pQe9sLr2N4aVm8eT1uB4a";
