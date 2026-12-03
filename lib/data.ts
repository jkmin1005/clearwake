import { LEASE_APR, shipBasis } from "./basis";
import { getMrvDataset, getMrvSynthesis } from "./mrv/load";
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
  synthesized?: boolean;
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
const ERA5 = "https://open-meteo.com/en/docs/historical-weather-api";

const thetisSource = { label: "유럽 해사청 배출 공식 보고 (EMSA THETIS-MRV 2025)", href: THETIS };
const etsLaw = { label: "EU 해운 배출권 지침 (2023/959)", href: ETS };
const era5Source = { label: "유럽중기예보센터 해상 기상 관측 (Open-Meteo ERA5)", href: ERA5 };

const scEts = 11599.09961;
const scTotal = 12715.7975;
const estEts = 22298.5298;
const pyxEts = 1174.69669;
const pyxTotal = 2241.5756;

const canopee2025 = getMrvSynthesis("can-2025");
const canopeeAllowanceT = canopee2025
  ? Math.round(
      (([...canopee2025.publishers.map((p) => p.value)].sort((a, b) => a - b)[1] +
        [...canopee2025.publishers.map((p) => p.value)].sort((a, b) => a - b)[2]) /
        2) *
        10,
    ) / 10
  : 1110.4;

export const pools: Pool[] = [
  {
    id: "sc-connector",
    name: "SC CONNECTOR",
    token: "SCC",
    equipment: "rotor",
    equipmentLabel: "로터세일",
    summary: "노르웨이 연안 로로선. 2025년 유럽 배출 공식 보고, 위성 입출항 항적, 북해 해상 기상 데이터를 결합해 감축량을 교차 검증했습니다.",
    paragraphs: [
      "SC CONNECTOR(IMO 9131993)는 Norsepower 35m 로터세일 2기를 장착한 노르웨이 로로선입니다. 2025년 유럽 해사청 공식 보고 기준 연료 사용량은 3,966.25 t, 총 이산화탄소 배출량은 12,715.80 t입니다.",
      "유럽 배출권(EU ETS) 적용 대상 배출량 11,599.10 t(전체의 91.2%)은 위성 입출항 항적으로 산출한 유럽 역내 운항 비중(89.7%)과 거의 일치합니다. 상쇄 의무 비율은 2025년 70%, 2026년 100%입니다.",
      "배출 공식 보고·위성 항적·북해 일별 풍속·동종 선박 원단위 4개 독립 데이터로 교차 검증한 결과, 2025년 상쇄분 기준 절감량은 2,706.46 t, 2026년 누적(1–11월) 검증 중앙값은 4,234.1 t(±3.6%)입니다.",
    ],
    route: "북해 · 노르웨이–유럽 연안",
    shipLabel: "SC CONNECTOR · IMO 9131993 · 로로선",
    realShip: true,
    imo: "9131993",
    carbonMode: "allowance",
    regime: "EU ETS",
    allowanceSavingsT: 2706.46,
    allowanceHeld: false,
    allowanceNote: "2025년 유럽 배출권 상쇄 의무(70%) 기준 추정치이며, 4개 독립 공개 데이터로 교차 검증합니다. 투자자는 배출권을 직접 보유하지 않습니다.",
    creditNote: "이 풀은 탄소크레딧을 발행하지 않습니다.",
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
      { label: "DNV 선급, SC Connector 기대 감축률 25%", href: DNV },
      { label: "Norsepower 로터세일 일반 감축 범위 5–25%", href: NORSE_RANGE },
      { label: "Global Fishing Watch 위성 항적 데이터", href: GFW },
      era5Source,
    ],
  },
  {
    id: "estraden",
    name: "ESTRADEN",
    token: "EST",
    equipment: "rotor",
    equipmentLabel: "로터세일",
    summary: "유럽 역내 운항 로로선. 선급 실측 감축률(6.1%)과 위성 항적·해상 풍속 데이터를 대조해 감축량을 교차 검증했습니다.",
    paragraphs: [
      "ESTRADEN(IMO 9181077)은 Norsepower 18m 로터세일 2기를 장착한 핀란드 선적 로로선입니다. 2025년 유럽 공식 보고 연료량은 6,999.86 t이며, 총 배출량과 EU ETS 적용 배출량이 모두 22,298.53 t(100%)으로 위성 입출항 분석(유럽 역내 100%)과 정확히 일치합니다.",
      "실측 확인된 6.1% 감축률을 적용한 2025년 상쇄분은 1,014.00 t이며, 4개 독립 출처의 2025년 교차 검증 중앙값은 960.3 t(신뢰구간 ±14.6%)으로 정상 통과했습니다.",
      "2026년(1–11월)은 운항 속력 하락(16.3 kn → 13.7 kn)과 항로 변동으로 출처 간 편차(±19.2%)가 확대되어, 이상 징후 감지 규칙에 따라 배분이 자동 보류됩니다.",
    ],
    route: "유럽 역내 (지중해 · 북해)",
    shipLabel: "ESTRADEN · IMO 9181077 · 로로선",
    realShip: true,
    imo: "9181077",
    carbonMode: "allowance",
    regime: "EU ETS",
    allowanceSavingsT: 1014,
    allowanceHeld: false,
    allowanceNote: "실측 감축률(6.1%)과 4개 독립 공개 데이터(배출 보고·위성 항적·해상 기상·동종 선박)로 교차 검증합니다.",
    creditNote: "이 풀은 탄소크레딧을 발행하지 않습니다.",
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
      { label: "Norsepower · NAPA 항로 실측 감축 6.1%", href: NORSE_ESTRADEN },
      { label: "NAPA · VTT 1기 시험 결과 2.6%", href: NAPA_ESTRADEN },
      { label: "Global Fishing Watch 위성 항적 데이터", href: GFW },
      era5Source,
    ],
  },
  {
    id: "pyxis-ocean",
    name: "PYXIS OCEAN",
    token: "PYX",
    equipment: "rotor",
    equipmentLabel: "윈드윙",
    summary: "대형 풍력 날개(WindWings) 2기를 장착한 원양 벌크선. 유럽 배출 보고와 위성 항적·해상 기상 데이터를 결합해 검증했습니다.",
    paragraphs: [
      "PYXIS OCEAN(IMO 9798856)은 BAR Technologies의 대형 고정 날개(WindWings) 2기를 장착한 벌크선입니다. 2025년 유럽 공식 보고 연료량은 716.14 t, 총 배출량은 2,241.58 t, EU ETS 적용분은 1,174.70 t입니다.",
      "위성 입출항 항적에서도 연간 전체 항해 51,983 해리 중 유럽 관련 항차가 역외 기항 50% 비중으로 확인되어 공식 보고 구조와 일치합니다.",
      "선사 공개 평균 감축률(약 14%)을 포함한 4개 독립 출처의 2025년 검증 중앙값은 136.6 t(±11.5%, 검증 완료)이며, 2026년은 유럽 구간 풍속 저하를 기상 모델이 감지해 자동 보류되었습니다.",
    ],
    route: "글로벌 원양 · 유럽 역외 기항 50%",
    shipLabel: "PYXIS OCEAN · IMO 9798856 · 벌크선",
    realShip: true,
    imo: "9798856",
    carbonMode: "allowance",
    regime: "EU ETS",
    allowanceSavingsT: 133.86,
    allowanceHeld: false,
    allowanceNote: "Cargill 공개 평균 감축률(14%)과 4개 독립 공개 데이터로 교차 검증합니다.",
    creditNote: "이 풀은 탄소크레딧을 발행하지 않습니다.",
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
      { label: "Cargill 운항 결과 (평균 약 14% · 일 3 t 절감)", href: CARGILL },
      { label: "Global Fishing Watch 위성 항적 데이터", href: GFW },
      era5Source,
    ],
  },
  {
    id: "zhou-shan",
    name: "SEA ZHOUSHAN",
    token: "ZHOU",
    equipment: "rotor",
    equipmentLabel: "로터세일",
    summary: "브라질–중국 항로 대형 벌크선. 위성 항적(연 280일 운항)과 해상 풍력 데이터로 감축량을 검증했으며, EU ETS 비적용 항로라 배출권 절감액은 0원입니다.",
    paragraphs: [
      "SEA ZHOUSHAN(IMO 9844112)은 로터세일 5기를 장착한 32.5만 톤급 대형 벌크선으로 브라질과 중국을 오갑니다. 유럽 기항이 없어 EU 공식 보고 대상에서 제외되며, 위성 입출항 분석에서도 유럽 기항 0건이 확인됩니다.",
      "실제 위성 항적(2025년 해상 운항 280.3일 · 69,357 해리)과 희망봉·인도양 해상 풍속 데이터를 결합한 4개 출처 검증 중앙값은 3,064.3 t(±5.3%)으로, 제조사·선급 공개 범위(2,550–3,400 t) 안에 정확히 수렴합니다.",
      "유럽 및 한국 배출권거래제 적용 항로 밖이므로 배출권 절감 배분액은 0으로 산정됩니다.",
    ],
    route: "브라질–중국 원양 (EU ETS 비적용)",
    shipLabel: "SEA ZHOUSHAN · IMO 9844112 · 대형 벌크선",
    realShip: true,
    imo: "9844112",
    carbonMode: "allowance",
    regime: null,
    allowanceSavingsT: 0,
    allowanceHeld: false,
    allowanceNote: "브라질–중국 항로는 EU ETS 비적용 구간이므로 배출권 경매가와 무관하게 절감 배분액은 0입니다.",
    creditNote: "이 풀은 탄소크레딧을 발행하지 않습니다.",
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
      { label: "DNV 선급, 로터 5기 벌크선 기대 감축 약 8%", href: DNV },
      { label: "Global Fishing Watch 위성 항적 데이터", href: GFW },
      era5Source,
    ],
  },
  {
    id: "canopee",
    name: "CANOPEE",
    token: "CAN",
    equipment: "rotor",
    equipmentLabel: "OceanWings",
    summary: "유럽–프랑스령 기아나 정기 로로선. 실제 해상 운항일(연 175.7일)과 대서양 무역풍 기상 데이터를 결합해 연간 감축량을 산출했습니다.",
    paragraphs: [
      "CANOPEE(IMO 9924120)는 Ariane 로켓 부품을 수송하는 OceanWings 4기 장착 로로선입니다. 2025년 유럽 공식 보고 연료량은 3,378.6 t, 총 배출량은 10,831.79 t, EU ETS 적용분은 5,527.69 t(51.0%)입니다.",
      "제조사가 공개한 일 평균 연료 절감량(5.2 t/일)에 위성 입출항 45건에서 도출한 실제 해상 운항일(175.7일 · 63,254 해리)을 결합해 연간 감축량을 정밀 산출했습니다.",
      "배출 보고·위성 항적·북대서양 무역풍 기상·동종 선박 4개 출처의 2025년 검증 중앙값은 EU ETS 상쇄분 기준 1,110.4 t(±13.7%, 검증 완료)입니다.",
    ],
    route: "유럽–프랑스령 기아나 (대서양)",
    shipLabel: "CANOPEE · IMO 9924120 · 로로선",
    realShip: true,
    imo: "9924120",
    carbonMode: "allowance",
    regime: "EU ETS",
    allowanceSavingsT: canopeeAllowanceT,
    allowanceHeld: false,
    allowanceNote: `위성 실운항일(175.7일)과 일 5.2 t 절감 실적, 대서양 기상 데이터를 교차 검증한 2025년 상쇄분 추정치(${canopeeAllowanceT.toLocaleString("en-US")} t)입니다.`,
    creditNote: "이 풀은 탄소크레딧을 발행하지 않습니다.",
    reductionLabel: `${canopeeAllowanceT.toLocaleString("en-US")} t`,
    reductionSort: canopeeAllowanceT,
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
      etsLaw,
      { label: "OceanWings 2025년 운항 성과 (일 5.2 t 연료 절감)", href: "https://www.oceanwings.com/news/two-years-four-oceanwings-one-clear-result-wind-propulsion-delivers" },
      { label: "Global Fishing Watch 위성 항적 데이터", href: GFW },
      era5Source,
    ],
  },
  {
    id: "busan-amp",
    name: "HMM NURI · 부산항 AMP",
    token: "BAMP",
    equipment: "shore",
    equipmentLabel: "육상전원",
    summary: "부산신항 정기 기항 16,000 TEU급 국적선 HMM NURI. 실제 한국항 정박 시간과 국내 전력 배출 기준·부산 기상 데이터를 결합해 육상전원 감축량을 검증했습니다.",
    paragraphs: [
      "HMM NURI(IMO 9869162, 152,003 GT, 전장 365.2 m)는 부산신항에 정기 기항하는 한국 선사의 16,000 TEU급 주력 컨테이너선입니다. 위성 입출항 실데이터 기준 2025년 한국항 정박 108.2시간(부산 3회), 2026년 1–11월 한국항 정박 526.6시간(13회, 부산 7회·346.2시간)이 확인됩니다.",
      "항만 접안 중 선박 디젤 발전기 대신 부산항 육상전원공급설비(AMP)를 연결하면, 국내 국가 전력 배출계수(0.4594 tCO₂/MWh) 대비 MWh당 약 0.23 tCO₂의 순배출이 줄어듭니다.",
      "선박 정박 부하·위성 정박시간·부산 기온 기반 냉동/공조 보정·부산항만공사(BPA) 실증 기준 4개 출처의 2026년 누적 검증 중앙값은 319.7 t(±2.2%, 검증 완료)입니다. 국내 K-ETS 시세는 임의 추정치를 붙이지 않고 조건부 크레딧 구조로만 운용합니다.",
    ],
    route: "부산신항 · 국내 주요 항만 육상전원",
    shipLabel: "HMM NURI · IMO 9869162 · 16,000 TEU 컨테이너선",
    realShip: true,
    imo: "9869162",
    carbonMode: "credit",
    regime: "K-ETS",
    allowanceSavingsT: 0,
    allowanceHeld: false,
    allowanceNote: "이 풀은 배출권 절감 배분이 아닌 조건부 탄소크레딧 구조이며, 국내 K-ETS 단가는 임의로 표시하지 않습니다.",
    creditNote: "부산항 육상전원 순감축량이 외부 검증을 거쳐 크레딧으로 매각될 때만 대금을 현금 배분합니다. 크레딧 자체는 보유하지 않습니다.",
    reductionLabel: "319.7 t (2026 누적)",
    reductionSort: 319.7,
    leaseApr: null,
    raisedUsd: null,
    priceUsd: 1,
    tone: "harbor",
    holders: 0,
    fuelT: null,
    totalCo2T: null,
    etsCo2T: null,
    sources: [
      { label: "Global Fishing Watch 위성 입출항 기록 (HMM NURI)", href: GFW },
      { label: "부산 일별 기온 기상 관측 (Open-Meteo ERA5)", href: ERA5 },
      { label: "온실가스종합정보센터(GIR) 국가 전력배출계수", href: "https://www.gir.go.kr/" },
      { label: "부산항만공사(BPA) 친환경 항만·육상전원 안내", href: "https://www.busanpa.com/" },
    ],
  },
  {
    id: "scrubber",
    name: "WINDSOR KNUTSEN",
    token: "WKN",
    equipment: "scrubber",
    equipmentLabel: "스크러버 비교",
    summary: "황산화물 세정장치(스크러버)는 이산화탄소를 줄이지 못한다는 점을 보여주기 위한 비교 기준 풀입니다.",
    paragraphs: [
      "WINDSOR KNUTSEN(IMO 9316115)은 2025년 유럽 공식 보고 총 배출량 6,639.98 t, EU ETS 적용분 3,319.99 t이 기록된 유조선입니다.",
      "국제청정교통위원회(ICCT) 연구에 따르면 중유와 스크러버 조합은 경유 대비 직접 이산화탄소 배출이 약 4%(+265.60 t) 높을 수 있습니다.",
      "따라서 Clearwake는 황산화물 저감 설비에 탄소 절감 배분이나 크레딧 수익을 부여하지 않으며, 비교 기준으로만 제공합니다.",
    ],
    route: "유럽 항로 · 유조선 비교 기준",
    shipLabel: "WINDSOR KNUTSEN · IMO 9316115 · 유조선",
    realShip: true,
    imo: "9316115",
    carbonMode: "none",
    regime: null,
    allowanceSavingsT: 0,
    allowanceHeld: false,
    allowanceNote: "이 비교 풀에는 탄소 절감 배분이 적용되지 않습니다.",
    creditNote: "탄소 감축 청구권이 없으며, +4% 수치는 스크러버 방식의 CO₂ 한계를 설명하기 위한 연구 비교값입니다.",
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
      { label: "ICCT 연구, 스크러버 직접 CO₂ 배출 약 4% 증가", href: ICCT },
      { label: "Global Fishing Watch 위성 항적 데이터", href: GFW },
    ],
  },
];

function cleanMethodLabel(mode: "wind" | "shore", pub: PublisherId): string {
  if (mode === "shore") {
    return {
      onboard: "정박 보조연료 · 전력 기준",
      ais: "위성 정박시간 · 선박 부하",
      verifier: "부산 기온 · 냉동/공조 모델",
      shipdata: "부산항 육상전원 실증 기준",
    }[pub];
  }
  return {
    onboard: "연료 · 배출 공식 보고",
    ais: "위성 항적 · 운항 분석",
    verifier: "해상 기상 · 풍력 모델",
    shipdata: "동종 선박 효율 비교",
  }[pub];
}

const synthesizedReports: Report[] = getMrvDataset().reports.map((item) => {
  const publisherLabels: Partial<Record<PublisherId, string>> = {};
  for (const p of item.publishers) {
    publisherLabels[p.publisher] = cleanMethodLabel(item.mode, p.publisher);
  }
  const cleanNote =
    item.mode === "shore"
      ? `실제 한국항 정박 기록(${item.telemetry.korCalls ?? 0}회 · ${item.telemetry.korBerthHrs ?? 0}시간), 부산 일별 기온(평균 ${item.telemetry.meanTempC ?? item.telemetry.meanWindMs}°C), 국내 전력 배출 기준, 부산항만공사 실증 원단위 등 4개 독립 데이터로 교차 검증한 결과입니다.`
      : `유럽 배출 공식 보고, 위성 입출항 항적(${item.telemetry.visitCount}회 · ${item.telemetry.totalNmObserved.toLocaleString("en-US")} 해리), 해상 일별 풍속(평균 ${item.telemetry.meanWindMs} m/s), 동종 선박 효율 기준 등 4개 독립 데이터로 동일 단위의 감축량을 교차 검증한 결과입니다.`;
  return {
    id: item.reportId,
    poolId: item.poolId,
    period: item.period,
    periodLabel: item.periodLabel,
    observations: item.publishers.map((p) => ({ publisher: p.publisher, value: p.value })),
    publisherLabels,
    note: cleanNote,
    synthesized: true,
  };
});

const devnetDemoReport: Report = {
  id: "est-202612",
  poolId: "estraden",
  period: "2026-12",
  periodLabel: "2026년 12월 (배분 시연)",
  observations: [
    { publisher: "onboard", value: 1014 },
    { publisher: "ais", value: 1014 },
    { publisher: "verifier", value: 1014 },
    { publisher: "shipdata", value: 1014 },
  ],
  publisherLabels: {
    onboard: "연료 · 배출 기준 (배분 시연)",
    ais: "위성 항적 기준 (배분 시연)",
    verifier: "해상 기상 기준 (배분 시연)",
    shipdata: "동종 선박 기준 (배분 시연)",
  },
  note: "Solana Devnet 수익 배분 청구 시연을 위해 온체인 계좌에 고정된 회차입니다. 실제 4개 독립 데이터 교차 검증 결과는 2025년 연간 및 2026년 누적 보고에서 확인하실 수 있습니다.",
  synthesized: false,
};

export const reports: Report[] = [
  ...synthesizedReports,
  devnetDemoReport,
];

export const feed: FeedItem[] = [
  {
    id: "f0",
    kind: "verify",
    title: "HMM NURI · 부산항 육상전원 2026 누적 검증 완료",
    body: "실제 한국항 정박 13회(부산 7회 · 526.6시간)와 부산 기온·전력 배출 기준을 교차 검증해 319.7 t(±2.2%) 감축을 확인했습니다.",
    date: "2026-12-03",
    href: "/oracle/busan-2026",
    poolId: "busan-amp",
  },
  {
    id: "f1",
    kind: "verify",
    title: "SC CONNECTOR 2026 누적 검증 완료 (온체인 반영)",
    body: "위성 입출항 327회(56,491 해리)와 북해 해상 풍속(평균 8.7 m/s) 등 4개 출처가 4,234.1 t(±3.6%)로 수렴해 Solana Devnet에 확정되었습니다.",
    date: "2026-12-03",
    href: "/oracle/sc-2026",
    poolId: "sc-connector",
  },
  {
    id: "f2",
    kind: "verify",
    title: "ESTRADEN 2025 연간 교차 검증 완료",
    body: "유럽 공식 배출 보고(22,298.5 t)와 위성 항적(유럽 역내 100%)·해상 풍속 4개 출처가 960.3 t(±14.6%)로 수렴했습니다.",
    date: "2026-12-03",
    href: "/oracle/est-2025",
    poolId: "estraden",
  },
  {
    id: "f3",
    kind: "verify",
    title: "CANOPEE 2025 연간 감축량 산출 완료",
    body: "위성 항적에서 추출한 실제 해상 운항일(175.7일)과 대서양 무역풍 데이터를 결합해 유럽 배출권 상쇄분 1,110.4 t(±13.7%)을 검증했습니다.",
    date: "2026-12-03",
    href: "/oracle/can-2025",
    poolId: "canopee",
  },
  {
    id: "f4",
    kind: "verify",
    title: "SEA ZHOUSHAN 2025 브라질–중국 항로 검증 완료",
    body: "연 280.3일 운항 항적과 해상 풍력 검증 중앙값 3,064.3 t(±5.3%)가 공개 범위(2,550–3,400 t) 내에 수렴했습니다. EU 비적용 항로라 절감 배분액은 0입니다.",
    date: "2026-12-03",
    href: "/oracle/zhou-2025",
    poolId: "zhou-shan",
  },
];

export const distributions: Distribution[] = [];

export const holdings: Holding[] = [];

export const featuredPoolIds = ["sc-connector", "busan-amp", "estraden", "pyxis-ocean"];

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
  { id: "none", label: "리스 비교" },
];

export const DEMO_ADDRESS = "7cWk3pQe9sLr2N4aVm8eT1uB4a";
