"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Bell, ChevronDown, Globe } from "lucide-react";
import { AbstractPlayer } from "@/components/art";
import { BasisPanel } from "@/components/basis-panel";
import { DevnetBuy } from "@/components/devnet-buy";
import { MarketBoard, useMarket } from "@/components/market-board";
import { HoldingsTable } from "@/components/holdings-table";
import { PoolMark, SamplePill, UsdcMark } from "@/components/marks";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { onChain, poolHeadline, publicReports, shownRaise } from "@/lib/display";
import { getPool } from "@/lib/data";
import { useDemo } from "@/lib/demo-state";
import { useWallet } from "@/lib/wallet";
import { PLATFORM_FEE } from "@/lib/basis";
import { percent, tonnes, usd, usdWhole } from "@/lib/format";
import { legalParagraphs } from "@/lib/labels";
import { resolveReport, heldReport } from "@/lib/resolve";
import { cn } from "cn";

const tabs = [
  { id: "overview", label: "개요" },
  { id: "label", label: "권리·위험 공시" },
  { id: "oracle", label: "감축 검증" },
  { id: "legal", label: "법적 구조" },
  { id: "basis", label: "산출 근거" },
];

function subscribeTab() {
  return () => {};
}

function readTab() {
  const requested = new URLSearchParams(window.location.search).get("tab");
  return requested && tabs.some((item) => item.id === requested) ? requested : "overview";
}

function serverTab() {
  return "overview";
}

export function PoolDetail({ poolId }: { poolId: string }) {
  const pool = getPool(poolId);
  const demo = useDemo();
  const wallet = useWallet();
  const queryTab = useSyncExternalStore(subscribeTab, readTab, serverTab);
  const [pickedTab, setPickedTab] = useState<string | null>(null);
  const tab = pickedTab ?? queryTab;
  const [pay, setPay] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [ordered, setOrdered] = useState(false);

  const { market } = useMarket();
  const pausedReport = pool ? heldReport(pool.id, demo.injected) : undefined;
  const paused = Boolean(pausedReport);
  const investable = pool ? onChain(pool.id) : false;
  const shown = pool ? poolHeadline(pool.id) : null;

  if (!pool) return null;

  const reports = publicReports().filter((item) => item.poolId === pool.id);
  const savings = shown?.tonnesLabel ?? (pool.carbonMode === "allowance" ? `${tonnes(pool.allowanceSavingsT, 0)} t` : "—");

  return (
    <div className="shell pb-16 pt-6">
      <MarketBoard poolId={pool.id} />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_332px]">
        <div className="min-w-0">
          <AbstractPlayer pool={pool} />
          <div className="mt-5 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <PoolMark equipment={pool.equipment} className="mt-1 size-11" />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-[28px] font-medium tracking-tight">{pool.name}</h1>
                  <Bell className="size-4 text-muted-foreground" aria-hidden />
                </div>
                <p className="text-[14px] text-muted-foreground">${pool.token}</p>
              </div>
            </div>
            <button
              type="button"
              className="inline-flex size-9 items-center justify-center rounded-full border border-border text-muted-foreground"
              title="공식 외부 링크 없음"
              aria-label="외부 사이트 없음"
            >
              <Globe className="size-4" />
            </button>
          </div>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed">{pool.summary}</p>
          <p className="mt-2 text-[13px] text-muted-foreground">{pool.shipLabel}</p>

          <div className="mt-6 grid grid-cols-3 divide-x divide-border border-y border-border py-4">
            <Metric
              label="연 리스료"
              value={pool.leaseApr === null ? "—" : percent(pool.leaseApr, 2)}
              hint={pool.leaseApr === null ? "설치비 미공개" : "가정 · 근거 탭"}
            />
            <Metric
              label="모집액"
              value={shownRaise(pool.id) === null ? "—" : usdWhole(shownRaise(pool.id) as number)}
              hint={shownRaise(pool.id) === null ? "공개 설치비 없음" : "가정 · 근거 탭"}
            />
            <Metric
              label={pool.carbonMode === "allowance" ? "배출권 절감" : "비교"}
              value={pool.carbonMode === "allowance" ? savings : pool.reductionLabel}
              hint={shown?.statusLabel ?? "데모용 추정치"}
            />
          </div>

          <div className="my-6 lg:hidden">
            {investable ? (
              <DevnetBuy token={pool.token} poolName={pool.name} poolId={pool.id} />
            ) : pool.id === "busan-amp" ? (
              <Preparing />
            ) : pool.raisedUsd === null || pool.leaseApr === null ? (
              <Unpriced poolName={pool.name} />
            ) : (
            <BuyPanel
              poolName={pool.name}
              token={pool.token}
              price={pool.priceUsd}
              raised={pool.raisedUsd}
              apr={pool.leaseApr}
              depth={pool.raisedUsd}
              pay={pay}
              onPay={setPay}
              detailsOpen={detailsOpen}
              onToggleDetails={() => setDetailsOpen((value) => !value)}
              connected={wallet.connected}
              paused={paused}
              ordered={ordered}
              onConnect={() => wallet.login()}
              onOrder={() => setOrdered(true)}
            />
            )}
          </div>

          <Tabs value={tab} onValueChange={(value) => setPickedTab(String(value))} className="mt-8">
            <TabsList variant="line" className="h-auto w-full justify-start gap-6 rounded-none border-b bg-transparent p-0">
              {tabs.map((item) => (
                <TabsTrigger
                  key={item.id}
                  value={item.id}
                  className="flex-none px-0 pb-3 text-[15px] after:bg-wake!"
                >
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="overview" className="pt-6">
              {paused && pausedReport ? (
                <p className="mb-4 rounded-lg border border-hold/30 bg-hold-soft px-3 py-2 text-[13px] text-hold">
                  감축 확인이 보류입니다. {pausedReport.periodLabel} 지급이 멈췄습니다.
                </p>
              ) : null}
              <div className="max-w-2xl space-y-4 text-[15px] leading-7">
                {pool.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                <ul className="space-y-1 text-[13px]">
                  {pool.sources.map((source) => (
                    <li key={source.href}>
                      <a className="underline underline-offset-2" href={source.href}>{source.label}</a>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-6 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                <SamplePill />
                리스 조건은 공개 시장금리 기반 시뮬레이션이며, 상세 산출 내역은 산출 근거 탭에서 확인할 수 있습니다.
              </p>
            </TabsContent>
            <TabsContent value="label" className="pt-6">
              <h2 className="mb-3 text-[18px] font-semibold">투자자 권리·위험 공시</h2>
              <p className="mb-4 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
                투자 증서에 포함되는 권리와 제외되는 위험을 한눈에 명시합니다. 검증이 보류되면 해당 회차 배분만 일시 정지됩니다.
              </p>
              <HoldingsTable pool={pool} paused={paused} />
            </TabsContent>
            <TabsContent value="oracle" className="pt-6">
              <h2 className="mb-1 text-[18px] font-semibold">감축 검증 이력</h2>
              <p className="mb-4 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
                4개 독립 공개 데이터로 같은 기간의 감축량을 교차 산출하고 중앙값으로 회차를 확정합니다.
                {pool.carbonMode === "none"
                  ? " 이 비교 풀은 탄소 몫이 없어 연간 보고를 만들지 않습니다."
                  : " 이상값 주입 시뮬레이션은 각 검증 보고 상세 화면에서 실행할 수 있습니다."}
              </p>
              {reports.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-4 py-8 text-[14px] text-muted-foreground">
                  스크러버 비교 풀에는 CO2 검증 보고가 없습니다.
                </p>
              ) : (
                <ul className="divide-y divide-border border-y border-border">
                  {reports.map((report) => {
                    const { result } = resolveReport(report, demo.isInjected(report.id));
                    return (
                      <li key={report.id}>
                        <Link
                          href={`/oracle/${report.id}`}
                          className="flex items-center justify-between gap-3 py-3 hover:bg-muted/50"
                        >
                          <span>
                            <span className="block text-[14px] font-medium">{report.periodLabel}</span>
                            <span className="text-[12px] text-muted-foreground">출처 {report.observations.length}</span>
                          </span>
                          <span className="text-right">
                            <StatusPill status={result.status} />
                            <span className="mt-1 block text-[12px] text-muted-foreground">
                              {result.status === "pending"
                                ? "집계 전"
                                : `${tonnes(result.median)} ± ${tonnes((result.ci95.high - result.ci95.low) / 2)} t`}
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </TabsContent>
            <TabsContent value="basis" className="max-w-2xl pt-6">
              <BasisPanel poolId={pool.id} euaEur={market?.eu.eurPerTonne ?? null} eurUsd={market?.fx.eurUsd ?? null} />
            </TabsContent>
            <TabsContent value="legal" className="max-w-2xl space-y-5 pt-6">
              {legalParagraphs(pool).map((section) => (
                <section key={section.heading}>
                  <h2 className="text-[16px] font-medium">{section.heading}</h2>
                  <p className="mt-1 text-[14px] leading-7 text-muted-foreground">{section.body}</p>
                </section>
              ))}
            </TabsContent>
          </Tabs>
        </div>

        <aside className="sticky top-24 hidden lg:block">
          {investable ? (
            <DevnetBuy token={pool.token} poolName={pool.name} poolId={pool.id} />
          ) : pool.id === "busan-amp" ? (
            <Preparing />
          ) : pool.raisedUsd === null || pool.leaseApr === null ? (
            <Unpriced poolName={pool.name} />
          ) : (
          <BuyPanel
            poolName={pool.name}
            token={pool.token}
            price={pool.priceUsd}
            raised={pool.raisedUsd}
            apr={pool.leaseApr}
            depth={pool.raisedUsd}
            pay={pay}
            onPay={setPay}
            detailsOpen={detailsOpen}
            onToggleDetails={() => setDetailsOpen((value) => !value)}
            connected={wallet.connected}
            paused={paused}
            ordered={ordered}
            onConnect={() => wallet.login()}
            onOrder={() => setOrdered(true)}
          />
          )}
        </aside>
      </div>
    </div>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="px-3 first:pl-0">
      <p className="text-[20px] font-medium tracking-tight sm:text-[22px]">{value}</p>
      <p className="text-[12px] text-muted-foreground">
        {label} · {hint}
      </p>
    </div>
  );
}

function BuyPanel({
  poolName,
  token,
  price,
  raised,
  apr,
  depth,
  pay,
  onPay,
  detailsOpen,
  onToggleDetails,
  connected,
  paused,
  ordered,
  onConnect,
  onOrder,
}: {
  poolName: string;
  token: string;
  price: number;
  raised: number;
  apr: number;
  depth: number;
  pay: string;
  onPay: (value: string) => void;
  detailsOpen: boolean;
  onToggleDetails: () => void;
  connected: boolean;
  paused: boolean;
  ordered: boolean;
  onConnect: () => void;
  onOrder: () => void;
}) {
  const usdc = Number(pay);
  const amount = Number.isFinite(usdc) ? Math.max(0, usdc) : 0;
  const fee = amount * PLATFORM_FEE;
  const tokensOut = price > 0 ? Math.max(0, amount - fee) / price : 0;
  const impact = amount <= 0 ? 0 : Math.min(2.5, (amount / depth) * 100);
  const quote = useMemo(() => ({ fee, tokensOut, impact }), [fee, tokensOut, impact]);
  const { market } = useMarket();
  const usdcUsd = market?.pyth.usdPerUsdc ?? null;
  const paidUsd = usdcUsd === null ? null : amount * usdcUsd;

  return (
    <div className="rounded-xl border border-border bg-background p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-background">
            {token.slice(0, 1)}
          </span>
          <div>
            <p className="text-[14px] font-medium">{token} 매수</p>
            <p className="text-[12px] text-muted-foreground">{poolName}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[13px] font-medium">연 리스료 {percent(apr, 2)}</p>
          <p className="text-[12px] text-muted-foreground">모집 {usdWhole(raised)}</p>
        </div>
      </div>

      <label className="mt-4 block rounded-lg bg-muted/70 px-3 py-3">
        <span className="flex items-center justify-between text-[12px] text-muted-foreground">
          투자 금액
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <UsdcMark /> USDC
          </span>
        </span>
        <Input
          inputMode="decimal"
          value={pay}
          placeholder="0.00"
          onChange={(event) => {
            onPay(event.target.value.replace(/[^0-9.]/g, ""));
          }}
          className="mt-1 h-9 border-0 bg-transparent p-0 text-[22px] font-medium shadow-none focus-visible:ring-0"
          aria-label="투자 금액 (USDC)"
        />
      </label>

      <div className="mt-2 rounded-lg bg-muted/70 px-3 py-3">
        <div className="flex items-center justify-between text-[12px] text-muted-foreground">
          <span>예상 수령 수량</span>
          <span className="text-foreground">{token}</span>
        </div>
        <p className="mt-1 text-[22px] font-medium tabular-nums">
          {quote.tokensOut.toLocaleString("en-US", { maximumFractionDigits: 2 })}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between text-[13px]">
        <span className="text-muted-foreground">가격</span>
        <span>1 {token} = {usd(price)}</span>
      </div>
      <p className="text-right text-[11px] text-muted-foreground">액면 1 USDC 기준이며 유통 시장가와 다를 수 있습니다.</p>
      {market?.pyth.status === "live" && paidUsd !== null ? (
        <p className="mt-2 text-[12px] leading-5 text-muted-foreground">
          입력 금액의 실시간 환산 가치는 약 {paidUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })} USD입니다.
          USDC 시세 ${market.pyth.usdPerUsdc?.toFixed(5)} (신뢰 오차 ±{market.pyth.confUsd?.toFixed(5)}).
          {" "}
          <a className="underline underline-offset-2" href={market.pyth.explorerUrl}>자세히 보기</a>
        </p>
      ) : (
        <p className="mt-2 text-[12px] text-muted-foreground">실시간 USDC 시세를 불러오는 중입니다.</p>
      )}

      <button
        type="button"
        onClick={onToggleDetails}
        className="mt-2 flex w-full items-center justify-between text-[13px] text-muted-foreground"
        aria-expanded={detailsOpen}
      >
        체결 내역
        <ChevronDown className={cn("size-4 transition-transform", detailsOpen && "rotate-180")} />
      </button>
      {detailsOpen ? (
        <dl className="mt-2 space-y-1.5 text-[12px] text-muted-foreground">
          <div className="flex justify-between">
            <dt>수수료 {percent(PLATFORM_FEE, 2)} · 설계</dt>
            <dd className="text-foreground">{usd(quote.fee)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>모집액 대비</dt>
            <dd className="text-foreground">{quote.impact.toFixed(2)}%</dd>
          </div>
          <div className="flex justify-between">
            <dt>최소 수령</dt>
            <dd className="text-foreground">
              {quote.tokensOut.toLocaleString("en-US", { maximumFractionDigits: 2 })} {token}
            </dd>
          </div>
        </dl>
      ) : null}

      {paused ? (
        <p className="mt-3 text-[12px] text-hold transition-colors">검증 보류로 이번 회차 배분이 일시 정지되어 있습니다.</p>
      ) : null}
      {ordered ? (
        <p className="mt-3 text-[12px] text-wake">
          {quote.tokensOut.toLocaleString("ko-KR", { maximumFractionDigits: 2 })} {token} 매입 시뮬레이션이 기록되었습니다. (실제 송금 없음)
        </p>
      ) : null}

      <Button
        className="mt-3 h-11 w-full rounded-md"
        disabled={connected && amount <= 0}
        onClick={() => {
          if (!connected) {
            onConnect();
            return;
          }
          onOrder();
        }}
      >
        {connected ? "매입 시뮬레이션" : "지갑 연결 후 투자"}
      </Button>
    </div>
  );
}

function Preparing() {
  return (
    <div className="rounded-xl border border-border bg-background p-4 text-[13px] leading-relaxed text-muted-foreground">
      <p className="text-[14px] font-medium text-foreground">투자 준비 중</p>
      <p className="mt-2">이 배의 테스트망 풀이 아직 등록되지 않았습니다. 등록되면 다른 배와 같이 여기서 살 수 있습니다.</p>
    </div>
  );
}

function Unpriced({ poolName }: { poolName: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-4 text-[13px] leading-relaxed text-muted-foreground">
      <p className="text-[14px] font-medium text-foreground">{poolName}</p>
      <p className="mt-2">공식 확인된 설비 설치비 자료가 없어 모집액과 리스 조건을 산정하지 않았습니다. 자세한 기준은 산출 근거 탭을 참고해 주세요.</p>
    </div>
  );
}
