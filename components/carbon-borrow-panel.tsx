"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Wallet } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { explorerTx } from "@/lib/chain/program";
import { usd } from "@/lib/format";
import {
  CREDIT_BORROW_APR,
  CREDIT_BORROW_LIQ_LTV,
  CREDIT_BORROW_MAX_LTV,
  SHARE_LIQ_LTV,
  SHARE_MAX_LTV,
  SHARE_TO_CREDIT_APR,
  SHARE_TO_USDC_APR,
  USDC_BORROW_APR,
  USDC_BORROW_LIQ_LTV,
  USDC_BORROW_MAX_LTV,
  quoteBorrowCredit,
  quoteBorrowUsdc,
  quoteShareToCredit,
  quoteShareToUsdc,
  round2,
} from "@/lib/carbon/math";
import type { CarbonAsset, CarbonOverview, EnrichedLoan, LoanDirection, SharePoolId } from "@/lib/carbon/types";

export const SHARE_POOL_ORDER: SharePoolId[] = ["sc-connector", "estraden", "pyxis-ocean", "busan-amp"];

function fmtT(n: number) {
  return n.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
}

function fmtPct(ratio: number) {
  return `${(ratio * 100).toFixed(1)}%`;
}

export function loanDirectionLabel(
  direction: LoanDirection,
  asset: CarbonAsset,
  shareSymbol?: string,
) {
  const creditSym = asset === "EUA" ? "cwEUA" : "cwKAU";
  const shareSym = shareSymbol || "SCC";
  switch (direction) {
    case "share-to-credit":
      return `${shareSym} 담보 → ${creditSym} 차입`;
    case "share-to-usdc":
      return `${shareSym} 담보 → USDC 차입`;
    case "borrow-credit":
      return `USDC 담보 → ${creditSym} 차입`;
    case "borrow-usdc":
      return `${creditSym} 담보 → USDC 차입`;
  }
}

export function CarbonBorrowPanel({
  overview,
  walletAddress,
  walletConnected,
  shareBalances,
  myActiveLoans,
  busyAction,
  onLogin,
  onRunPreparedFlow,
}: {
  overview: CarbonOverview;
  walletAddress: string | null;
  walletConnected: boolean;
  shareBalances: Record<SharePoolId, number>;
  myActiveLoans: EnrichedLoan[];
  busyAction: string | null;
  onLogin: () => void;
  onRunPreparedFlow: (
    actionName: string,
    prepareUrl: string,
    payload: Record<string, unknown>,
    successMsg: string,
  ) => Promise<void>;
}) {
  const [direction, setDirection] = useState<LoanDirection>("share-to-credit");
  const [asset, setAsset] = useState<CarbonAsset>("EUA");
  const [sharePoolId, setSharePoolId] = useState<SharePoolId>("sc-connector");
  const [borrowAmount, setBorrowAmount] = useState<string>("1");
  const [collateralAmount, setCollateralAmount] = useState<string>("190");

  const euaPrice = overview.prices.EUA.priceUsd;
  const kauPrice = overview.prices.KAU.priceUsd;
  const unitPrice = asset === "EUA" ? euaPrice : kauPrice;
  const activeShareCfg = overview.config.shareCollaterals?.[sharePoolId];
  const activeShareSymbol = activeShareCfg?.symbol ?? "SCC";
  const activeShareBalance = shareBalances[sharePoolId] ?? 0;

  const isShareCollat = direction === "share-to-credit" || direction === "share-to-usdc";
  const borrowsCredit = direction === "borrow-credit" || direction === "share-to-credit";

  const quote = (() => {
    const bAmt = Number(borrowAmount);
    const cAmt = Number(collateralAmount);
    if (direction === "borrow-credit") return quoteBorrowCredit(bAmt, cAmt, unitPrice);
    if (direction === "borrow-usdc") return quoteBorrowUsdc(cAmt, bAmt, unitPrice);
    if (direction === "share-to-credit") {
      return quoteShareToCredit(bAmt, cAmt, unitPrice, activeShareCfg?.unitPriceUsd ?? 1.0);
    }
    return quoteShareToUsdc(cAmt, bAmt, activeShareCfg?.unitPriceUsd ?? 1.0);
  })();

  function applyPreset(targetLtv: number) {
    if (direction === "borrow-credit" || direction === "share-to-credit") {
      const qty = Number(borrowAmount) > 0 ? Number(borrowAmount) : 1;
      if (!(Number(borrowAmount) > 0)) setBorrowAmount(String(qty));
      setCollateralAmount(String(round2((qty * unitPrice) / targetLtv)));
    } else if (direction === "borrow-usdc") {
      const collatT = Number(collateralAmount) > 0 ? Number(collateralAmount) : 5;
      if (!(Number(collateralAmount) > 0)) setCollateralAmount(String(collatT));
      setBorrowAmount(String(round2(collatT * unitPrice * targetLtv)));
    } else {
      const collatS = Number(collateralAmount) > 0 ? Number(collateralAmount) : 200;
      if (!(Number(collateralAmount) > 0)) setCollateralAmount(String(collatS));
      setBorrowAmount(String(round2(collatS * targetLtv)));
    }
  }

  function switchDirection(next: LoanDirection) {
    setDirection(next);
    const price = asset === "EUA" ? euaPrice : kauPrice;
    if (next === "borrow-credit") {
      const qty = asset === "EUA" ? 5 : 20;
      setBorrowAmount(String(qty));
      setCollateralAmount(String(round2((qty * price) / 0.6)));
    } else if (next === "borrow-usdc") {
      const collatT = asset === "EUA" ? 5 : 20;
      setCollateralAmount(String(collatT));
      setBorrowAmount(String(round2(collatT * price * 0.55)));
    } else if (next === "share-to-credit") {
      const qty = asset === "EUA" ? 1 : 10;
      setBorrowAmount(String(qty));
      setCollateralAmount(String(round2((qty * price) / 0.5)));
    } else {
      setCollateralAmount("200");
      setBorrowAmount("100");
    }
  }

  function switchAsset(next: CarbonAsset) {
    setAsset(next);
    const price = next === "EUA" ? euaPrice : kauPrice;
    if (direction === "borrow-credit") {
      const qty = next === "EUA" ? 5 : 20;
      setBorrowAmount(String(qty));
      setCollateralAmount(String(round2((qty * price) / 0.6)));
    } else if (direction === "borrow-usdc") {
      const collatT = next === "EUA" ? 5 : 20;
      setCollateralAmount(String(collatT));
      setBorrowAmount(String(round2(collatT * price * 0.55)));
    } else if (direction === "share-to-credit") {
      const qty = next === "EUA" ? 1 : 10;
      setBorrowAmount(String(qty));
      setCollateralAmount(String(round2((qty * price) / 0.5)));
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
      <div className="surface-card rounded-2xl p-5">
        <h2 className="text-[16px] font-semibold">다중 담보 차입 (설비 증서 RWA · USDC · 배출권)</h2>
        <p className="mt-0.5 text-[12.5px] text-muted-foreground">
          보유 중인 Clearwake 설비 리스 증서를 매도하지 않고 담보로 맡겨 배출권 또는 운전자금(USDC)을 차입할 수 있습니다.
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => switchDirection("share-to-credit")}
            className={cn(
              "rounded-xl border px-3 py-2.5 text-left transition-colors",
              direction === "share-to-credit"
                ? "border-wake bg-wake-soft text-wake"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <div className="flex items-center justify-between gap-1">
              <p className="text-[12.5px] font-semibold">설비 증서 → 배출권 차입</p>
              <span className="rounded bg-wake/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-wake">
                RWA
              </span>
            </div>
            <p className="mt-0.5 text-[11px] opacity-85">
              $SCC·$EST 등 담보 → 배출권 · 연 {(SHARE_TO_CREDIT_APR * 100).toFixed(1)}% (가정)
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchDirection("share-to-usdc")}
            className={cn(
              "rounded-xl border px-3 py-2.5 text-left transition-colors",
              direction === "share-to-usdc"
                ? "border-wake bg-wake-soft text-wake"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <div className="flex items-center justify-between gap-1">
              <p className="text-[12.5px] font-semibold">설비 증서 → USDC 차입</p>
              <span className="rounded bg-wake/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-wake">
                RWA
              </span>
            </div>
            <p className="mt-0.5 text-[11px] opacity-85">
              $SCC·$EST 등 담보 → USDC · 연 {(SHARE_TO_USDC_APR * 100).toFixed(1)}% (가정)
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchDirection("borrow-credit")}
            className={cn(
              "rounded-xl border px-3 py-2.5 text-left transition-colors",
              direction === "borrow-credit"
                ? "border-wake bg-wake-soft text-wake"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <p className="text-[12.5px] font-semibold">USDC → 배출권 현물 차입</p>
            <p className="mt-0.5 text-[11px] opacity-85">
              현금 담보 → 배출권 대차 · 연 {(CREDIT_BORROW_APR * 100).toFixed(1)}% (가정)
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchDirection("borrow-usdc")}
            className={cn(
              "rounded-xl border px-3 py-2.5 text-left transition-colors",
              direction === "borrow-usdc"
                ? "border-wake bg-wake-soft text-wake"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <p className="text-[12.5px] font-semibold">배출권 → USDC 차입</p>
            <p className="mt-0.5 text-[11px] opacity-85">
              cwEUA·cwKAU 담보 → USDC · 연 {(USDC_BORROW_APR * 100).toFixed(1)}% (가정)
            </p>
          </button>
        </div>

        {isShareCollat ? (
          <div className="mt-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="font-medium text-muted-foreground">담보 설비 증서 선택 (발행 액면가 $1.00 기준 · 시장가 아님)</span>
              <Link href={`/pools/${sharePoolId}`} className="text-wake hover:underline">
                {activeShareSymbol} 매입하기 →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {SHARE_POOL_ORDER.map((pid) => {
                const cfg = overview.config.shareCollaterals?.[pid];
                if (!cfg) return null;
                const bal = shareBalances[pid] ?? 0;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setSharePoolId(pid)}
                    className={cn(
                      "rounded-lg border px-2.5 py-2 text-left transition-colors",
                      sharePoolId === pid
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-card hover:border-wake/50",
                    )}
                  >
                    <p className="font-mono text-[12px] font-semibold">${cfg.symbol}</p>
                    <p className={cn("mt-0.5 font-mono text-[11px]", sharePoolId === pid ? "opacity-80" : "text-muted-foreground")}>
                      보유 {walletConnected ? fmtT(bal) : "—"}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {direction !== "share-to-usdc" ? (
          <div className="mt-3 flex gap-2">
            {(["EUA", "KAU"] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => switchAsset(a)}
                className={cn(
                  "flex-1 rounded-lg border px-3 py-1.5 font-mono text-[12px] font-medium transition-colors",
                  asset === a
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {a === "EUA" ? "cwEUA (EU ETS)" : "cwKAU (K-ETS)"} · {usd(overview.prices[a].priceUsd, 2)}
              </button>
            ))}
          </div>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block rounded-xl border border-border bg-muted/40 px-3.5 py-2.5">
            <span className="flex items-center justify-between text-[11.5px] text-muted-foreground">
              <span>
                {isShareCollat
                  ? "담보 설비 증서 수량"
                  : direction === "borrow-credit"
                    ? "예치 담보 USDC"
                    : "담보 배출권 수량"}
              </span>
              <span className="font-mono text-foreground">
                {isShareCollat
                  ? activeShareSymbol
                  : direction === "borrow-credit"
                    ? "USDC"
                    : asset === "EUA"
                      ? "cwEUA"
                      : "cwKAU"}
              </span>
            </span>
            <Input
              inputMode="decimal"
              value={collateralAmount}
              onChange={(e) => setCollateralAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              className="mt-0.5 h-8 border-0 bg-transparent p-0 font-mono text-[20px] font-semibold shadow-none focus-visible:ring-0"
            />
            {isShareCollat && walletConnected ? (
              <span className="text-[11px] text-muted-foreground">
                보유 가능: {fmtT(activeShareBalance)} {activeShareSymbol}
              </span>
            ) : null}
          </label>

          <label className="block rounded-xl border border-border bg-muted/40 px-3.5 py-2.5">
            <span className="flex items-center justify-between text-[11.5px] text-muted-foreground">
              <span>{borrowsCredit ? "차입 배출권 수량" : "차입 USDC 금액"}</span>
              <span className="font-mono text-foreground">
                {borrowsCredit ? (asset === "EUA" ? "cwEUA" : "cwKAU") : "USDC"}
              </span>
            </span>
            <Input
              inputMode="decimal"
              value={borrowAmount}
              onChange={(e) => setBorrowAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              className="mt-0.5 h-8 border-0 bg-transparent p-0 font-mono text-[20px] font-semibold shadow-none focus-visible:ring-0"
            />
          </label>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
          <span className="text-muted-foreground">목표 LTV 자동 계산:</span>
          {(isShareCollat
            ? [0.4, 0.5, 0.58]
            : direction === "borrow-credit"
              ? [0.5, 0.6, 0.68]
              : [0.4, 0.55, 0.63]
          ).map((ltv) => (
            <button
              key={ltv}
              type="button"
              onClick={() => applyPreset(ltv)}
              className="rounded-lg border border-border bg-card px-2 py-0.5 font-mono hover:border-wake/50 hover:text-wake"
            >
              {Math.round(ltv * 100)}%
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-2 rounded-xl border border-border/80 bg-muted/30 p-3.5 text-[12.5px]">
          <div className="flex justify-between">
            <span className="text-muted-foreground">현재 LTV / 최대 LTV</span>
            <span className={cn("font-mono font-semibold tabular-nums", quote.valid ? "text-foreground" : "text-hold")}>
              {fmtPct(quote.ltv)} / {fmtPct(quote.maxLtv)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full transition-all", quote.valid ? "bg-wake" : "bg-hold")}
              style={{ width: `${Math.min(100, quote.ltv * 100)}%` }}
            />
          </div>
          <div className="flex justify-between pt-1">
            <span className="text-muted-foreground">헬스팩터 (청산 기준 {fmtPct(quote.liqLtv)} · 가정/자동청산 미구동)</span>
            <span className={cn("font-mono font-semibold tabular-nums", quote.healthFactor >= 1.25 ? "text-ok" : "text-hold")}>
              {quote.healthFactor > 0 ? quote.healthFactor.toFixed(2) : "—"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">적용 금리 (시뮬레이션 가정)</span>
            <span className="font-mono tabular-nums">연 {(quote.apr * 100).toFixed(1)}%</span>
          </div>
          {quote.reason ? <p className="pt-1 text-[12px] text-hold">{quote.reason}</p> : null}
        </div>

        <Button
          className="mt-4 h-11 w-full rounded-xl bg-wake text-white hover:bg-wake/90"
          disabled={busyAction !== null || !quote.valid}
          onClick={() =>
            void onRunPreparedFlow(
              "borrow",
              "/api/carbon/borrow",
              {
                wallet: walletAddress,
                direction,
                asset,
                borrowAmount: Number(borrowAmount),
                collateralAmount: Number(collateralAmount),
                sharePoolId: isShareCollat ? sharePoolId : undefined,
              },
              `${loanDirectionLabel(direction, asset, activeShareSymbol)} 온체인 체결이 완료되었습니다.`,
            )
          }
        >
          {!walletConnected
            ? "Privy 로그인 후 차입 실행"
            : busyAction === "borrow"
              ? "담보 에스크로 서명 및 실행 중…"
              : `${loanDirectionLabel(direction, asset, activeShareSymbol)} 실행`}
        </Button>
      </div>

      <div className="surface-card flex flex-col rounded-2xl p-5">
        <div>
          <h2 className="text-[16px] font-semibold">내 활성 차입 포지션 ({myActiveLoans.length})</h2>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            담보는 운영자 공동서명 에스크로 금고에 보관되며, 원리금 상환 시 동일 트랜잭션에서 즉시 반환됩니다. (자동 청산 미구동)
          </p>
        </div>

        {!walletConnected ? (
          <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border p-8 text-center">
            <Wallet className="size-7 text-muted-foreground" />
            <p className="mt-2.5 text-[13.5px] font-medium">지갑을 연결하면 내 차입 포지션과 상환 버튼이 표시됩니다.</p>
            <Button size="sm" className="mt-3 bg-wake text-white hover:bg-wake/90" onClick={onLogin}>
              Privy 로그인 · 지갑 연결
            </Button>
          </div>
        ) : myActiveLoans.length === 0 ? (
          <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border p-8 text-center">
            <p className="text-[13.5px] text-muted-foreground">
              현재 진행 중인 차입 포지션이 없습니다. 좌측에서 보유 설비 증서($SCC 등), USDC, 또는 배출권을 담보로 차입을 실행해 보세요.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {myActiveLoans.map((loan) => {
              const sym = loan.asset === "EUA" ? "cwEUA" : "cwKAU";
              const bCredit = loan.direction === "borrow-credit" || loan.direction === "share-to-credit";
              const uShare = loan.direction === "share-to-credit" || loan.direction === "share-to-usdc";
              return (
                <div key={loan.id} className="rounded-xl border border-border bg-muted/25 p-4 text-[12.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12px] font-semibold">
                      {loan.id} · {loanDirectionLabel(loan.direction, loan.asset, loan.collateralShareSymbol)}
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
                        {bCredit ? `${fmtT(loan.borrowedTonnes)} ${sym}` : `${loan.borrowedUsdc.toLocaleString("ko-KR")} USDC`}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">예치 담보</p>
                      <p className="font-mono font-semibold">
                        {uShare
                          ? `${fmtT(loan.collateralShares ?? 0)} ${loan.collateralShareSymbol ?? "SCC"}`
                          : loan.direction === "borrow-credit"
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
                        void onRunPreparedFlow(
                          `repay-${loan.id}`,
                          "/api/carbon/repay",
                          { wallet: walletAddress, loanId: loan.id },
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

        <div className="mt-4 space-y-1 rounded-xl border border-border/70 bg-muted/20 p-3 text-[11.5px] text-muted-foreground">
          <p>
            • <strong className="text-foreground">설비 리스 증서 RWA 담보</strong>: 최대 LTV {fmtPct(SHARE_MAX_LTV)} · 청산 {fmtPct(SHARE_LIQ_LTV)} · 배출권 연 {(SHARE_TO_CREDIT_APR * 100).toFixed(1)}% (가정) / USDC 연 {(SHARE_TO_USDC_APR * 100).toFixed(1)}% (가정)
          </p>
          <p>
            • <strong className="text-foreground">USDC 담보 배출권 차입</strong>: 최대 LTV {fmtPct(CREDIT_BORROW_MAX_LTV)} · 청산 {fmtPct(CREDIT_BORROW_LIQ_LTV)} · 연 {(CREDIT_BORROW_APR * 100).toFixed(1)}% (가정)
          </p>
          <p>
            • <strong className="text-foreground">배출권 담보 USDC 차입</strong>: 최대 LTV {fmtPct(USDC_BORROW_MAX_LTV)} · 청산 {fmtPct(USDC_BORROW_LIQ_LTV)} · 연 {(USDC_BORROW_APR * 100).toFixed(1)}% (가정)
          </p>
        </div>
      </div>
    </div>
  );
}
