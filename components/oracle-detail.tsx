"use client";

import Link from "next/link";
import { useState } from "react";
import { useTweenedNumber } from "@/components/tween";
import { useChain } from "@/components/use-chain";
import { Info } from "lucide-react";
import { HoldingsTable } from "@/components/holdings-table";
import { PoolMark } from "@/components/marks";
import { OracleChart } from "@/components/oracle-chart";
import { MrvTelemetryCharts } from "@/components/mrv-telemetry-charts";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getPool, getReport } from "@/lib/data";
import { useDemo } from "@/lib/demo-state";
import { tonnes } from "@/lib/format";
import { PUBLISHER_LABEL, reportCaption } from "@/lib/labels";
import { getMrvSynthesis } from "@/lib/mrv/load";
import { PUBLISHERS, type OracleStatus, type PublisherId } from "@/lib/oracle";
import { shownReport } from "@/lib/display";
import { resolveReport } from "@/lib/resolve";
import { cn } from "cn";

const LIVE_PERIOD: Record<string, number> = {
  "sc-2026": 2026,
  "est-2026": 2026,
  "pyx-2026": 2026,
  "est-202612": 202612,
};

export function OracleDetail({ reportId }: { reportId: string }) {
  const report = getReport(reportId);
  const pool = report ? getPool(report.poolId) : undefined;
  const synthesis = getMrvSynthesis(reportId);
  const chain = useChain(pool?.id ?? "sc-connector", LIVE_PERIOD[reportId]);
  const demo = useDemo();
  const live = LIVE_PERIOD[reportId] && chain.data?.report.period === LIVE_PERIOD[reportId] ? chain.data : null;
  const working = report && live
    ? {
        ...report,
        observations: PUBLISHERS.flatMap((publisher, index) => (
          live.report.filled[index] ? [{ publisher, value: live.report.values[index] }] : []
        )),
      }
    : report;
  const chainInjected = Boolean(live?.report.injected);
  const injected = live ? chainInjected : (report ? demo.isInjected(report.id) : false);
  const resolved = working ? resolveReport(working, live ? false : injected) : null;
  const [pending, setPending] = useState<"inject" | "reset" | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionLink, setActionLink] = useState("");
  const shownMedian = useTweenedNumber(resolved?.result.median ?? 0);
  const shownLow = useTweenedNumber(resolved?.result.ci95.low ?? 0);
  const shownHigh = useTweenedNumber(resolved?.result.ci95.high ?? 0);

  if (!report || !pool || !resolved) return null;

  const { observations, result } = resolved;
  const catalog = shownReport(report);
  let displayStatus: OracleStatus = catalog.pill;
  let statusLabel = catalog.statusLabel;
  if (live) {
    displayStatus = (["pending", "verified", "hold"] as const)[live.report.status] ?? catalog.pill;
    statusLabel = displayStatus === "verified" ? "검증 완료" : displayStatus === "hold" ? "보류" : "아직 모이는 중";
  }
  if (injected) {
    displayStatus = "hold";
    statusLabel = "보류";
  }
  const canInject =
    report.observations.length >= 3 &&
    report.observations.some((row) => row.publisher === "onboard");

  async function postChain(path: "outlier" | "reset") {
    setPending(path === "outlier" ? "inject" : "reset");
    setActionError("");
    try {
      const response = await fetch(`/api/chain/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ poolId: pool?.id, period: LIVE_PERIOD[reportId] }),
      });
      const body = await response.json() as { error?: string; explorer?: string };
      if (!response.ok) throw new Error(body.error ?? "전송에 실패했습니다.");
      setActionLink(body.explorer ?? "");
      chain.reload();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "전송에 실패했습니다.");
    } finally {
      setPending(null);
    }
  }
  const half = (shownHigh - shownLow) / 2;
  const caption = reportCaption(report, result, injected);

  return (
    <div className="shell pb-16 pt-6">
      <p className="text-[13px] text-muted-foreground">
        <Link href="/" className="hover:text-foreground">홈</Link>
        <span className="px-1.5">/</span>
        <Link href="/oracle" className="hover:text-foreground">감축 검증</Link>
        <span className="px-1.5">/</span>
        <Link href={`/pools/${pool.id}`} className="hover:text-foreground">{pool.name}</Link>
        <span className="px-1.5">/</span>
        {report.periodLabel}
      </p>

      <div className="mt-4 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <PoolMark equipment={pool.equipment} className="size-8" />
            <span className="text-[14px] font-medium">{pool.name}</span>
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[12px] text-muted-foreground">
              {pool.equipmentLabel}
            </span>
            {synthesis ? (
              <span className="rounded-md bg-wake/15 px-1.5 py-0.5 text-[12px] text-foreground">
                데모용 추정치
              </span>
            ) : null}
          </div>
          <h1 className="mt-3 text-[28px] font-medium tracking-tight sm:text-[32px]">
            {report.periodLabel} 감축 검증 보고
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">{report.note}</p>
        </div>
        <aside className="surface-card rounded-2xl p-4">
          <p className="text-[13px] font-semibold">검증 보고 요약</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
            {synthesis
              ? "공개 데이터로 계산한 데모용 추정치입니다. 데모용 키로 서명했습니다."
              : "지갑 없이도 모든 검증 내역과 산출 근거를 열람할 수 있습니다."}
          </p>
          <Button
            className="mt-3 h-10 w-full rounded-md"
            onClick={() => (demo.connected ? demo.disconnect() : demo.connect())}
          >
            {demo.connected ? "지갑 연결 해제" : "체험 지갑 연결"}
          </Button>
          <Button
            nativeButton={false}
            variant="outline"
            className="mt-2 h-10 w-full rounded-md"
            render={<Link href={`/pools/${pool.id}?tab=label`} />}
          >
            권리·위험 공시
          </Button>
          {synthesis ? (
            <a
              href={`/api/mrv?report=${report.id}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 block text-center text-[12px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              원천 데이터 보기
            </a>
          ) : null}
        </aside>
      </div>

      <section className="surface-card mt-6 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1 text-[13px] text-muted-foreground">
              중간값과 예상 범위 {synthesis ? `· ${synthesis.targetUnitLabel}` : ""}
              <Info className="size-3.5" aria-hidden />
            </p>
            <p className="mt-1 text-[28px] font-medium tracking-tight tabular-nums">
              {displayStatus === "pending" ? "—" : `${tonnes(shownMedian)} tCO2`}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {displayStatus === "pending"
                ? `값 ${result.publisherCount}곳 / 4곳 · 아직 모이는 중`
                : `${tonnes(shownLow)} – ${tonnes(shownHigh)} · ± ${tonnes(half)}`}
            </p>
          </div>
          <StatusPill status={displayStatus} label={statusLabel} className="px-2.5 py-1 text-[13px]" />
        </div>
        <div
          className={cn(
            "mt-4 h-1.5 overflow-hidden rounded-full transition-colors duration-700",
            displayStatus === "verified" && "bg-ok",
            displayStatus === "hold" && "bg-hold",
            displayStatus === "pending" && "bg-muted",
          )}
          aria-hidden
        />

        <div className="mt-4">
          <OracleChart
            period={report.period}
            baseline={report.observations}
            shown={observations}
            result={result}
            seed={report.id}
            labels={report.publisherLabels}
            monthlySeries={synthesis?.monthlySeries}
          />
        </div>
        <p key={caption} className="animate-rise-in mt-3 text-[14px] leading-relaxed motion-reduce:animate-none">{caption}</p>

        {synthesis ? (
          <div className="mt-4 grid gap-2 rounded-lg bg-muted/40 p-3 text-[12px] sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-muted-foreground">위성 입출항 · 항해 기록</p>
              <p className="mt-0.5 font-medium tabular-nums">
                기항 {synthesis.telemetry.visitCount}회 · {synthesis.telemetry.totalNmObserved.toLocaleString("en-US")} nm
              </p>
              <p className="text-muted-foreground">
                운항 {synthesis.telemetry.seaDaysObserved}일 · 평균 {synthesis.telemetry.avgSpeedKn} kn
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">{synthesis.mode === "shore" ? "부산 기항지 기온" : "항로 해상 풍속"}</p>
              <p className="mt-0.5 font-medium tabular-nums">{synthesis.mode === "shore" ? `평균 ${synthesis.telemetry.meanTempC ?? synthesis.telemetry.meanWindMs}°C (2m)` : `평균 ${synthesis.telemetry.meanWindMs} m/s (10m)`}</p>
              <p className="text-muted-foreground">{synthesis.telemetry.primaryBasins.join(" · ")}</p>
            </div>
            <div>
              <p className="text-muted-foreground">유럽 항로 적용 비중</p>
              <p className="mt-0.5 font-medium tabular-nums">
                AIS {(synthesis.telemetry.aisEtsShare * 100).toFixed(1)}%
                {synthesis.telemetry.thetisEtsShare !== null
                  ? ` / 공식 보고 ${(synthesis.telemetry.thetisEtsShare * 100).toFixed(1)}%`
                  : ""}
              </p>
              <p className="text-muted-foreground">
                역내 {synthesis.telemetry.intraEeaLegs} · 역외 {synthesis.telemetry.extraEeaLegs} · 비중립 {synthesis.telemetry.nonEeaLegs}항차
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">배출계수 · 상쇄 의무율</p>
              <p className="mt-0.5 font-medium tabular-nums">
                연료계수 {synthesis.telemetry.observedCf} · 상쇄 의무 {Math.round(synthesis.phaseIn * 100)}%
              </p>
              <p className="text-muted-foreground">
                관측 월 {synthesis.telemetry.aisCoverageMonths}/{synthesis.monthlySeries.length}개월
              </p>
            </div>
          </div>
        ) : null}
        {synthesis ? <MrvTelemetryCharts synthesis={synthesis} /> : null}

        {live ? (
          <p className="mt-3 text-[13px] leading-6 text-muted-foreground">
            데모용 추정치가 테스트망 기록에 올라가 있습니다.
            {" "}
            <a className="underline underline-offset-2" href={live.explorer.report} target="_blank" rel="noreferrer">온체인 보고 보기</a>
            {live.signatures[0] ? (
              <>
                {" · "}
                <a className="underline underline-offset-2" href={live.signatures[0].explorer} target="_blank" rel="noreferrer">거래 기록 보기</a>
              </>
            ) : null}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            className="h-10 rounded-md px-4"
            disabled={!canInject || injected || pending !== null}
            onClick={() => {
              if (live) void postChain("outlier");
              else demo.inject(report.id);
            }}
          >
            이상값 시뮬레이션
          </Button>
          <Button
            variant="outline"
            className="h-10 rounded-md px-4"
            disabled={!injected || pending !== null}
            onClick={() => {
              if (live) void postChain("reset");
              else demo.reset(report.id);
            }}
          >
            정상값 복원
          </Button>
          <p className="text-[13px] text-muted-foreground">
            {live
              ? "출처 1곳에 이상값을 주입해 온체인 검증이 보류되고 수익 배분이 자동 정지되는 과정을 확인합니다."
              : canInject
                ? "출처 1곳에 이상값을 주입해 자동 보류(배분 정지) 동작을 즉시 시뮬레이션합니다."
                : "출처가 3곳 미만이면 이상값 시뮬레이션을 실행할 수 없습니다."}
          </p>
        </div>
        {actionLink ? (
          <p className="mt-2 text-[13px]">
            <a className="underline underline-offset-2" href={actionLink} target="_blank" rel="noreferrer">거래 기록 보기</a>
          </p>
        ) : null}
        {actionError ? <p className="mt-2 text-[13px] text-hold">{actionError}</p> : null}
      </section>

      <section className="mt-8">
        <h2 className="text-[18px] font-medium">이 풀의 투자자 권리·위험 공시</h2>
        <p className="mt-1 mb-4 max-w-2xl text-[13px] text-muted-foreground">
          검증이 보류되면 아래 배분 상태가 즉시 잠기며, 풀 상세와 포트폴리오에도 동일하게 반영됩니다.
        </p>
        <HoldingsTable pool={pool} paused={displayStatus === "hold"} />
      </section>

      <Tabs defaultValue="sources" className="mt-10">
        <TabsList variant="line" className="h-auto justify-start gap-6 rounded-none border-b bg-transparent p-0">
          <TabsTrigger value="sources" className="flex-none px-0 pb-3 after:bg-wake!">출처 · 산출 근거</TabsTrigger>
          <TabsTrigger value="summary" className="flex-none px-0 pb-3 after:bg-wake!">요약</TabsTrigger>
          <TabsTrigger value="rules" className="flex-none px-0 pb-3 after:bg-wake!">규칙</TabsTrigger>
          <TabsTrigger value="cash" className="flex-none px-0 pb-3 after:bg-wake!">지급</TabsTrigger>
        </TabsList>
        <TabsContent value="sources" className="pt-5">
          <ul className="divide-y divide-border border-y border-border">
            {PUBLISHERS.map((publisher) => {
              const row = observations.find((item) => item.publisher === publisher);
              const outlier = result.outliers.includes(publisher);
              const prov = synthesis?.publishers.find((item) => item.publisher === publisher);
              return (
                <li key={publisher} className="py-3.5 text-[14px]">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">
                      {report.publisherLabels?.[publisher as PublisherId] ?? PUBLISHER_LABEL[publisher as PublisherId]}
                    </span>
                    <span className={outlier ? "font-medium text-hold tabular-nums" : "font-medium tabular-nums"}>
                      {row ? `${tonnes(row.value)} t` : "미제출"}
                      {outlier ? " · 이상값" : ""}
                    </span>
                  </div>
                  {prov ? (
                    <div className="mt-1 space-y-1 text-[12px] text-muted-foreground">
                      <p>공식 출처: {prov.sourceLabel}</p>
                      <details className="group">
                        <summary className="cursor-pointer select-none text-[11.5px] text-muted-foreground/80 hover:text-foreground">
                          세부 관측치 및 산출식 보기
                        </summary>
                        <div className="mt-1.5 space-y-0.5 rounded-md border border-border/70 bg-muted/30 px-2.5 py-2 text-[11.5px]">
                          <p>관측 요약: {prov.inputsSummary}</p>
                          <p className="font-mono text-[11px] text-foreground/75">{prov.formula}</p>
                        </div>
                      </details>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </TabsContent>
        <TabsContent value="summary" className="max-w-2xl pt-5 text-[14px] leading-7">
          <p>{caption}</p>
          <p className="mt-3 text-muted-foreground">{report.note}</p>
        </TabsContent>
        <TabsContent value="rules" className="max-w-2xl space-y-3 pt-5 text-[14px] leading-7 text-muted-foreground">
          <p>제출된 독립 출처가 3곳 미만이면 검증 대기 상태로 분류되며, 해당 회차 배분은 보류됩니다.</p>
          <p>
            네 계산의 중간값을 기준으로, 너무 먼 값은 빼고 남은 값으로 중간값과 예상 범위를 다시 잡습니다. 계산식은 근거에 있습니다.
          </p>
          <p>
            값이 서로 너무 멀거나, 계산이 세 곳보다 적거나, 감축량이 0 이하면 그 회차 나눔이 멈춥니다.
          </p>
        </TabsContent>
        <TabsContent value="cash" className="max-w-2xl pt-5 text-[14px] leading-7">
          {result.status === "hold" ? (
            <p>검증이 보류되면 해당 회차 리스료와 탄소 절감 배분이 함께 정지됩니다. 보유 증서의 기본 권리는 그대로 유지됩니다.</p>
          ) : result.status === "pending" ? (
            <p>유효 출처가 3곳 이상 확보되기 전까지 해당 회차 배분은 열리지 않습니다.</p>
          ) : (
            <p>확인이 끝나면 가진 증서 비율만큼 그 회차 리스료와 감축 몫을 나눕니다. 리스 조건은 가정입니다.</p>
          )}
          {pool.allowanceSavingsT === 0 && pool.carbonMode === "allowance" ? (
            <p className="mt-3 text-muted-foreground">
              이 풀은 EU 배출권 적용 대상이 아닌 항로를 운항해 탄소 절감 배분액이 0입니다. 검증이 통과되더라도 리스료 배분만 적용됩니다.
            </p>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
