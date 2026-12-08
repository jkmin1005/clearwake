<div align="center">

<img src="docs/images/clearwake-logo.svg" width="96" alt="Clearwake 로고" />

# Clearwake (클리어웨이크)

**배의 탄소 감축 설비 리스료를, 누구나 작은 단위로 나눠 받을 수 있게 만든 증권형 토큰 서비스**

부산 블록체인 해커톤 2026 · Busan RWA 트랙 · 심사: DB증권, 마리나체인

![Solana Devnet](https://img.shields.io/badge/Solana-Devnet-9945FF?style=flat&logo=solana&logoColor=white)
![Token-2022](https://img.shields.io/badge/Token--2022-Transfer_Hook-14F195?style=flat&logo=solana&logoColor=black)
![Anchor](https://img.shields.io/badge/Anchor-0.31.1-1E1E2E?style=flat)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat&logo=nextdotjs&logoColor=white)

**[데모 사이트 열기](https://clearwake-omega.vercel.app)** · 데모 영상은 제출 파일로 따로 냅니다

</div>

> **30초 요약**
> - **무엇**: 선박 연료 절감 설비(로터세일·윈드윙·부산항 육상전원)의 **리스료를 받을 권리**를 증서(토큰)로 쪼개 투자자에게 나눕니다.
> - **핵심 장치**: 배의 배출 보고를 여러 곳에서 받아 **검증이 끝나야만** 그달 나눔이 열립니다. 값이 이상하거나 보류면 나눔은 열리지 않습니다.
> - **솔라나**: 투자·배분·전송 기록이 전부 블록체인(devnet)에 남고, 증서는 **본인 확인을 마친 지갑끼리만** 옮길 수 있습니다(Token-2022 전송 검사).
> - **확장(시제품)**: 검증된 감축량으로 배출권 토큰(cwEUA·cwKAU)을 발행하고, 사고, 소각하고, 담보로 빌리는 **배출권 마켓**.

---

## 목차

1. [문제](#1-문제)
2. [해결](#2-해결)
3. [어떻게 동작하나](#3-어떻게-동작하나)
4. [구조도](#4-구조도)
5. [화면](#5-화면)
6. [주요 기능](#6-주요-기능)
7. [devnet 주소](#7-devnet-주소)
8. [빠른 실행](#8-빠른-실행)
9. [저장소 구성](#9-저장소-구성)
10. [최근 수정·추가 (2026-12-07 ~ 12-08)](#10-최근-수정추가-2026-12-07--12-08)
11. [가정값과 데모용 데이터, 알려진 한계](#11-가정값과-데모용-데이터-알려진-한계)
12. [로드맵](#12-로드맵)
13. [문서](#13-문서)

---

## 1. 문제

- 배에 연료 절감 설비(로터세일, 윈드윙, 육상전원 등)를 달면 연료와 탄소를 줄일 수 있습니다. 하지만 설비 값이 크고, "정말 얼마나 줄었는지" 확인하기 어렵습니다.
- 그래서 선사는 **리스**(빌려 쓰기)로 설비를 쓰기도 합니다. 이 리스료는 한 곳(설비 주인)만 받고, 외부 투자자가 작은 돈으로 참여할 방법은 마땅치 않습니다.
- 감축량이 제대로 확인되지 않으면 투자자는 무엇을 근거로 돈을 받는지 알 수 없습니다.

## 2. 해결

Clearwake는 **설비 리스료를 받을 권리**를 증서로 쪼개 투자자에게 나누고, **검증된 감축이 있을 때만** 나눔을 엽니다.

| 참여자 | 하는 일 | 얻는 것 |
|---|---|---|
| 투자자 | USDC를 내고 증서를 받음 | 매달 리스료와 그달 배출권 절감분을 증서 비율대로 받음 |
| 선사·설비 쪽 | 설비를 리스로 쓰고 리스료를 냄, 배출 보고를 냄 | 초기 설비 투자 부담을 줄임 |
| 검증 보고(4곳) | 배 자체 보고, 위성 항적, 검증기관, 선박 데이터를 각각 올림 | 서로 다른 값이 나오면 보류 |

투자자는 배출권 자체를 갖는 것이 아니라, **리스료와 절감분을 나눠 받을 권리**를 갖습니다. 권리의 구분은 [투자자 구조 안내](https://clearwake-omega.vercel.app/investors) 화면에서 볼 수 있습니다.

## 3. 어떻게 동작하나

1. **풀 열기**: 설비마다 풀(모집 단위)을 하나씩 엽니다. 블록체인에 올라간 풀은 SC CONNECTOR(SCC), ESTRADEN(EST), PYXIS OCEAN(PYX), HMM NURI · 부산항 AMP(BAMP) 4개입니다. 설비 풀 목록 화면에는 이 밖에 비교·검토용 풀 몇 개가 더 보이지만, 블록체인에 올라간 것은 이 4개입니다.
2. **투자**: 투자자가 지갑을 연결하고 데모 본인 확인을 거치면, 시험용 USDC로 증서를 삽니다.
3. **검증**: 4곳의 배출 보고가 모이면 서로 비교합니다. 최소 3곳 이상이 필요하고, 동떨어진 값은 걸러 내며, 값들이 너무 흩어져 있으면 보류합니다.
4. **배분**: 검증이 끝나면 매달 리스료에 그달 배출권 절감분을 더해 증서 보유 비율대로 나눕니다.
5. **기록**: 투자·배분·전송은 모두 블록체인에 남고, 화면에서 탐색기로 바로 확인할 수 있습니다.

## 4. 구조도

```mermaid
flowchart LR
    INV["투자자 지갑<br/>팬텀 등 솔라나 지갑 · Privy 로그인"]
    WEB["웹 화면<br/>Next.js"]
    API["서버 API<br/>app/api"]
    KEY["서버 서명 키<br/>운영자 키 · 보고 게시자 키"]

    subgraph DATA["배출·시장 데이터"]
        MRV["배출 보고 4곳<br/>THETIS-MRV · GFW 항만 기항 · ERA5 바람 · 선박 데이터"]
        MKT["시장 가격<br/>EU 배출권 경매가 · ECB 환율 · Pyth USDC/USD"]
    end

    subgraph CHAIN["Solana Devnet"]
        PROG["Clearwake 프로그램<br/>풀 · 투자 · 배분 · 보고 검증"]
        HOOK["전송 검사 프로그램<br/>본인 확인한 지갑끼리만 증서 전송"]
        USDC["시험용 USDC"]
        SHARE["설비 증서 토큰<br/>Token-2022 · SCC · EST · PYX · BAMP"]
        CARB["배출권 토큰<br/>cwEUA · cwKAU (확장·시제품)"]
    end

    LEDGER[("배출권 마켓 대출 장부<br/>서버 파일 · 확장·시제품")]

    INV -->|"지갑 연결 · 서명"| WEB
    WEB --> API
    API --> KEY
    MRV --> API
    MKT --> API
    INV -->|"투자 거래에 직접 서명"| PROG
    API -->|"게시자 서명으로 보고 올림 · 시험용 USDC 지급"| PROG
    API -->|"확장: 사용자 서명 + 운영자 공동 서명"| CARB
    SHARE -.->|"전송할 때 검사"| HOOK
    PROG --> USDC
    PROG --> SHARE
    API -.-> LEDGER
```

- 투자 거래는 **투자자 지갑이 직접 서명**합니다.
- 시험용 USDC 지급과 검증 보고 올리기는 **서버가 키로 서명**합니다.
- 배출권 마켓 거래는 사용자가 서명한 거래를 서버가 다시 확인하고, 필요하면 운영자 키로 함께 서명해 보냅니다.

## 5. 화면

모두 실제 화면을 찍은 것입니다. 첫 줄 네 장은 공개 데모 사이트(Vercel), 아래 두 장은 이 저장소와 같은 **팀 서버 버전**입니다. 배출권 마켓은 공개 데모 사이트에는 없고 팀 서버 버전에만 있습니다.

| 첫 화면 (공개 데모) | 설비 풀 목록 (공개 데모) |
|---|---|
| ![첫 화면](docs/images/home.png) | ![설비 풀 목록](docs/images/pools.png) |

| 부산항 AMP 풀 · 투자 칸 (공개 데모) | 감축 검증 (공개 데모) |
|---|---|
| ![부산항 AMP 풀](docs/images/pool-busan-amp.png) | ![감축 검증](docs/images/verification.png) |

| 포트폴리오 · 문구 정리 반영 (팀 서버 버전) | 배출권 마켓 · 확장 기능 시제품 (팀 서버 버전) |
|---|---|
| ![포트폴리오](docs/images/portfolio.png) | ![배출권 마켓](docs/images/carbon-market.png) |

## 6. 주요 기능

| 기능 | 설명 | 상태 |
|---|---|---|
| 설비 풀 투자 | USDC로 증서를 사고, 풀별 누적 예치금과 보유 증서를 봄 | 동작 (devnet) |
| 감축 검증 | 4곳 보고를 비교해 검증 완료 / 보류를 정함. 보류면 나눔이 열리지 않음 | 동작 (devnet) |
| 월 배분 | 리스료 + 그달 배출권 절감분을 증서 비율대로 나눔 | 동작 (devnet) |
| 전송 제한 | 본인 확인을 마친 지갑끼리만 증서를 옮길 수 있음 | 동작 (devnet, 본인 확인은 데모용) |
| 실시간 시장 정보 | EU 배출권 경매가, ECB 환율, Pyth USDC/USD, 선박 항만 기항 | 동작 |
| 지갑 연결 | 팬텀 같은 외부 지갑, Privy 로그인 내장 지갑 | 동작 |
| 배출권 마켓 | 검증된 감축량으로 cwEUA·cwKAU 발행, 현물 매입, 영구 소각, 담보 차입 | **확장 기능 · 시제품** (팀 서버 버전) |
| 설비 증서 담보 | SCC·EST·PYX·BAMP 증서를 담보로 맡기고 빌리기 | **확장 기능 · 시제품** (팀 서버 버전) |

## 7. devnet 주소

| 이름 | 주소 |
|---|---|
| Clearwake 프로그램 | [`HfRKCQY9caGewSijtktQtxYUefDWXUMkYx9ExAnGCE9w`](https://explorer.solana.com/address/HfRKCQY9caGewSijtktQtxYUefDWXUMkYx9ExAnGCE9w?cluster=devnet) |
| 시험용 USDC | [`FRMm23oyrVJVD8P4XLwMP9vwBGxH6xyJSbLG3ZCNkD1p`](https://explorer.solana.com/address/FRMm23oyrVJVD8P4XLwMP9vwBGxH6xyJSbLG3ZCNkD1p?cluster=devnet) |
| SC CONNECTOR 풀 / 증서 SCC | [풀](https://explorer.solana.com/address/6tD1q53aicHUeGAyFJcMZYA7NPcFnAgLDomGNw6MtFEp?cluster=devnet) / [증서](https://explorer.solana.com/address/9KszZ5UeCWXktdUgXiwDrySTbptSYgy2SfgBB2AUGAPn?cluster=devnet) |
| ESTRADEN 풀 / 증서 EST | [풀](https://explorer.solana.com/address/etGDicHR54Kwx8mHPHe7N3M8rMYMxKNK3Rj18qTjdNs?cluster=devnet) / [증서](https://explorer.solana.com/address/2MBf3KhYu136QFWqFW9Rre42rzDHuFmsA2prHFxQAjED?cluster=devnet) |
| PYXIS OCEAN 풀 / 증서 PYX | [풀](https://explorer.solana.com/address/77Nkjc92gd4guv3PAL9wqxqnJ5j6nTc3aWnf7NV6m1Y5?cluster=devnet) / [증서](https://explorer.solana.com/address/DUA8mp5bY3JyPLsEYhqeuMqbXN71PJRfhXCm4hFwphpc?cluster=devnet) |
| 부산항 AMP 풀 / 증서 BAMP | [풀](https://explorer.solana.com/address/4kfqQJrDGZszUnbczcmRWvEXqTNWyLb1zfSb671KMaNt?cluster=devnet) / [증서](https://explorer.solana.com/address/Edc5gBPbv9s7sAe3iZsPnQLejogvJQKvv6t6A1R58RFN?cluster=devnet) |
| 배출권 토큰 cwEUA (확장) | [`C2iBzcUUYDY1uBajmWYXdJJ1co53S4TNrcUK389hBLLD`](https://explorer.solana.com/address/C2iBzcUUYDY1uBajmWYXdJJ1co53S4TNrcUK389hBLLD?cluster=devnet) |
| 배출권 토큰 cwKAU (확장) | [`Au4DKQrFYTHbkJtDB5WtdS5k5urBh3TPoa4yW4MEB3eh`](https://explorer.solana.com/address/Au4DKQrFYTHbkJtDB5WtdS5k5urBh3TPoa4yW4MEB3eh?cluster=devnet) |

## 8. 빠른 실행

필요한 것: Node.js 20 이상. (솔라나 프로그램을 직접 시험하려면 Rust도 필요합니다.)

```bash
npm install
npm run build        # 비밀 값 없이 빌드됩니다
npm run dev          # http://localhost:3000
npm test             # 계산 규칙 테스트
```

- 환경 변수는 모두 선택입니다. `.env.example`을 `.env.local`로 복사해 필요한 것만 채우세요.
- `GFW_API_TOKEN`이 없으면 선박 항만 기항 칸만 "샘플 데이터"로 표시됩니다.
- **투자·시험용 USDC 받기·배출권 마켓 거래**는 서버가 devnet 키로 서명해 주어야 해서 키 파일이 있어야 동작합니다. 키는 저장소에 없습니다. 직접 devnet에 새로 올리려면 `scripts/deploy-devnet.sh`, `scripts/init-pools.ts` 순서로 실행하고, 키는 `./secrets/`(저장소에서 제외됨)에 둡니다.

## 9. 저장소 구성

```
app/              화면(페이지)과 서버 API
  api/chain/        풀 투자 · 시험용 USDC 받기 · 보고값 바꿔 보기
  api/carbon/       배출권 마켓(확장 기능) API
components/       화면 부품
lib/              계산, 데이터 읽기, 블록체인 연결
  carbon/           배출권 마켓 계산 · 장부 · 거래 만들기
  chain/            프로그램 호출 · 서명 · 전송
  mrv/  market/     배출 검증 데이터와 시장 가격 읽기
programs/         솔라나 프로그램 (Rust, Anchor)
  clearwake/          풀 · 투자 · 배분 본체
  clearwake-math/     배분 계산 규칙
  kyc-hook/           본인 확인한 지갑끼리만 전송되게 하는 장치
  mrv-oracle/  equipment-pool/
scripts/          devnet 초기 설정 · 배포 · 점검 스크립트
data/             풀 주소, 배출 데이터, 배출권 마켓 설정
docs/             데이터 출처·가정 메모, 화면 캡처
```

## 10. 최근 수정·추가 (2026-12-07 ~ 12-08)

### 추가: 배출권 마켓 — 확장 기능 · 시제품

> 핵심 투자 흐름(풀 투자·배분)과 별개로 붙인 **확장 기능**입니다. 공개 데모 사이트에는 없고, 이 저장소(팀 서버 버전)에 들어 있습니다.

- **발행**: 검증이 끝난 감축량만큼 `cwEUA`(EU 배출권형), `cwKAU`(K-ETS 배출권형) 토큰을 발행합니다. 검증된 양을 넘겨 발행할 수 없게 한도를 계산합니다.
- **현물 매입**: USDC로 배출권 토큰을 삽니다.
- **영구 소각**: 가진 배출권 토큰을 되돌릴 수 없게 소각하고, 수혜자와 목적을 기록으로 남깁니다.
- **담보 차입**: USDC를 맡기고 배출권을 빌리거나, 배출권을 맡기고 USDC를 빌리거나, 설비 증서를 맡기고 둘 중 하나를 빌릴 수 있습니다. 갚기도 됩니다.
- **가격**: `cwEUA`는 EU 배출권 경매가에 ECB 환율을 곱해 구합니다. `cwKAU`는 원화 단가를 가정해 두고 ECB 원/달러 환율로 바꿉니다.

### 추가: 설비 증서를 담보로 쓰기 (Token-2022)

SCC · EST · PYX · BAMP 증서를 담보로 맡길 수 있습니다. 증서는 전송 제한이 걸린 Token-2022 토큰이라, 담보 금고로 옮길 때도 같은 확인을 거칩니다.

### 수정

- **부산항 AMP(BAMP) 담보 금고 분리**: BAMP 담보를 다른 배출권 담보와 섞이지 않는 별도 금고로 옮겼습니다.
- **환율 실시간 연결**: 원/달러 환율을 ECB 공개 환율에서 받아 `cwKAU` 달러 환산에 씁니다.
- **가정값·보관 방식 안내**: 배출권 마켓 화면 아래에 "어떤 값이 실제 데이터이고 어떤 값이 가정인지", "담보를 누가 보관하는지"를 적었습니다.
- **문구 정리**: 포트폴리오 화면의 **"온체인 배분·전송 기록"**, **"누적 예치금"**, **"권리 구분"** 등 화면 문구를 쉬운 말로 다듬었습니다.
- **배출 검증 데이터 갱신**: `data/mrv/synthesized.json`을 12월 7일에 다시 만들었습니다 (**데모용** 합성 데이터).

## 11. 가정값과 데모용 데이터, 알려진 한계

### 가정값

근거가 되는 공개 자료나 확정 계약이 없어 **가정**으로 둔 값입니다.

| 항목 | 값 | 출처 |
|---|---|---|
| `cwKAU` 원화 단가 | 10,200원 (KRX 무료 실시간 시세를 구하지 못해 고정) | `lib/carbon/store.ts` |
| 환율 대체값 | 1,312.32원/달러 (환율 응답이 없을 때만) | `lib/carbon/store.ts` |
| 배출권 현물 매입 수수료 | 0.25% | `lib/carbon/math.ts` |
| 설비 증서 담보 가치 | 1개당 1달러 (발행 액면가, 시장가 아님) | `data/carbon.json` |
| 차입 금리 | 연 4.5% · 4.8% · 5.8% · 6.2% (방식별) | `lib/carbon/math.ts` |
| 최대 담보인정비율(LTV) | 60% · 65% · 70% (방식별) | `lib/carbon/math.ts` |
| 청산 기준 | 80% · 82% · 85% (방식별) | `lib/carbon/math.ts` |

풀 쪽 가정(연 리스료, 모집액 등)과 근거는 [docs/data-and-assumptions.md](docs/data-and-assumptions.md)에 있습니다.

### 데모용 데이터

- `data/mrv/synthesized.json`은 공개 보고서(THETIS-MRV), 항만 기항(GFW), 기상 자료(ERA5)를 바탕으로 **합성한 데모용 배출 검증 데이터**입니다. 실제 선사가 보낸 측정값이 아닙니다.
- 본인 확인은 **데모용**이며 실제 본인 확인 기관과 연결되어 있지 않습니다.
- 결제에 쓰는 USDC는 시험용 코인이며 실제 돈이 오가지 않습니다.

### 알려진 한계

- 배출권 마켓의 **대출 장부는 서버 파일**입니다. 블록체인에는 거래와 담보 이동만 남고, 대출 잔액과 이자는 서버가 계산합니다.
- **자동 청산 기능이 없습니다.** 담보인정비율과 건전성 지표는 보여 주기만 합니다.
- 담보 금고(에스크로)는 **프로그램이 아니라 운영자 지갑이 소유**합니다. 운영자가 함께 서명해야 담보가 움직입니다.
- 서명된 실제 리스 계약, 법률 검토, 투자자 보호 장치는 아직 없습니다.

## 12. 로드맵

| 시기 | 내용 | 상태 |
|---|---|---|
| ~ 12/9 | 온라인 예선 제출: 이 저장소, 데모 사이트, 데모 영상, 피칭 자료 | 진행 중 |
| 12/10 ~ 12/14 | 예선 심사 | 예정 |
| 12/15 | 데모데이 · 시상식 (BIFC II) | 예정 |
| 이후 (확장) | 배출권 마켓 대출 장부를 블록체인으로 옮기기 | 계획 |
| 이후 (확장) | 담보 금고를 프로그램이 직접 보관하게 바꾸기 | 계획 |
| 이후 (확장) | 자동 청산 기능 | 계획 |
| 이후 | 실제 본인 확인 기관 연결, 실제 리스 계약과 법률 검토 | 계획 |

"이후" 항목은 방향만 적은 것이고 날짜는 정해지지 않았습니다.

## 13. 문서

- [데이터 출처와 가정 메모](docs/data-and-assumptions.md)
- [환경 변수 예시](.env.example)
- [프로그램 설명](programs/README.md)

키와 비밀 값은 저장소에 없고 `.gitignore`로 막혀 있습니다.
