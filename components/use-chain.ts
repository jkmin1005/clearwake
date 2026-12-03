"use client";

import { useEffect, useState } from "react";
import type { DecodedMonth, DecodedReport, DecodedState } from "@/lib/chain/program";

export type ChainView = {
  ready: true;
  poolId: string;
  programId: string;
  stateAddress: string;
  reportAddress: string;
  usdcMint: string;
  shareMint: string;
  vault: string;
  distVault: string;
  payoutPeriod: number;
  publishers: string[];
  state: DecodedState;
  report: DecodedReport;
  month: DecodedMonth | null;
  signatures: { signature: string; explorer: string }[];
  explorer: {
    program: string;
    state: string;
    report: string;
    usdcMint: string;
    shareMint: string;
  };
};

export function useChain(poolId: string, period?: number) {
  const [data, setData] = useState<ChainView | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancel = false;
    const query = new URLSearchParams({ pool: poolId });
    if (period) query.set("period", String(period));
    fetch(`/api/chain?${query.toString()}`)
      .then(async (response) => {
        const body = await response.json() as ChainView & { error?: string };
        if (!response.ok || !body.ready) throw new Error(body.error ?? "테스트용 네트워크 기록을 읽지 못했습니다.");
        return body;
      })
      .then((body) => {
        if (!cancel) setData(body);
      })
      .catch((reason: unknown) => {
        if (!cancel) setError(reason instanceof Error ? reason.message : "테스트용 네트워크 기록을 읽지 못했습니다.");
      });
    return () => {
      cancel = true;
    };
  }, [poolId, period, tick]);
  return { data, error, reload: () => setTick((value) => value + 1) };
}
