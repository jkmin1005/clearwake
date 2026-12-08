> 이 문서는 개발 중에 쓰던 데이터 출처·가정 메모입니다. 처음 보시는 분은 저장소 첫 화면의 `README.md`를 먼저 읽어 주세요. 아래 "프로그램" 절은 풀이 세 척이던 시점의 설명이고, 지금은 부산항 AMP(HMM NURI)까지 네 개입니다.

# Clearwake

부산 선사에 리스한 CO2 감축 설비의 리스료를 풀 토큰으로 나눕니다. 검증된 감축은 배출권 절감 배분 또는 조건부 탄소크레딧 중 하나만 엽니다. 투자자는 배출권을 보유하지 않습니다.

부산 블록체인 해커톤 2026, Busan RWA.

## 지금 살아있는 것

- EU ETS 경매가. 서버가 [CarbonPrice.co.uk `/api/v1/latest`](https://carbonprice.co.uk/api/v1/latest)와 [월별 CSV](https://carbonprice.co.uk/data/eu-carbon-price-monthly.csv)를 읽습니다. 화면 출처는 `CarbonPrice.co.uk (EEX 경매 결과)`이고, 받은 시각을 같이 보여 줍니다. 2025년 상쇄분 추정 톤수에 이 단가를 곱합니다.
- Pyth devnet USDC/USD. 계좌 [`Dpw1EAVrSB1ibxiDQyTAW6Zip3J4Btk2x4SgApQCeFbX`](https://explorer.solana.com/address/Dpw1EAVrSB1ibxiDQyTAW6Zip3J4Btk2x4SgApQCeFbX?cluster=devnet)를 devnet RPC로 읽습니다. 가격, conf, 게시 시각을 매수 칸의 USDC 달러 가치에 씁니다.
- EMSA THETIS-MRV 2025 공개 보고서 v101(2026-11-30). 12MB xlsx는 저장소에 넣지 않습니다. `scripts/build-thetis.ts`가 필요한 열만 `data/thetis/2025-v101-derived.json`으로 만듭니다. SEA ZHOUSHAN(IMO 9844112)은 전체·부분 시트 모두에 없으므로 `EU MRV 대상 아님 (EU 기항 없음)`입니다. 로터세일 문구도 파일에 없습니다. 비교 표는 총 CO₂가 0보다 큰 벌크선·유조선 가운데 선종 중앙값에 가까운 배이고, 같은 크기라는 뜻이 아닙니다.

## 키가 있어야 사는 것

`.env.example`을 `.env.local`로 복사합니다.

- `GFW_API_TOKEN`: [Global Fishing Watch](https://globalfishingwatch.org/our-apis/) 토큰. 있으면 IMO 9844112의 신원과 최근 항만 기항을 이벤트 API로 읽습니다. 화면 출처는 `Global Fishing Watch (CC BY-NC 4.0)`입니다. 토큰은 서버 환경 변수에만 두고 저장소에 넣지 않습니다. 없으면 `샘플 데이터`입니다.

## 아직 샘플인 것

배 이름, IMO, 2025년 연료·총 CO₂·지침 보고분은 EMSA THETIS-MRV입니다. 절감 톤수는 그 배출량에 공개된 감축률을 되돌리고, 2025년 상쇄 의무 70%를 곱한 추정치입니다. 연 리스료는 2026-12-01 3개월 유리보 2.783%에 공개된 상위 선사 가산금리 구간(1.00–1.50%포인트)의 한가운데 1.25%포인트를 더한 4.03%입니다. 모집액은 설치비가 공개된 배만 채웁니다. 증서 1개는 장부 단위로 1달러이며 시장 가격이 아닙니다. 매수 수수료 0.30%는 공개된 운용보수·거래 수수료 구간 안의 설계값입니다. 서명된 리스 계약은 없습니다. SEA ZHOUSHAN의 공개 범위는 2,550–3,400 tCO2이고 EU 절감액은 0입니다.

K-ETS 시세는 붙이지 않습니다. 부산 연안 풀은 절감 배분 틀로만 남아 있고, KAU 가격이나 샘플 가격은 보여 주지 않습니다. 신원 확인 없이 서버에서 다시 실을 수 있는 일별 KAU 시세는 찾지 못했습니다.

## 프로그램

같은 프로그램 안에 세 척의 풀이 있습니다. 시험용 달러 코인은 하나이고, 배마다 증서가 따로 있습니다. 증서는 데모 본인 확인을 마친 지갑끼리만 옮길 수 있습니다. 연 리스료 4.03%를 12로 나눈 금액에 그달 배출권 절감분을 더해 나눕니다. 감축 확인이 보류면 나눔은 열리지 않습니다.

- 프로그램 [`HfRKCQY9caGewSijtktQtxYUefDWXUMkYx9ExAnGCE9w`](https://explorer.solana.com/address/HfRKCQY9caGewSijtktQtxYUefDWXUMkYx9ExAnGCE9w?cluster=devnet)
- 시험용 달러 코인 [`FRMm23oyrVJVD8P4XLwMP9vwBGxH6xyJSbLG3ZCNkD1p`](https://explorer.solana.com/address/FRMm23oyrVJVD8P4XLwMP9vwBGxH6xyJSbLG3ZCNkD1p?cluster=devnet)
- SC CONNECTOR 풀 [`6tD1q53aicHUeGAyFJcMZYA7NPcFnAgLDomGNw6MtFEp`](https://explorer.solana.com/address/6tD1q53aicHUeGAyFJcMZYA7NPcFnAgLDomGNw6MtFEp?cluster=devnet), 증서 [`9KszZ5UeCWXktdUgXiwDrySTbptSYgy2SfgBB2AUGAPn`](https://explorer.solana.com/address/9KszZ5UeCWXktdUgXiwDrySTbptSYgy2SfgBB2AUGAPn?cluster=devnet)
- ESTRADEN 풀 [`etGDicHR54Kwx8mHPHe7N3M8rMYMxKNK3Rj18qTjdNs`](https://explorer.solana.com/address/etGDicHR54Kwx8mHPHe7N3M8rMYMxKNK3Rj18qTjdNs?cluster=devnet), 증서 [`2MBf3KhYu136QFWqFW9Rre42rzDHuFmsA2prHFxQAjED`](https://explorer.solana.com/address/2MBf3KhYu136QFWqFW9Rre42rzDHuFmsA2prHFxQAjED?cluster=devnet)
- PYXIS OCEAN 풀 [`77Nkjc92gd4guv3PAL9wqxqnJ5j6nTc3aWnf7NV6m1Y5`](https://explorer.solana.com/address/77Nkjc92gd4guv3PAL9wqxqnJ5j6nTc3aWnf7NV6m1Y5?cluster=devnet), 증서 [`DUA8mp5bY3JyPLsEYhqeuMqbXN71PJRfhXCm4hFwphpc`](https://explorer.solana.com/address/DUA8mp5bY3JyPLsEYhqeuMqbXN71PJRfhXCm4hFwphpc?cluster=devnet)

집계 규칙은 `programs/clearwake-math`에 있고 `cargo test`로 검사합니다. 배포 키와 계산에 쓰는 키는 저장소 밖입니다. `scripts/deploy-devnet.sh`가 프로그램을 올리고, `npx tsx scripts/init-pools.ts`가 세 풀을 엽니다.

투자 버튼은 팬텀 또는 솔플레어로 테스트용 네트워크에 서명합니다. `데모 본인 확인 후 시험용 달러 코인 받기`가 지갑을 허용하고 시험용 코인을 넣습니다. `틀린 값 넣어 보기`와 `원래 값으로`는 그 배의 보고를 바꿉니다. 에스트라덴의 12월 보고는 공개된 1,014톤으로 맞춰 확인이 끝나고, 그 배에서 나눔을 받아 볼 수 있습니다.

원본 xlsx를 다시 요약하려면:

```bash
npx tsx scripts/build-thetis.ts "/path/to/EU MRV Publication of information.xlsx"
```

파서는 `data/thetis`의 csv와 xlsx도 읽습니다. 헤더는 EMSA 공개 파일의 `IMO Number`, `Total CO₂ emissions`, `Directive 2003/87/EC` 열을 찾습니다.

## 실행

```bash
npm install
npm test
npm run dev -- --port 4317
```

Vercel 빌드는 `next build`만 실행합니다. Rust나 Anchor는 돌리지 않습니다.

서버 환경 변수는 이름만 적습니다. 값은 저장소에 넣지 않습니다.

- `GFW_API_TOKEN`
- `SOLANA_RPC_URL`
- `CLEARWAKE_SECRETS_DIR`
- `CLEARWAKE_DEPLOYER`
- `CLEARWAKE_PUBLISHER_0`
- `CLEARWAKE_PUBLISHER_1`
- `CLEARWAKE_PUBLISHER_2`
- `CLEARWAKE_PUBLISHER_3`

`CLEARWAKE_DEPLOYER`는 모의 USDC 민트 권한 키이고, Solana JSON 배열입니다. `CLEARWAKE_PUBLISHER_0`부터 `CLEARWAKE_PUBLISHER_3`도 같은 형식입니다. 변수가 있으면 그 값을 쓰고, 없으면 `CLEARWAKE_SECRETS_DIR` 안의 키 파일을 읽습니다. 테스트 USDC, 이상값, 초기화 경로가 이 키를 씁니다. `GFW_API_TOKEN`이 없어도 빌드되고, 선박 칸만 샘플로 남습니다.

## 테스트

`npm test`는 Vitest와 `programs/clearwake-math`의 `cargo test`를 같이 돌립니다.
