"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Connection, PublicKey } from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PoolMark } from "@/components/marks";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { getPool } from "@/lib/data";
import { useWallet } from "@/lib/wallet";
import { truncateAddress, usd, usdCompact } from "@/lib/format";
import { shortLabel } from "@/lib/labels";
import { explorerTx } from "@/lib/chain/program";
import cycleRaw from "../data/cycle.json";

const DEVNET_POOL_IDS = ["sc-connector", "estraden", "pyxis-ocean"] as const;

interface ChainSummary {
  ready: boolean;
  poolId: string;
  stateAddress: string;
  shareMint: string;
  payoutPeriod: number;
  state: {
    deposits: string;
    sharesMinted: string;
    raiseUsdc: string;
    monthlyLease: string;
  };
  report: {
    period: number;
    status: number;
    paused: boolean;
    median: number;
  };
  month: {
    period: number;
    total: string;
    claimed: string;
    lease: string;
    carbon: string;
  } | null;
  explorer: {
    state: string;
    report: string;
    shareMint: string;
  };
}

function fromMicro(raw: string | bigint | number): number {
  return Number(raw) / 1_000_000;
}

export function PortfolioView() {
  const wallet = useWallet();
  const connection = useMemo(() => new Connection("https://api.devnet.solana.com", "confirmed"), []);
  const [chains, setChains] = useState<ChainSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [walletBalances, setWalletBalances] = useState<{ owner: string; map: Record<string, number> }>({ owner: "", map: {} });
  const [solBalance, setSolBalance] = useState<{ owner: string; sol: number }>({ owner: "", sol: 0 });

  useEffect(() => {
    let cancel = false;
    Promise.all(
      DEVNET_POOL_IDS.map((poolId) =>
        fetch(`/api/chain?pool=${poolId}`)
          .then((r) => (r.ok ? (r.json() as Promise<ChainSummary>) : null))
          .catch(() => null),
      ),
    ).then((rows) => {
      if (!cancel) {
        setChains(rows.filter((r): r is ChainSummary => Boolean(r?.ready)));
        setLoading(false);
      }
    });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!wallet.connected || !wallet.address || chains.length === 0) return;
    let cancel = false;
    const ownerAddr = wallet.address;
    const owner = new PublicKey(ownerAddr);
    Promise.all([
      connection.getBalance(owner).catch(() => 0),
      Promise.all(
        chains.map(async (c) => {
          try {
            const mint = new PublicKey(c.shareMint);
            const ata = getAssociatedTokenAddressSync(mint, owner, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
            const bal = await connection.getTokenAccountBalance(ata);
            return [c.poolId, Number(bal.value.amount) / 1_000_000] as const;
          } catch {
            return [c.poolId, 0] as const;
          }
        }),
      ),
    ]).then(([lamports, entries]) => {
      if (!cancel) {
        setSolBalance({ owner: ownerAddr, sol: lamports / 1_000_000_000 });
        setWalletBalances({ owner: ownerAddr, map: Object.fromEntries(entries) });
      }
    });
    return () => {
      cancel = true;
    };
  }, [wallet.connected, wallet.address, chains, connection]);

  const balances = wallet.connected && wallet.address && walletBalances.owner === wallet.address ? walletBalances.map : {};
  const currentSol = wallet.connected && wallet.address && solBalance.owner === wallet.address ? solBalance.sol : null;

  const userTotalUsd = Object.values(balances).reduce((a, b) => a + b, 0);
  const protocolTvlUsd = chains.reduce((sum, c) => sum + fromMicro(c.state.deposits), 0);
  const protocolShares = chains.reduce((sum, c) => sum + fromMicro(c.state.sharesMinted), 0);
  const fundedLeaseUsd = fromMicro(cycleRaw.monthlyLease);
  const fundedCarbonUsd = fromMicro(cycleRaw.carbon);

  const cycleEvents = [
    {
      id: "fund",
      title: `ESTRADEN · 2026-12 분배 풀 입금 (리스 ${usd(fundedLeaseUsd, 2)} + 배출권 절감 ${usd(fundedCarbonUsd, 2)})`,
      detail: `유럽 배출권 경매가 €${cycleRaw.eua}/t 기준 온체인 분배 금고 예치`,
      sig: cycleRaw.log.fund,
    },
    {
      id: "claim-a",
      title: `지갑 A (${truncateAddress(cycleRaw.wallets.a)}) 분배금 청구 완료`,
      detail: `보유 증서 비례 리스료 + EU ETS 절감 몫 USDC 수령`,
      sig: cycleRaw.log["claim-a"],
    },
    {
      id: "claim-b",
      title: `지갑 B (${truncateAddress(cycleRaw.wallets.b)}) 분배금 청구 완료`,
      detail: "본인확인을 마친 뒤 가진 증서 비율만큼 받습니다.",
      sig: cycleRaw.log["claim-b"],
    },
    {
      id: "transfer-sc",
      title: "SC CONNECTOR 증서를 확인된 지갑으로 보냄",
      detail: "미인증 지갑 전송은 온체인 훅에서 자동 차단되고, 허용된 지갑만 이전 완료",
      sig: cycleRaw.log["transfer-sc-connector"],
    },
  ];

  return (
    <div className="shell pb-16 pt-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[34px] font-medium tracking-tight">포트폴리오</h1>
          <p className="mt-2 max-w-2xl text-[15px] text-muted-foreground">
            온체인 풀 예치 현황과 연결한 지갑의 실제 보유 증서 잔액을 조회합니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {wallet.connected && wallet.address ? (
            <>
              <span className="rounded-md bg-muted px-3 py-2 text-[13px] font-medium tabular-nums">
                {wallet.walletLabel} · {truncateAddress(wallet.address)}
                {currentSol !== null ? ` (${currentSol.toFixed(3)} SOL)` : ""}
              </span>
              <Button variant="outline" size="sm" onClick={() => void wallet.disconnect()}>
                로그아웃
              </Button>
            </>
          ) : wallet.authenticated ? (
            <Button size="sm" disabled={wallet.creatingWallet} onClick={() => void wallet.createEmbeddedWallet()}>
              {wallet.creatingWallet ? "지갑 생성 중…" : "Solana 내장 지갑 생성"}
            </Button>
          ) : (
            <>
              <Button size="sm" className="bg-wake text-white hover:bg-wake/90" disabled={!wallet.ready} onClick={() => wallet.login()}>
                지갑 연결 · 내 잔액 보기
              </Button>
              <Button size="sm" variant="outline" disabled={!wallet.ready} onClick={() => wallet.connectExternal()}>
                외부 지갑 연결
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Summary
          label={wallet.connected ? "내 증서 평가액" : "테스트망에 모인 금액"}
          value={usd(wallet.connected ? userTotalUsd : protocolTvlUsd, 2)}
          sub={wallet.connected ? "액면 1 USDC 기준" : `발행 증서 ${protocolShares.toLocaleString("en-US", { maximumFractionDigits: 2 })}개`}
        />
        <Summary
          label="테스트망 풀"
          value={`${chains.length} / 3`}
          sub="SCC · EST · PYX 온체인 풀"
        />
        <Summary
          label="최근 회차 온체인 분배금"
          value={usd(fundedLeaseUsd + fundedCarbonUsd, 2)}
          sub={`리스 ${usdCompact(fundedLeaseUsd)} + 탄소 ${usdCompact(fundedCarbonUsd)}`}
        />
        <Summary
          label="본인확인 후 전송"
          value="활성"
          sub="허용 지갑 간에만 증서 이전"
        />
      </div>


      <div className="mt-8 surface-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <p className="text-[12px] font-mono uppercase tracking-wider text-wake">CARBON CREDIT DESK</p>
          <h2 className="mt-1 text-[18px] font-semibold">탄소배출권 발행 · 현물 매입 · 담보 차입</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            검증된 감축량으로 cwEUA · cwKAU를 온체인 발행하고, 실시간 경매가 매입·영구 소각·양방향 담보 차입까지 한 번에 실행하세요.
          </p>
        </div>
        <Link
          href="/carbon"
          className="inline-flex h-10 items-center rounded-xl bg-wake px-4 text-[13.5px] font-medium text-white hover:bg-wake/90"
        >
          배출권 마켓 열기 →
        </Link>
      </div>

      <h2 className="mt-10 text-[20px] font-medium">온체인 풀 보유 및 상태</h2>
      {loading ? (
        <div className="mt-4 space-y-2.5">{[0, 1, 2].map((i) => (<div key={i} className="h-16 animate-pulse rounded-xl bg-muted/60" />))}</div>
      ) : (
        <div className="surface-card mt-4 overflow-x-auto rounded-2xl px-4 py-1">
          <table className="w-full min-w-[760px] text-left text-[14px]">
            <thead className="text-[12px] text-muted-foreground">
              <tr>
                <th className="py-2 font-medium">풀</th>
                <th className="py-2 font-medium">{wallet.connected ? "내 보유 증서" : "누적 예치금"}</th>
                <th className="py-2 font-medium">월 리스 기준</th>
                <th className="py-2 font-medium">권리 구분</th>
                <th className="py-2 font-medium">감축 검증 ({chains[0] ? "최근 회차" : ""})</th>
                <th className="py-2 font-medium">온체인</th>
              </tr>
            </thead>
            <tbody>
              {chains.map((item) => {
                const pool = getPool(item.poolId);
                if (!pool) return null;
                const status = (["pending", "verified", "hold"] as const)[item.report.status] ?? "hold";
                const paused = status !== "verified" || item.report.paused;
                const myBal = balances[item.poolId] ?? 0;
                const poolDeposits = fromMicro(item.state.deposits);
                const monthlyLease = fromMicro(item.state.monthlyLease);
                return (
                  <tr key={item.poolId} className="border-t border-border">
                    <td className="py-3.5">
                      <Link href={`/pools/${pool.id}`} className="flex items-center gap-2.5 font-medium hover:underline">
                        <PoolMark equipment={pool.equipment} className="size-8" />
                        <span>
                          <span className="block">{pool.name}</span>
                          <span className="text-[12px] font-normal text-muted-foreground">${pool.token} · 회차 {item.payoutPeriod}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="py-3.5 tabular-nums">
                      {wallet.connected
                        ? `${myBal.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${pool.token}`
                        : `${usd(poolDeposits, 2)}`}
                    </td>
                    <td className="py-3.5 tabular-nums">{usd(monthlyLease, 2)} / 월</td>
                    <td className="py-3.5 text-[13px] text-muted-foreground">{shortLabel(pool, paused)}</td>
                    <td className="py-3.5">
                      <StatusPill status={status} />
                    </td>
                    <td className="py-3.5 text-[13px]">
                      <a
                        href={item.explorer.state}
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-2 hover:text-foreground"
                      >
                        Explorer
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mt-10 text-[20px] font-medium">온체인 배분·전송 기록</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">
        Solana Devnet에서 체결된 분배금 예치, 배분금 수령, KYC 허용 지갑 간 증서 이전 기록입니다.
      </p>
      <ul className="mt-3 divide-y divide-border border-y border-border">
        {cycleEvents.map((ev) => (
          <li key={ev.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div>
              <p className="text-[14px] font-medium">{ev.title}</p>
              <p className="text-[12px] text-muted-foreground">{ev.detail}</p>
            </div>
            <a
              href={explorerTx(ev.sig)}
              target="_blank"
              rel="noreferrer"
              className="text-[13px] underline underline-offset-2 hover:text-foreground"
            >
              트랜잭션 보기
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Summary({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="surface-card rounded-xl p-4">
      <p className="text-[12px] text-muted-foreground">{label}</p>
      <p className="mt-1 text-[22px] font-medium tracking-tight tabular-nums">{value}</p>
      <p className="mt-0.5 text-[12px] text-muted-foreground">{sub}</p>
    </div>
  );
}
