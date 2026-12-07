"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  Flame,
  Landmark,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Connection, PublicKey } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { cn } from "cn";
import { useWallet } from "@/lib/wallet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { explorerAddress, explorerTx } from "@/lib/chain/program";
import { truncateAddress, usd } from "@/lib/format";
import {
  CREDIT_BORROW_APR,
  CREDIT_BORROW_LIQ_LTV,
  CREDIT_BORROW_MAX_LTV,
  USDC_BORROW_APR,
  USDC_BORROW_LIQ_LTV,
  USDC_BORROW_MAX_LTV,
  quoteBorrowCredit,
  quoteBorrowUsdc,
  quoteBuy,
  round2,
} from "@/lib/carbon/math";
import type { CarbonAsset, CarbonOverview, LoanDirection } from "@/lib/carbon/types";

interface WalletBalances {
  owner: string;
  sol: number;
  usdc: number;
  eua: number;
  kau: number;
}

const EMPTY_BALANCES: WalletBalances = { owner: "", sol: 0, usdc: 0, eua: 0, kau: 0 };

function fmtT(n: number) {
  return n.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
}

function fmtPct(ratio: number) {
  return `${(ratio * 100).toFixed(1)}%`;
}

export function CarbonDesk() {
  const wallet = useWallet();
  const connection = useMemo(() => new Connection("https://api.devnet.solana.com", "confirmed"), []);

  const [overview, setOverview] = useState<CarbonOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [rawBalances, setRawBalances] = useState<WalletBalances>(EMPTY_BALANCES);

  // Global feedback banner
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>("");
  const [txUrl, setTxUrl] = useState<string>("");
  const [error, setError] = useState<string>("");

  // Tab 1: Issuance state
  const [selectedReportId, setSelectedReportId] = useState<string>("sc-2026");
  const [issueTonnes, setIssueTonnes] = useState<string>("25");
  const [issueDest, setIssueDest] = useState<"treasury" | "wallet">("treasury");

  // Tab 2: Spot Buy & Retire state
  const [buyAsset, setBuyAsset] = useState<CarbonAsset>("EUA");
  const [buyTonnes, setBuyTonnes] = useState<string>("2");
  const [retireAsset, setRetireAsset] = useState<CarbonAsset>("EUA");
  const [retireTonnes, setRetireTonnes] = useState<string>("1");
  const [retireBeneficiary, setRetireBeneficiary] = useState<string>("");
  const [retirePurpose, setRetirePurpose] = useState<string>("2026년 EU ETS 해운 배출 상쇄");

  // Tab 3: Borrow & Repay state
  const [borrowDirection, setBorrowDirection] = useState<LoanDirection>("borrow-credit");
  const [borrowAsset, setBorrowAsset] = useState<CarbonAsset>("EUA");
  const [borrowAmount, setBorrowAmount] = useState<string>("5");
  const [collateralAmount, setCollateralAmount] = useState<string>("765");

  const reload = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancel = false;
    fetch("/api/carbon", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<CarbonOverview>) : null))
      .then((data) => {
        if (!cancel && data) {
          setOverview(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [refreshTick]);

  useEffect(() => {
    if (!wallet.connected || !wallet.address || !overview) return;
    let cancel = false;
    const ownerAddr = wallet.address;
    const owner = new PublicKey(ownerAddr);
    const readSpl = async (mintStr: string) => {
      try {
        const ata = getAssociatedTokenAddressSync(
          new PublicKey(mintStr),
          owner,
          false,
          TOKEN_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID,
        );
        const bal = await connection.getTokenAccountBalance(ata);
        return Number(bal.value.amount) / 1_000_000;
      } catch {
        return 0;
      }
    };
    Promise.all([
      connection.getBalance(owner).then((l) => l / 1_000_000_000).catch(() => 0),
      readSpl(overview.config.usdcMint),
      readSpl(overview.config.assets.EUA.mint),
      readSpl(overview.config.assets.KAU.mint),
    ]).then(([sol, usdc, eua, kau]) => {
      if (!cancel) setRawBalances({ owner: ownerAddr, sol, usdc, eua, kau });
    });
    return () => {
      cancel = true;
    };
  }, [wallet.connected, wallet.address, overview, connection, refreshTick]);

  const balances =
    wallet.connected && wallet.address && rawBalances.owner === wallet.address
      ? rawBalances
      : EMPTY_BALANCES;

  function clearFeedback() {
    setError("");
    setNotice("");
    setTxUrl("");
  }

  async function requestFaucet() {
    if (!wallet.address) {
      wallet.login();
      return;
    }
    clearFeedback();
    setBusyAction("faucet");
    try {
      const res = await fetch("/api/chain/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: wallet.address }),
      });
      const body = (await res.json()) as { error?: string; explorer?: string; gasFunded?: boolean };
      if (!res.ok) throw new Error(body.error ?? "테스트 USDC 지급에 실패했습니다.");
      setNotice(
        body.gasFunded
          ? "체험 KYC 인증, 테스트 USDC 1,000개 및 가스비(0.02 SOL)가 지갑으로 지급되었습니다."
          : "체험 KYC 인증 및 테스트 USDC 1,000개가 지갑으로 지급되었습니다.",
      );
      setTxUrl(body.explorer ?? "");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "테스트 USDC 지급에 실패했습니다.");
    } finally {
      setBusyAction(null);
    }
  }

  async function runPreparedFlow(
    actionName: string,
    prepareUrl: string,
    payload: Record<string, unknown>,
    successMsg: string,
  ) {
    if (!wallet.address) {
      wallet.login();
      return;
    }
    clearFeedback();
    setBusyAction(actionName);
    try {
      const prepRes = await fetch(prepareUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const prepBody = (await prepRes.json()) as {
        error?: string;
        txBase64?: string;
        intentToken?: string;
      };
      if (!prepRes.ok || !prepBody.txBase64 || !prepBody.intentToken) {
        throw new Error(prepBody.error ?? "트랜잭션 준비에 실패했습니다.");
      }

      const signedTxBase64 = await wallet.signPreparedTx(prepBody.txBase64);

      const execRes = await fetch("/api/carbon/execute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          signedTxBase64,
          intentToken: prepBody.intentToken,
        }),
      });
      const execBody = (await execRes.json()) as { error?: string; explorer?: string };
      if (!execRes.ok) {
        throw new Error(execBody.error ?? "온체인 체결에 실패했습니다.");
      }
      setNotice(successMsg);
      setTxUrl(execBody.explorer ?? "");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "트랜잭션 실행에 실패했습니다.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleIssue() {
    if (!selectedQuota) return;
    if (issueDest === "wallet" && !wallet.address) {
      wallet.login();
      return;
    }
    clearFeedback();
    setBusyAction("issue");
    try {
      const qty = Number(issueTonnes);
      const res = await fetch("/api/carbon/issue", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          reportId: selectedQuota.reportId,
          tonnes: qty,
          destination: issueDest,
          wallet: wallet.address ?? undefined,
        }),
      });
      const body = (await res.json()) as { error?: string; explorer?: string };
      if (!res.ok) throw new Error(body.error ?? "배출권 발행에 실패했습니다.");
      const symbol = selectedQuota.asset === "EUA" ? "cwEUA" : "cwKAU";
      setNotice(
        issueDest === "wallet"
          ? `${selectedQuota.poolName} 검증 감축분 ${fmtT(qty)} ${symbol}가 내 지갑으로 온체인 발행되었습니다.`
          : `${selectedQuota.poolName} 검증 감축분 ${fmtT(qty)} ${symbol}가 시장 공급 금고로 온체인 발행되었습니다.`,
      );
      setTxUrl(body.explorer ?? "");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "배출권 발행에 실패했습니다.");
    } finally {
      setBusyAction(null);
    }
  }

  const selectedQuota = overview
    ? (overview.quotas.find((q) => q.reportId === selectedReportId) ??
        overview.quotas.find((q) => q.eligible) ??
        overview.quotas[0] ??
        null)
    : null;

  const euaPrice = overview?.prices.EUA.priceUsd ?? 91.47;
  const kauPrice = overview?.prices.KAU.priceUsd ?? 7.29;
  const buyUnitPrice = buyAsset === "EUA" ? euaPrice : kauPrice;
  const buyQuote = quoteBuy(Number(buyTonnes), buyUnitPrice);

  const borrowUnitPrice = borrowAsset === "EUA" ? euaPrice : kauPrice;
  const borrowCreditQuote = quoteBorrowCredit(Number(borrowAmount), Number(collateralAmount), borrowUnitPrice);
  const borrowUsdcQuote = quoteBorrowUsdc(Number(collateralAmount), Number(borrowAmount), borrowUnitPrice);
  const activeBorrowQuote = borrowDirection === "borrow-credit" ? borrowCreditQuote : borrowUsdcQuote;

  function applyBorrowPreset(targetLtv: number) {
    if (borrowDirection === "borrow-credit") {
      const qty = Number(borrowAmount) > 0 ? Number(borrowAmount) : 5;
      if (!(Number(borrowAmount) > 0)) setBorrowAmount(String(qty));
      const neededCollat = round2((qty * borrowUnitPrice) / targetLtv);
      setCollateralAmount(String(neededCollat));
    } else {
      const collatT = Number(collateralAmount) > 0 ? Number(collateralAmount) : 5;
      if (!(Number(collateralAmount) > 0)) setCollateralAmount(String(collatT));
      const borrowUsd = round2(collatT * borrowUnitPrice * targetLtv);
      setBorrowAmount(String(borrowUsd));
    }
  }

  function switchBorrowDirection(next: LoanDirection) {
    setBorrowDirection(next);
    const price = borrowAsset === "EUA" ? euaPrice : kauPrice;
    if (next === "borrow-credit") {
      const qty = borrowAsset === "EUA" ? 5 : 20;
      setBorrowAmount(String(qty));
      setCollateralAmount(String(round2((qty * price) / 0.6)));
    } else {
      const collatT = borrowAsset === "EUA" ? 5 : 20;
      setCollateralAmount(String(collatT));
      setBorrowAmount(String(round2(collatT * price * 0.55)));
    }
  }

  function switchBorrowAsset(next: CarbonAsset) {
    setBorrowAsset(next);
    const price = next === "EUA" ? euaPrice : kauPrice;
    if (borrowDirection === "borrow-credit") {
      const qty = next === "EUA" ? 5 : 20;
      setBorrowAmount(String(qty));
      setCollateralAmount(String(round2((qty * price) / 0.6)));
    } else {
      const collatT = next === "EUA" ? 5 : 20;
      setCollateralAmount(String(collatT));
      setBorrowAmount(String(round2(collatT * price * 0.55)));
    }
  }

  const myActiveLoans = useMemo(() => {
    if (!overview || !wallet.address) return [];
    return overview.loans.filter((l) => l.borrower === wallet.address && l.status === "active");
  }, [overview, wallet.address]);

  if (loading || !overview) {
    return (
      <div className="shell py-12">
        <div className="h-9 w-80 animate-pulse rounded-lg bg-muted" />
        <div className="mt-6 grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-muted/60" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="shell pb-20 pt-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-wake/25 bg-wake-soft px-3 py-1 text-[11.5px] font-medium text-wake">
            <span className="size-1.5 rounded-full bg-wake animate-pulse" />
            Solana Devnet 온체인 정산 · 4개 독립 공공 데이터 검증 연동
          </div>
          <h1 className="mt-3 text-[30px] font-semibold tracking-tight sm:text-[36px]">
            탄소배출권 발행 · 매입 · 차입 데스크
          </h1>
          <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">
            검증을 통과한 선박 감축량만 온체인 배출권(<span className="font-mono font-medium text-foreground">cwEUA</span> ·{" "}
            <span className="font-mono font-medium text-foreground">cwKAU</span>)으로 발행되며, 실시간 경매가 기준 현물 매입·영구 상쇄 소각·양방향 담보 차입까지 단일 지갑에서 체결됩니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={reload} disabled={busyAction !== null}>
            <RefreshCw className={cn("size-3.5", busyAction && "animate-spin")} />
            시세·잔액 새로고침
          </Button>
          {wallet.connected ? (
            <Button
              size="sm"
              className="bg-wake text-white hover:bg-wake/90"
              disabled={busyAction !== null}
              onClick={() => void requestFaucet()}
            >
              <Coins className="size-3.5" />
              {busyAction === "faucet" ? "지급 중…" : "테스트 USDC & 가스비 받기"}
            </Button>
          ) : (
            <Button
              size="sm"
              className="bg-wake text-white hover:bg-wake/90"
              disabled={!wallet.ready}
              onClick={() => wallet.login()}
            >
              <Wallet className="size-3.5" />
              Privy 로그인 · 지갑 연결
            </Button>
          )}
        </div>
      </div>

      {/* Connected Wallet Balances Strip */}
      <div className="mt-5 surface-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-wake-soft text-wake">
              <Wallet className="size-4" />
            </div>
            <div>
              <p className="text-[12px] text-muted-foreground">내 Solana Devnet 잔액</p>
              <p className="font-mono text-[13px] font-semibold">
                {wallet.connected && wallet.address
                  ? `${wallet.walletLabel} · ${truncateAddress(wallet.address)}`
                  : "지갑 미연결 — 상단 버튼으로 Privy 로그인 또는 Phantom 연결"}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-7">
            <div>
              <p className="text-[11px] text-muted-foreground">보유 USDC</p>
              <p className="font-mono text-[16px] font-semibold tabular-nums">
                {wallet.connected ? `${fmtT(balances.usdc)} USDC` : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">보유 cwEUA (EU ETS)</p>
              <p className="font-mono text-[16px] font-semibold tabular-nums text-wake">
                {wallet.connected ? `${fmtT(balances.eua)} t` : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">보유 cwKAU (K-ETS)</p>
              <p className="font-mono text-[16px] font-semibold tabular-nums text-ok">
                {wallet.connected ? `${fmtT(balances.kau)} t` : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">가스비 잔액</p>
              <p className="font-mono text-[16px] font-semibold tabular-nums">
                {wallet.connected ? `${balances.sol.toFixed(3)} SOL` : "—"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {notice || error ? (
        <div
          className={cn(
            "mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-[13.5px]",
            error
              ? "border-hold/30 bg-hold-soft text-hold"
              : "border-ok/30 bg-ok-soft text-ok",
          )}
        >
          <span>{error || notice}</span>
          {txUrl ? (
            <a
              href={txUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[12px] font-semibold underline underline-offset-2"
            >
              Solana Explorer에서 거래 확인
              <ArrowUpRight className="size-3.5" />
            </a>
          ) : null}
        </div>
      ) : null}

      {/* 4 Institutional KPI Cards */}
      <div className="mt-6 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-muted-foreground">cwEUA · EU ETS 배출권</span>
            <a
              href={explorerAddress(overview.config.assets.EUA.mint)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 font-mono text-[11px] text-muted-foreground hover:text-wake"
            >
              민트 <ArrowUpRight className="size-3" />
            </a>
          </div>
          <p className="mt-1.5 font-mono text-[24px] font-semibold tabular-nums">
            {usd(overview.prices.EUA.priceUsd, 2)}
            <span className="ml-1 text-[12px] font-normal text-muted-foreground">/ t</span>
          </p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            경매가 {overview.prices.EUA.nativePrice} · 금고 재고{" "}
            <span className="font-mono font-medium text-foreground">{fmtT(overview.vaults.euaTreasury)} t</span>
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-muted-foreground">cwKAU · K-ETS 부산항 배출권</span>
            <a
              href={explorerAddress(overview.config.assets.KAU.mint)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 font-mono text-[11px] text-muted-foreground hover:text-wake"
            >
              민트 <ArrowUpRight className="size-3" />
            </a>
          </div>
          <p className="mt-1.5 font-mono text-[24px] font-semibold tabular-nums">
            {usd(overview.prices.KAU.priceUsd, 2)}
            <span className="ml-1 text-[12px] font-normal text-muted-foreground">/ t</span>
          </p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            기준가 {overview.prices.KAU.nativePrice} · 금고 재고{" "}
            <span className="font-mono font-medium text-foreground">{fmtT(overview.vaults.kauTreasury)} t</span>
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <span className="text-[12px] font-medium text-muted-foreground">검증 한도 · 누적 발행</span>
          <p className="mt-1.5 font-mono text-[24px] font-semibold tabular-nums">
            {fmtT(overview.stats.totalIssuedTonnes)}
            <span className="ml-1 text-[13px] font-normal text-muted-foreground">
              / {fmtT(overview.stats.totalVerifiedTonnes)} t
            </span>
          </p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            영구 상쇄 소각 <span className="font-mono font-medium text-foreground">{fmtT(overview.stats.totalRetiredTonnes)} t</span> · 매입 거래액{" "}
            <span className="font-mono font-medium text-foreground">{usd(overview.stats.totalTradeVolumeUsd, 0)}</span>
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-muted-foreground">차입 유동성 · 예치 담보</span>
            <a
              href={explorerAddress(overview.config.usdcMarketVault)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 font-mono text-[11px] text-muted-foreground hover:text-wake"
            >
              금고 <ArrowUpRight className="size-3" />
            </a>
          </div>
          <p className="mt-1.5 font-mono text-[24px] font-semibold tabular-nums">
            {usd(overview.vaults.usdcMarketLiquidity, 0)}
          </p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            활성 차입 <span className="font-mono font-medium text-foreground">{overview.stats.activeLoansCount}건</span> · 담보 예치{" "}
            <span className="font-mono font-medium text-foreground">{usd(overview.stats.activeCollateralUsd, 0)}</span>
          </p>
        </div>
      </div>

      {/* Main 4-Step Lifecycle Desk */}
      <Tabs defaultValue="issue" className="mt-8">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1.5 rounded-xl bg-muted/60 p-1.5">
          <TabsTrigger value="issue" className="gap-1.5 rounded-lg px-4 py-2 text-[13.5px]">
            <ShieldCheck className="size-4" />
            1. 배출권 발행 (Issuance)
          </TabsTrigger>
          <TabsTrigger value="trade" className="gap-1.5 rounded-lg px-4 py-2 text-[13.5px]">
            <ArrowLeftRight className="size-4" />
            2. 매입 · 상쇄 소각 (Buy &amp; Retire)
          </TabsTrigger>
          <TabsTrigger value="borrow" className="gap-1.5 rounded-lg px-4 py-2 text-[13.5px]">
            <Landmark className="size-4" />
            3. 담보 차입 · 상환 (Borrow &amp; Repay)
          </TabsTrigger>
          <TabsTrigger value="ledger" className="gap-1.5 rounded-lg px-4 py-2 text-[13.5px]">
            <Coins className="size-4" />
            4. 온체인 원장 ({overview.issuances.length + overview.trades.length + overview.retirements.length + overview.loans.length})
          </TabsTrigger>
        </TabsList>

        {/* ================= TAB 1: ISSUANCE ================= */}
        <TabsContent value="issue" className="mt-6">
          <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
            <div className="surface-card overflow-hidden rounded-2xl">
              <div className="border-b border-border px-5 py-4">
                <h2 className="text-[16px] font-semibold">검증 보고서별 발행 한도</h2>
                <p className="mt-1 text-[12.5px] text-muted-foreground">
                  4개 독립 공공 데이터 교차 검증에서 <span className="font-medium text-ok">검증 완료</span>된 회차만 온체인 배출권으로 발행할 수 있으며, 신뢰구간 초과 회차는 자동 차단됩니다.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-border bg-muted/35 text-[11.5px] text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">선박 · 검증 회차</th>
                      <th className="px-3 py-2.5 font-medium">배출권</th>
                      <th className="px-3 py-2.5 font-medium">검증 상태</th>
                      <th className="px-3 py-2.5 text-right font-medium">검증량</th>
                      <th className="px-4 py-2.5 text-right font-medium">발행 가능 잔여</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {overview.quotas.map((q) => {
                      const active = selectedQuota?.reportId === q.reportId;
                      return (
                        <tr
                          key={q.reportId}
                          onClick={() => {
                            setSelectedReportId(q.reportId);
                            if (q.eligible) {
                              setIssueTonnes(String(Math.min(25, Math.max(1, Math.floor(q.remainingTonnes)))));
                            }
                          }}
                          className={cn(
                            "cursor-pointer transition-colors",
                            active ? "bg-wake-soft/70" : "hover:bg-muted/40",
                            !q.eligible && "opacity-70",
                          )}
                        >
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">{q.poolName}</p>
                            <p className="text-[11.5px] text-muted-foreground">{q.periodLabel}</p>
                          </td>
                          <td className="px-3 py-3 font-mono text-[12px] font-medium">
                            {q.asset === "EUA" ? "cwEUA" : "cwKAU"}
                          </td>
                          <td className="px-3 py-3">
                            {q.eligible ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 text-[11px] font-medium text-ok">
                                <CheckCircle2 className="size-3" />
                                검증 완료 {q.ciHalfWidthPct !== null ? `(±${q.ciHalfWidthPct}%)` : ""}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-hold-soft px-2 py-0.5 text-[11px] font-medium text-hold">
                                <Lock className="size-3" />
                                발행 차단
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {fmtT(q.verifiedTonnes)} t
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {q.eligible ? `${fmtT(q.remainingTonnes)} t` : "0 t"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right Issuance Execution Card */}
            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[15.5px] font-semibold">온체인 배출권 발행</p>
                  <p className="text-[12px] text-muted-foreground">
                    1 {selectedQuota?.asset === "KAU" ? "cwKAU" : "cwEUA"} = 검증된 1 tCO₂e 감축분
                  </p>
                </div>
                {selectedQuota ? (
                  <Link
                    href={`/oracle/${selectedQuota.reportId}`}
                    className="inline-flex items-center gap-0.5 text-[12px] text-wake hover:underline"
                  >
                    검증 보고 <ArrowUpRight className="size-3" />
                  </Link>
                ) : null}
              </div>

              {selectedQuota ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-xl border border-border/80 bg-muted/35 p-3.5 text-[12.5px]">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">선택 선박</span>
                      <span className="font-semibold">{selectedQuota.poolName}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-muted-foreground">검증 회차</span>
                      <span>{selectedQuota.periodLabel}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-muted-foreground">잔여 발행 한도</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {fmtT(selectedQuota.remainingTonnes)} {selectedQuota.asset === "EUA" ? "cwEUA" : "cwKAU"}
                      </span>
                    </div>
                  </div>

                  {!selectedQuota.eligible ? (
                    <div className="flex items-start gap-2 rounded-xl border border-hold/30 bg-hold-soft p-3.5 text-[12.5px] text-hold">
                      <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                      <div>
                        <p className="font-semibold">온체인 검증 게이트에 의해 발행이 차단되었습니다.</p>
                        <p className="mt-1 opacity-90">{selectedQuota.blockReason}</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <label className="block rounded-xl border border-border bg-muted/40 px-3.5 py-3">
                        <span className="flex items-center justify-between text-[12px] text-muted-foreground">
                          <span>발행 수량</span>
                          <span className="font-mono font-medium text-foreground">
                            {selectedQuota.asset === "EUA" ? "cwEUA (tCO₂e)" : "cwKAU (tCO₂e)"}
                          </span>
                        </span>
                        <Input
                          inputMode="decimal"
                          value={issueTonnes}
                          onChange={(e) => setIssueTonnes(e.target.value.replace(/[^0-9.]/g, ""))}
                          placeholder="0.00"
                          className="mt-1 h-9 border-0 bg-transparent p-0 font-mono text-[22px] font-semibold shadow-none focus-visible:ring-0"
                        />
                      </label>

                      <div className="flex flex-wrap gap-1.5">
                        {[10, 25, 100].map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setIssueTonnes(String(Math.min(v, selectedQuota.remainingTonnes)))}
                            className="rounded-lg border border-border bg-card px-2.5 py-1 font-mono text-[11.5px] hover:border-wake/50 hover:text-wake"
                          >
                            {v} t
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setIssueTonnes(String(round2(selectedQuota.remainingTonnes * 0.25)))}
                          className="rounded-lg border border-border bg-card px-2.5 py-1 font-mono text-[11.5px] hover:border-wake/50 hover:text-wake"
                        >
                          잔여 25%
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[12px] font-medium text-muted-foreground">발행 수령처</p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setIssueDest("treasury")}
                            className={cn(
                              "rounded-xl border px-3 py-2.5 text-left text-[12px] transition-colors",
                              issueDest === "treasury"
                                ? "border-wake bg-wake-soft text-wake"
                                : "border-border bg-card text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <p className="font-semibold">시장 공급 금고</p>
                            <p className="mt-0.5 text-[11px] opacity-80">매입·차입 유동성 공급</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIssueDest("wallet")}
                            className={cn(
                              "rounded-xl border px-3 py-2.5 text-left text-[12px] transition-colors",
                              issueDest === "wallet"
                                ? "border-wake bg-wake-soft text-wake"
                                : "border-border bg-card text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <p className="font-semibold">내 지갑 직접 발행</p>
                            <p className="mt-0.5 text-[11px] opacity-80">보유·담보·소각 즉시 활용</p>
                          </button>
                        </div>
                      </div>

                      <Button
                        className="h-11 w-full rounded-xl bg-wake text-white hover:bg-wake/90"
                        disabled={busyAction !== null || !(Number(issueTonnes) > 0)}
                        onClick={() => void handleIssue()}
                      >
                        {busyAction === "issue"
                          ? "온체인 발행 실행 중…"
                          : `${fmtT(Number(issueTonnes) || 0)} ${selectedQuota.asset === "EUA" ? "cwEUA" : "cwKAU"} 발행하기`}
                      </Button>
                    </>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </TabsContent>

        {/* ================= TAB 2: SPOT BUY & RETIRE ================= */}
        <TabsContent value="trade" className="mt-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Spot Buy Card */}
            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold">배출권 현물 매입 (원자적 동시 결제)</h2>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    단일 Solana 트랜잭션에서 USDC 결제와 배출권 수령이 동시에 체결됩니다.
                  </p>
                </div>
                <span className="rounded-full bg-wake-soft px-2.5 py-0.5 font-mono text-[11px] font-medium text-wake">
                  수수료 0.25%
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {(["EUA", "KAU"] as const).map((asset) => (
                  <button
                    key={asset}
                    type="button"
                    onClick={() => setBuyAsset(asset)}
                    className={cn(
                      "rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                      buyAsset === asset
                        ? "border-wake bg-wake-soft"
                        : "border-border bg-card hover:border-wake/40",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[13px] font-semibold">
                        {asset === "EUA" ? "cwEUA" : "cwKAU"}
                      </span>
                      <span className="font-mono text-[12px] font-semibold">
                        {usd(overview.prices[asset].priceUsd, 2)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {asset === "EUA"
                        ? `EU ETS · 재고 ${fmtT(overview.vaults.euaTreasury)} t`
                        : `K-ETS · 재고 ${fmtT(overview.vaults.kauTreasury)} t`}
                    </p>
                  </button>
                ))}
              </div>

              <label className="mt-4 block rounded-xl border border-border bg-muted/40 px-3.5 py-3">
                <span className="flex items-center justify-between text-[12px] text-muted-foreground">
                  <span>매입 수량</span>
                  <span className="font-mono font-medium text-foreground">
                    {buyAsset === "EUA" ? "cwEUA" : "cwKAU"} (tCO₂e)
                  </span>
                </span>
                <Input
                  inputMode="decimal"
                  value={buyTonnes}
                  onChange={(e) => setBuyTonnes(e.target.value.replace(/[^0-9.]/g, ""))}
                  placeholder="0.00"
                  className="mt-1 h-9 border-0 bg-transparent p-0 font-mono text-[22px] font-semibold shadow-none focus-visible:ring-0"
                />
              </label>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[1, 2, 5, 10].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setBuyTonnes(String(v))}
                    className="rounded-lg border border-border bg-card px-2.5 py-1 font-mono text-[11.5px] hover:border-wake/50 hover:text-wake"
                  >
                    {v} t
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-1.5 rounded-xl border border-border/70 bg-muted/30 p-3.5 text-[12.5px]">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">적용 시세 ({overview.prices[buyAsset].asOf})</span>
                  <span className="font-mono tabular-nums">{usd(buyQuote.priceUsd, 2)} / t</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">거래 금액</span>
                  <span className="font-mono tabular-nums">{usd(buyQuote.subtotalUsd, 2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">거래 수수료 (0.25%)</span>
                  <span className="font-mono tabular-nums">{usd(buyQuote.feeUsd, 2)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 font-semibold">
                  <span>총 결제 금액</span>
                  <span className="font-mono text-[14px] tabular-nums">{buyQuote.totalUsd.toLocaleString("ko-KR")} USDC</span>
                </div>
              </div>

              <Button
                className="mt-4 h-11 w-full rounded-xl bg-wake text-white hover:bg-wake/90"
                disabled={busyAction !== null || buyQuote.tonnes <= 0}
                onClick={() =>
                  void runPreparedFlow(
                    "buy",
                    "/api/carbon/buy",
                    { wallet: wallet.address, asset: buyAsset, tonnes: buyQuote.tonnes },
                    `${fmtT(buyQuote.tonnes)} ${buyAsset === "EUA" ? "cwEUA" : "cwKAU"} 매입(${buyQuote.totalUsd.toLocaleString("ko-KR")} USDC)이 온체인 체결되었습니다.`,
                  )
                }
              >
                {!wallet.connected
                  ? "Privy 로그인 후 매입하기"
                  : busyAction === "buy"
                    ? "지갑 서명 및 온체인 체결 중…"
                    : `${fmtT(buyQuote.tonnes)} ${buyAsset === "EUA" ? "cwEUA" : "cwKAU"} 즉시 매입`}
              </Button>
            </div>

            {/* Retire / Burn Card */}
            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold">배출권 상쇄 영구 소각 (Retire)</h2>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    보유 중인 배출권을 온체인에서 영구 소각하고, Solana Memo 기반 상쇄 증명서를 기록합니다.
                  </p>
                </div>
                <Flame className="size-5 text-warn" />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {(["EUA", "KAU"] as const).map((asset) => {
                  const held = asset === "EUA" ? balances.eua : balances.kau;
                  return (
                    <button
                      key={asset}
                      type="button"
                      onClick={() => setRetireAsset(asset)}
                      className={cn(
                        "rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                        retireAsset === asset
                          ? "border-wake bg-wake-soft"
                          : "border-border bg-card hover:border-wake/40",
                      )}
                    >
                      <span className="font-mono text-[13px] font-semibold">
                        {asset === "EUA" ? "cwEUA" : "cwKAU"}
                      </span>
                      <p className="mt-0.5 font-mono text-[11.5px] text-muted-foreground">
                        내 보유: {wallet.connected ? `${fmtT(held)} t` : "—"}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 space-y-3">
                <label className="block rounded-xl border border-border bg-muted/40 px-3.5 py-2.5">
                  <span className="text-[11.5px] text-muted-foreground">영구 소각 수량 (tCO₂e)</span>
                  <Input
                    inputMode="decimal"
                    value={retireTonnes}
                    onChange={(e) => setRetireTonnes(e.target.value.replace(/[^0-9.]/g, ""))}
                    placeholder="1.00"
                    className="mt-0.5 h-8 border-0 bg-transparent p-0 font-mono text-[20px] font-semibold shadow-none focus-visible:ring-0"
                  />
                </label>

                <div>
                  <label className="text-[11.5px] font-medium text-muted-foreground">상쇄 수혜자 (선사·법인명)</label>
                  <Input
                    value={retireBeneficiary}
                    onChange={(e) => setRetireBeneficiary(e.target.value)}
                    placeholder="예: Sea-Cargo AS / HMM 주식회사"
                    className="mt-1 h-9 text-[13px]"
                  />
                </div>

                <div>
                  <label className="text-[11.5px] font-medium text-muted-foreground">상쇄 목적</label>
                  <Input
                    value={retirePurpose}
                    onChange={(e) => setRetirePurpose(e.target.value)}
                    placeholder="예: 2026년 EU ETS 해운 배출 상쇄"
                    className="mt-1 h-9 text-[13px]"
                  />
                </div>
              </div>

              <Button
                variant="outline"
                className="mt-5 h-11 w-full rounded-xl border-warn/40 text-foreground hover:bg-warn-soft"
                disabled={busyAction !== null || !(Number(retireTonnes) > 0)}
                onClick={() =>
                  void runPreparedFlow(
                    "retire",
                    "/api/carbon/retire",
                    {
                      wallet: wallet.address,
                      asset: retireAsset,
                      tonnes: Number(retireTonnes),
                      beneficiary: retireBeneficiary,
                      purpose: retirePurpose,
                    },
                    `${fmtT(Number(retireTonnes))} ${retireAsset === "EUA" ? "cwEUA" : "cwKAU"} 영구 소각 및 온체인 상쇄 증명이 완료되었습니다.`,
                  )
                }
              >
                <Flame className="size-4 text-warn" />
                {!wallet.connected
                  ? "Privy 로그인 후 소각하기"
                  : busyAction === "retire"
                    ? "소각 서명 및 확정 중…"
                    : `${fmtT(Number(retireTonnes) || 0)} ${retireAsset === "EUA" ? "cwEUA" : "cwKAU"} 영구 소각`}
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* ================= TAB 3: COLLATERALIZED BORROW & REPAY ================= */}
        <TabsContent value="borrow" className="mt-6 space-y-6">
          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            {/* Left Borrow Form */}
            <div className="surface-card rounded-2xl p-5">
              <h2 className="text-[16px] font-semibold">양방향 담보 차입</h2>
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                규제 납부용 배출권 현물 차입(USDC 담보)과 보유 배출권 담보 운전자금(USDC) 차입을 모두 지원합니다.
              </p>

              {/* Direction Switcher */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => switchBorrowDirection("borrow-credit")}
                  className={cn(
                    "rounded-xl border px-3 py-2.5 text-left transition-colors",
                    borrowDirection === "borrow-credit"
                      ? "border-wake bg-wake-soft text-wake"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  <p className="text-[12.5px] font-semibold">배출권 현물 차입</p>
                  <p className="mt-0.5 text-[11px] opacity-85">
                    USDC 담보 → 배출권 차입 · 연 {(CREDIT_BORROW_APR * 100).toFixed(1)}%
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => switchBorrowDirection("borrow-usdc")}
                  className={cn(
                    "rounded-xl border px-3 py-2.5 text-left transition-colors",
                    borrowDirection === "borrow-usdc"
                      ? "border-wake bg-wake-soft text-wake"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  <p className="text-[12.5px] font-semibold">배출권 담보 USDC 차입</p>
                  <p className="mt-0.5 text-[11px] opacity-85">
                    배출권 담보 → USDC 차입 · 연 {(USDC_BORROW_APR * 100).toFixed(1)}%
                  </p>
                </button>
              </div>

              {/* Asset Switcher */}
              <div className="mt-3 flex gap-2">
                {(["EUA", "KAU"] as const).map((asset) => (
                  <button
                    key={asset}
                    type="button"
                    onClick={() => switchBorrowAsset(asset)}
                    className={cn(
                      "flex-1 rounded-lg border px-3 py-1.5 font-mono text-[12px] font-medium transition-colors",
                      borrowAsset === asset
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {asset === "EUA" ? "cwEUA (EU ETS)" : "cwKAU (K-ETS)"} · {usd(overview.prices[asset].priceUsd, 2)}
                  </button>
                ))}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="block rounded-xl border border-border bg-muted/40 px-3.5 py-2.5">
                  <span className="flex items-center justify-between text-[11.5px] text-muted-foreground">
                    <span>{borrowDirection === "borrow-credit" ? "차입 배출권 수량" : "담보 배출권 수량"}</span>
                    <span className="font-mono text-foreground">{borrowAsset === "EUA" ? "cwEUA" : "cwKAU"}</span>
                  </span>
                  <Input
                    inputMode="decimal"
                    value={borrowDirection === "borrow-credit" ? borrowAmount : collateralAmount}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9.]/g, "");
                      if (borrowDirection === "borrow-credit") setBorrowAmount(val);
                      else setCollateralAmount(val);
                    }}
                    className="mt-0.5 h-8 border-0 bg-transparent p-0 font-mono text-[20px] font-semibold shadow-none focus-visible:ring-0"
                  />
                </label>

                <label className="block rounded-xl border border-border bg-muted/40 px-3.5 py-2.5">
                  <span className="flex items-center justify-between text-[11.5px] text-muted-foreground">
                    <span>{borrowDirection === "borrow-credit" ? "예치 담보 USDC" : "차입 USDC 금액"}</span>
                    <span className="font-mono text-foreground">USDC</span>
                  </span>
                  <Input
                    inputMode="decimal"
                    value={borrowDirection === "borrow-credit" ? collateralAmount : borrowAmount}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9.]/g, "");
                      if (borrowDirection === "borrow-credit") setCollateralAmount(val);
                      else setBorrowAmount(val);
                    }}
                    className="mt-0.5 h-8 border-0 bg-transparent p-0 font-mono text-[20px] font-semibold shadow-none focus-visible:ring-0"
                  />
                </label>
              </div>

              {/* Quick LTV Presets */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                <span className="text-muted-foreground">목표 LTV 자동 계산:</span>
                {(borrowDirection === "borrow-credit" ? [0.5, 0.6, 0.68] : [0.4, 0.55, 0.63]).map((ltv) => (
                  <button
                    key={ltv}
                    type="button"
                    onClick={() => applyBorrowPreset(ltv)}
                    className="rounded-lg border border-border bg-card px-2 py-0.5 font-mono hover:border-wake/50 hover:text-wake"
                  >
                    {Math.round(ltv * 100)}%
                  </button>
                ))}
              </div>

              {/* Risk Metrics Summary */}
              <div className="mt-4 space-y-2 rounded-xl border border-border/80 bg-muted/30 p-3.5 text-[12.5px]">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">현재 LTV / 최대 LTV</span>
                  <span
                    className={cn(
                      "font-mono font-semibold tabular-nums",
                      activeBorrowQuote.valid ? "text-foreground" : "text-hold",
                    )}
                  >
                    {fmtPct(activeBorrowQuote.ltv)} / {fmtPct(activeBorrowQuote.maxLtv)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      activeBorrowQuote.valid ? "bg-wake" : "bg-hold",
                    )}
                    style={{ width: `${Math.min(100, activeBorrowQuote.ltv * 100)}%` }}
                  />
                </div>
                <div className="flex justify-between pt-1">
                  <span className="text-muted-foreground">헬스팩터 (청산 기준 {fmtPct(activeBorrowQuote.liqLtv)})</span>
                  <span
                    className={cn(
                      "font-mono font-semibold tabular-nums",
                      activeBorrowQuote.healthFactor >= 1.25 ? "text-ok" : "text-hold",
                    )}
                  >
                    {activeBorrowQuote.healthFactor > 0 ? activeBorrowQuote.healthFactor.toFixed(2) : "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">적용 금리 (APR)</span>
                  <span className="font-mono tabular-nums">
                    연 {(activeBorrowQuote.apr * 100).toFixed(1)}%
                  </span>
                </div>
                {activeBorrowQuote.reason ? (
                  <p className="pt-1 text-[12px] text-hold">{activeBorrowQuote.reason}</p>
                ) : null}
              </div>

              <Button
                className="mt-4 h-11 w-full rounded-xl bg-wake text-white hover:bg-wake/90"
                disabled={busyAction !== null || !activeBorrowQuote.valid}
                onClick={() =>
                  void runPreparedFlow(
                    "borrow",
                    "/api/carbon/borrow",
                    {
                      wallet: wallet.address,
                      direction: borrowDirection,
                      asset: borrowAsset,
                      borrowAmount: Number(borrowAmount),
                      collateralAmount: Number(collateralAmount),
                    },
                    borrowDirection === "borrow-credit"
                      ? `담보 ${Number(collateralAmount).toLocaleString("ko-KR")} USDC 예치 및 ${fmtT(Number(borrowAmount))} ${borrowAsset === "EUA" ? "cwEUA" : "cwKAU"} 차입이 온체인 실행되었습니다.`
                      : `담보 ${fmtT(Number(collateralAmount))} ${borrowAsset === "EUA" ? "cwEUA" : "cwKAU"} 예치 및 ${Number(borrowAmount).toLocaleString("ko-KR")} USDC 차입이 온체인 실행되었습니다.`,
                  )
                }
              >
                {!wallet.connected
                  ? "Privy 로그인 후 차입 실행"
                  : busyAction === "borrow"
                    ? "담보 에스크로 서명 및 실행 중…"
                    : borrowDirection === "borrow-credit"
                      ? `담보 예치 및 ${borrowAsset === "EUA" ? "cwEUA" : "cwKAU"} 차입 실행`
                      : "배출권 담보 예치 및 USDC 차입 실행"}
              </Button>
            </div>

            {/* Right Active Loans & Repay Panel */}
            <div className="surface-card flex flex-col rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[16px] font-semibold">내 활성 차입 포지션 ({myActiveLoans.length})</h2>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    원리금을 상환하면 에스크로 금고에 예치된 담보가 동일 트랜잭션에서 즉시 반환됩니다.
                  </p>
                </div>
              </div>

              {!wallet.connected ? (
                <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border p-8 text-center">
                  <Wallet className="size-7 text-muted-foreground" />
                  <p className="mt-2.5 text-[13.5px] font-medium">지갑을 연결하면 내 차입 포지션과 상환 버튼이 표시됩니다.</p>
                  <Button size="sm" className="mt-3 bg-wake text-white hover:bg-wake/90" onClick={() => wallet.login()}>
                    Privy 로그인 · 지갑 연결
                  </Button>
                </div>
              ) : myActiveLoans.length === 0 ? (
                <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border p-8 text-center">
                  <p className="text-[13.5px] text-muted-foreground">
                    현재 진행 중인 차입 포지션이 없습니다. 좌측에서 USDC 또는 보유 배출권을 담보로 차입을 실행해 보세요.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {myActiveLoans.map((loan) => {
                    const sym = loan.asset === "EUA" ? "cwEUA" : "cwKAU";
                    return (
                      <div key={loan.id} className="rounded-xl border border-border bg-muted/25 p-4 text-[12.5px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[12px] font-semibold">
                            {loan.id} · {loan.direction === "borrow-credit" ? `${sym} 현물 차입` : `${sym} 담보 USDC 차입`}
                          </span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 font-mono text-[11px] font-medium",
                              loan.healthFactor >= 1.25 ? "bg-ok-soft text-ok" : "bg-hold-soft text-hold",
                            )}
                          >
                            HF {loan.healthFactor.toFixed(2)} · LTV {fmtPct(loan.currentLtv)}
                          </span>
                        </div>
                        <div className="mt-2.5 grid grid-cols-2 gap-2 text-[12px]">
                          <div>
                            <p className="text-muted-foreground">차입 원금</p>
                            <p className="font-mono font-semibold">
                              {loan.direction === "borrow-credit"
                                ? `${fmtT(loan.borrowedTonnes)} ${sym}`
                                : `${loan.borrowedUsdc.toLocaleString("ko-KR")} USDC`}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">예치 담보</p>
                            <p className="font-mono font-semibold">
                              {loan.direction === "borrow-credit"
                                ? `${loan.collateralUsdc.toLocaleString("ko-KR")} USDC`
                                : `${fmtT(loan.collateralTonnes)} ${sym}`}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">누적 이자 (연 {(loan.apr * 100).toFixed(1)}%)</p>
                            <p className="font-mono font-semibold">{loan.accruedInterestUsd.toFixed(2)} USDC</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">현재 평가 부채</p>
                            <p className="font-mono font-semibold">{usd(loan.debtValueUsd, 2)}</p>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                          <a
                            href={explorerTx(loan.openTxSignature)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 font-mono text-[11.5px] text-muted-foreground hover:text-wake"
                          >
                            차입 거래 <ArrowUpRight className="size-3" />
                          </a>
                          <Button
                            size="sm"
                            className="h-8 rounded-lg bg-ok text-white hover:bg-ok/90"
                            disabled={busyAction !== null}
                            onClick={() =>
                              void runPreparedFlow(
                                `repay-${loan.id}`,
                                "/api/carbon/repay",
                                { wallet: wallet.address, loanId: loan.id },
                                `${loan.id} 원리금 상환 및 담보 전액 회수가 온체인 완료되었습니다.`,
                              )
                            }
                          >
                            {busyAction === `repay-${loan.id}` ? "상환 처리 중…" : "전액 상환 및 담보 회수"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Protocol Risk Parameters Note */}
              <div className="mt-4 rounded-xl border border-border/70 bg-muted/20 p-3 text-[11.5px] text-muted-foreground">
                <p>
                  • <strong className="text-foreground">배출권 현물 차입</strong>: 최대 LTV {fmtPct(CREDIT_BORROW_MAX_LTV)} · 청산 {fmtPct(CREDIT_BORROW_LIQ_LTV)} · 연 {(CREDIT_BORROW_APR * 100).toFixed(1)}%
                </p>
                <p className="mt-1">
                  • <strong className="text-foreground">배출권 담보 USDC 차입</strong>: 최대 LTV {fmtPct(USDC_BORROW_MAX_LTV)} · 청산 {fmtPct(USDC_BORROW_LIQ_LTV)} · 연 {(USDC_BORROW_APR * 100).toFixed(1)}%
                </p>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* ================= TAB 4: ON-CHAIN AUDIT LEDGER ================= */}
        <TabsContent value="ledger" className="mt-6 space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Issuances Ledger */}
            <div className="surface-card overflow-hidden rounded-2xl">
              <div className="border-b border-border px-5 py-3.5">
                <h3 className="text-[14.5px] font-semibold">발행 기록 ({overview.issuances.length})</h3>
              </div>
              <div className="divide-y divide-border text-[12.5px]">
                {overview.issuances.slice(0, 10).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <p className="font-medium">
                        {item.poolName} ·{" "}
                        <span className="font-mono text-wake">
                          +{fmtT(item.tonnes)} {item.asset === "EUA" ? "cwEUA" : "cwKAU"}
                        </span>
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {item.destination === "treasury" ? "시장 공급 금고" : `지갑 ${truncateAddress(item.recipient)}`} · {item.createdAt.slice(0, 16).replace("T", " ")}
                      </p>
                    </div>
                    <a
                      href={explorerTx(item.txSignature)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11.5px] text-muted-foreground hover:text-wake"
                    >
                      Explorer <ArrowUpRight className="size-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>

            {/* Spot Trades & Retirements Ledger */}
            <div className="surface-card overflow-hidden rounded-2xl">
              <div className="border-b border-border px-5 py-3.5">
                <h3 className="text-[14.5px] font-semibold">
                  매입 ({overview.trades.length}) · 영구 소각 ({overview.retirements.length}) · 차입 ({overview.loans.length})
                </h3>
              </div>
              <div className="divide-y divide-border text-[12.5px]">
                {overview.trades.length === 0 && overview.retirements.length === 0 && overview.loans.length === 0 ? (
                  <p className="px-5 py-8 text-center text-muted-foreground">
                    아직 체결된 매입·소각·차입 내역이 없습니다. 위 탭에서 첫 온체인 거래를 실행해 보세요.
                  </p>
                ) : (
                  <>
                    {overview.trades.slice(0, 6).map((t) => (
                      <div key={t.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div>
                          <p className="font-medium">
                            매입 · {fmtT(t.tonnes)} {t.asset === "EUA" ? "cwEUA" : "cwKAU"} ({usd(t.totalUsd, 2)})
                          </p>
                          <p className="text-[11.5px] text-muted-foreground">
                            {truncateAddress(t.wallet)} · 단가 {usd(t.priceUsd, 2)}/t
                          </p>
                        </div>
                        <a
                          href={explorerTx(t.txSignature)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11.5px] text-muted-foreground hover:text-wake"
                        >
                          Explorer <ArrowUpRight className="size-3" />
                        </a>
                      </div>
                    ))}
                    {overview.retirements.slice(0, 6).map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div>
                          <p className="font-medium">
                            영구 소각 · {fmtT(r.tonnes)} {r.asset === "EUA" ? "cwEUA" : "cwKAU"} ({r.beneficiary})
                          </p>
                          <p className="text-[11.5px] text-muted-foreground">{r.purpose}</p>
                        </div>
                        <a
                          href={explorerTx(r.txSignature)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11.5px] text-muted-foreground hover:text-wake"
                        >
                          Explorer <ArrowUpRight className="size-3" />
                        </a>
                      </div>
                    ))}
                    {overview.loans.slice(0, 6).map((l) => (
                      <div key={l.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div>
                          <p className="font-medium">
                            {l.status === "repaid" ? "상환 완료" : "차입 진행"} · {l.id} (
                            {l.direction === "borrow-credit"
                              ? `${fmtT(l.borrowedTonnes)} ${l.asset === "EUA" ? "cwEUA" : "cwKAU"}`
                              : `${l.borrowedUsdc.toLocaleString("ko-KR")} USDC`}
                            )
                          </p>
                          <p className="text-[11.5px] text-muted-foreground">
                            {truncateAddress(l.borrower)} · 담보{" "}
                            {l.direction === "borrow-credit"
                              ? `${l.collateralUsdc.toLocaleString("ko-KR")} USDC`
                              : `${fmtT(l.collateralTonnes)} ${l.asset === "EUA" ? "cwEUA" : "cwKAU"}`}
                          </p>
                        </div>
                        <a
                          href={explorerTx(l.repayTxSignature ?? l.openTxSignature)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11.5px] text-muted-foreground hover:text-wake"
                        >
                          Explorer <ArrowUpRight className="size-3" />
                        </a>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
