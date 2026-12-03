"use client";

import Link from "next/link";
import { PoolMark, SamplePill } from "@/components/marks";
import { StatusPill } from "@/components/status-pill";
import { distributions, getPool, holdings } from "@/lib/data";
import { useDemo } from "@/lib/demo-state";
import { truncateAddress, usd, usdCompact } from "@/lib/format";
import { shortLabel } from "@/lib/labels";
import { heldReport } from "@/lib/resolve";

const kindCopy = {
  lease: "리스료",
  allowance: "절감 배분",
  credit: "크레딧 몫",
} as const;

export function PortfolioView() {
  const demo = useDemo();
  const rows = holdings.map((holding) => {
    const pool = getPool(holding.poolId);
    const paused = pool ? Boolean(heldReport(pool.id, demo.injected)) : false;
    const value = pool ? holding.tokens * pool.priceUsd : 0;
    return { holding, pool, paused, value };
  });
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const paid = distributions.reduce((sum, item) => {
    const paused = Boolean(heldReport(item.poolId, demo.injected)) && item.reportId && demo.isInjected(item.reportId);
    return paused ? sum : sum + item.amountUsd;
  }, 0);

  return (
    <div className="shell pb-16 pt-8">
      <h1 className="text-[34px] font-medium tracking-tight">포트폴리오</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted-foreground">
        보유 수량과 분배는 비어 있습니다. 공개된 투자 계약이 없습니다.
      </p>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
        <SamplePill />
        {demo.connected && demo.address
          ? `가정 주소 ${truncateAddress(demo.address)}. 송금은 없습니다.`
          : "연결 전입니다. 보유 수량은 만들지 않았습니다."}
      </p>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Summary label="평가액" value={usdCompact(total)} />
        <Summary label="기록된 분배" value={usd(paid, 0)} />
        <Summary label="보유 풀" value={String(rows.length)} />
      </div>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-[14px]">
          <thead className="text-[12px] text-muted-foreground">
            <tr>
              <th className="py-2 font-medium">풀</th>
              <th className="py-2 font-medium">보유</th>
              <th className="py-2 font-medium">평가액</th>
              <th className="py-2 font-medium">라벨</th>
              <th className="py-2 font-medium">상태</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ holding, pool, paused, value }) =>
              pool ? (
                <tr key={holding.poolId} className="border-t border-border">
                  <td className="py-3">
                    <Link href={`/pools/${pool.id}?tab=label`} className="flex items-center gap-2 font-medium hover:underline">
                      <PoolMark equipment={pool.equipment} className="size-8" />
                      {pool.name}
                    </Link>
                  </td>
                  <td className="py-3 tabular-nums">
                    {holding.tokens.toLocaleString("en-US")} {pool.token}
                  </td>
                  <td className="py-3 tabular-nums">{usd(value, 0)}</td>
                  <td className="py-3 text-[13px] text-muted-foreground">{shortLabel(pool, paused)}</td>
                  <td className="py-3">
                    {paused ? (
                      <StatusPill status="hold" />
                    ) : (
                      <span className="text-[13px] font-medium text-ok">정상</span>
                    )}
                  </td>
                </tr>
              ) : null,
            )}
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 text-[20px] font-medium">분배</h2>
      <ul className="mt-3 divide-y divide-border border-y border-border">
        {distributions.map((item) => {
          const pool = getPool(item.poolId);
          const paused = Boolean(item.reportId && demo.isInjected(item.reportId) && heldReport(item.poolId, demo.injected));
          return (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-[14px] font-medium">
                  {pool?.name} · {kindCopy[item.kind]}
                </p>
                <p className="text-[12px] text-muted-foreground">
                  {item.dateLabel} · {item.note}
                </p>
              </div>
              {paused ? (
                <StatusPill status="hold" />
              ) : (
                <span className="text-[14px] font-medium tabular-nums">{usd(item.amountUsd, 0)}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border px-4 py-3">
      <p className="text-[12px] text-muted-foreground">{label}</p>
      <p className="mt-1 text-[22px] font-medium tracking-tight">{value}</p>
    </div>
  );
}
