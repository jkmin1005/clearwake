"use client";

import { useEffect, useMemo, useState } from "react";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedWithTransferHookInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { UsdcMark } from "@/components/marks";
import { useChain } from "@/components/use-chain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { claimIx, claimPda, depositIx, explorerTx, monthPda, netShares } from "@/lib/chain/program";

const ZERO = BigInt(0);

type Injected = {
  isPhantom?: boolean;
  publicKey: { toString(): string } | null;
  connect: () => Promise<{ publicKey: { toString(): string } }>;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
};

function injectedWallets(): { phantom: Injected | null; solflare: Injected | null } {
  if (typeof window === "undefined") return { phantom: null, solflare: null };
  const browser = window as Window & { solana?: Injected; solflare?: Injected };
  return {
    phantom: browser.solana?.isPhantom ? browser.solana : null,
    solflare: browser.solflare ?? null,
  };
}

function coins(base: string | bigint | null) {
  if (base === null) return "—";
  return (Number(base) / 1_000_000).toLocaleString("ko-KR", { maximumFractionDigits: 2 });
}

export function DevnetBuy({ token, poolName, poolId }: { token: string; poolName: string; poolId: string }) {
  const chain = useChain(poolId);
  const connection = useMemo(() => new Connection("https://api.devnet.solana.com", "confirmed"), []);
  const [pay, setPay] = useState("");
  const [wallet, setWallet] = useState("");
  const [provider, setProvider] = useState<Injected | null>(null);
  const [held, setHeld] = useState<bigint | null>(null);
  const [sendTo, setSendTo] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [txLink, setTxLink] = useState("");
  const live = chain.data;
  const amount = Number(pay);
  const base = Number.isFinite(amount) && amount > 0 ? BigInt(Math.round(amount * 1_000_000)) : ZERO;
  const shares = base > ZERO ? netShares(base) : ZERO;
  const verified = live?.report.status === 1 && !live.report.paused;
  const funded = Boolean(live?.month);

  async function connect(kind: "phantom" | "solflare") {
    const found = injectedWallets()[kind];
    if (!found) {
      setError(kind === "phantom" ? "이 브라우저에 팬텀 지갑이 없습니다." : "이 브라우저에 솔플레어 지갑이 없습니다.");
      return;
    }
    const connected = await found.connect();
    setProvider(found);
    setWallet(connected.publicKey.toString());
    setError("");
  }

  useEffect(() => {
    if (!wallet || !live) return;
    const owner = new PublicKey(wallet);
    const shareMint = new PublicKey(live.shareMint);
    const ata = getAssociatedTokenAddressSync(shareMint, owner, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
    let cancel = false;
    connection.getTokenAccountBalance(ata).then((balance) => {
      if (!cancel) setHeld(BigInt(balance.value.amount));
    }).catch(() => {
      if (!cancel) setHeld(ZERO);
    });
    return () => {
      cancel = true;
    };
  }, [wallet, live, connection]);

  async function faucet() {
    if (!wallet) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/chain/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet }),
      });
      const body = await response.json() as { error?: string; explorer?: string };
      if (!response.ok) throw new Error(body.error ?? "시험용 달러 코인을 받지 못했습니다.");
      setNote("데모 본인 확인을 마쳤고, 시험용 달러 코인 1,000개를 넣었습니다.");
      setTxLink(body.explorer ?? "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "시험용 달러 코인을 받지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function invest() {
    if (!live || !provider || !wallet || base <= ZERO) return;
    setBusy(true);
    setError("");
    try {
      const owner = new PublicKey(wallet);
      const usdcMint = new PublicKey(live.usdcMint);
      const shareMint = new PublicKey(live.shareMint);
      const state = new PublicKey(live.stateAddress);
      const vault = new PublicKey(live.vault);
      const usdcAta = getAssociatedTokenAddressSync(usdcMint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
      const shareAta = getAssociatedTokenAddressSync(shareMint, owner, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
      const tx = new Transaction().add(
        createAssociatedTokenAccountIdempotentInstruction(owner, shareAta, owner, shareMint, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
        createTransferInstruction(usdcAta, vault, owner, base, [], TOKEN_PROGRAM_ID),
        depositIx({
          investor: owner,
          state,
          vault,
          shareMint,
          investorShare: shareAta,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
          id: live.state.id,
          amount: base,
        }),
      );
      await signAndSend(tx);
      setNote(`${amount.toLocaleString("ko-KR")}달러 코인을 넣었습니다. 수수료 0.30%를 떼고 증서 ${coins(shares)}개를 받습니다.`);
      chain.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "투자 거래가 거절되었습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function transferShares() {
    if (!live || !provider || !wallet) return;
    let destination: PublicKey;
    try {
      destination = new PublicKey(sendTo.trim());
    } catch {
      setError("받는 지갑 주소가 아닙니다.");
      return;
    }
    const qty = Number(sendAmount);
    if (!Number.isFinite(qty) || qty <= 0) return;
    setBusy(true);
    setError("");
    try {
      const owner = new PublicKey(wallet);
      const shareMint = new PublicKey(live.shareMint);
      const source = getAssociatedTokenAddressSync(shareMint, owner, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
      const dest = getAssociatedTokenAddressSync(shareMint, destination, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
      const amountBase = BigInt(Math.round(qty * 1_000_000));
      if (!(await connection.getAccountInfo(dest))) {
        const open = new Transaction().add(
          createAssociatedTokenAccountIdempotentInstruction(owner, dest, destination, shareMint, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
        );
        await signAndSend(open);
      }
      const tx = new Transaction().add(
        await createTransferCheckedWithTransferHookInstruction(
          connection,
          source,
          shareMint,
          dest,
          owner,
          amountBase,
          6,
          [],
          "confirmed",
          TOKEN_2022_PROGRAM_ID,
        ),
      );
      await signAndSend(tx);
      setNote("확인된 지갑으로 증서를 보냈습니다.");
      chain.reload();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "보내지 못했습니다.";
      setError(message.includes("InvalidAccountData") ? "받는 쪽이 데모 본인 확인을 아직 하지 않았습니다." : message);
    } finally {
      setBusy(false);
    }
  }

  async function fundMonth() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/chain/fund", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ poolId }),
      });
      const body = await response.json() as { error?: string; explorer?: string };
      if (!response.ok) throw new Error(body.error ?? "가정한 리스료를 넣지 못했습니다.");
      setNote("가정한 리스료와 이번 달 배출권 절감분을 넣었습니다.");
      setTxLink(body.explorer ?? "");
      chain.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "가정한 리스료를 넣지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function claim() {
    if (!live || !provider || !wallet || !live.month) return;
    setBusy(true);
    setError("");
    try {
      const owner = new PublicKey(wallet);
      const usdcMint = new PublicKey(live.usdcMint);
      const shareMint = new PublicKey(live.shareMint);
      const state = new PublicKey(live.stateAddress);
      const [month] = monthPda(live.state.id, live.payoutPeriod);
      const [mark] = claimPda(month, owner);
      const shareAta = getAssociatedTokenAddressSync(shareMint, owner, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
      const usdcAta = getAssociatedTokenAddressSync(usdcMint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
      const tx = new Transaction().add(
        createAssociatedTokenAccountIdempotentInstruction(owner, usdcAta, owner, usdcMint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
        claimIx({
          investor: owner,
          state,
          month,
          mark,
          investorShare: shareAta,
          investorUsdc: usdcAta,
          distVault: new PublicKey(live.distVault),
          tokenProgram: TOKEN_PROGRAM_ID,
          id: live.state.id,
          period: live.payoutPeriod,
        }),
      );
      await signAndSend(tx);
      setNote("가진 증서 비율만큼 이번 달 나눔을 받았습니다.");
      chain.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "나눔을 받지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function signAndSend(tx: Transaction) {
    if (!provider) return;
    const latest = await connection.getLatestBlockhash("confirmed");
    tx.feePayer = new PublicKey(wallet);
    tx.recentBlockhash = latest.blockhash;
    const signed = await provider.signTransaction(tx);
    const signature = await connection.sendRawTransaction(signed.serialize());
    await connection.confirmTransaction({ signature, ...latest }, "confirmed");
    setTxLink(explorerTx(signature));
  }

  return (
    <div className="rounded-xl border border-border bg-background p-4 shadow-sm">
      <p className="text-[14px] font-medium">{token} 매수</p>
      <p className="text-[12px] text-muted-foreground">{poolName} · 테스트용 네트워크</p>
      {live ? (
        <div className="mt-3 space-y-1 text-[12px] leading-5 text-muted-foreground">
          <p>지금까지 모인 돈 {coins(live.state.deposits)}달러 코인 · 나간 증서 {coins(live.state.sharesMinted)} {token}</p>
          <p>수수료 0.30%를 떼고, 남은 돈 1달러 코인당 증서 1개입니다.</p>
          <p>내 증서 {held === null ? "—" : `${coins(held)} ${token}`}</p>
          {verified ? (
            <p>이번 달 감축 확인은 끝났습니다. 나눔을 열 수 있습니다.</p>
          ) : (
            <p>이번 보고는 보류라 나눔은 열리지 않습니다. 증서는 살 수 있습니다.</p>
          )}
          {funded && live.month ? (
            <p>넣어 둔 나눔 {coins(live.month.total)}달러 코인 · 이미 받아 간 {coins(live.month.claimed)}</p>
          ) : null}
          <p><a className="underline underline-offset-2" href={live.explorer.state}>자세히 보기</a></p>
        </div>
      ) : (
        <p className="mt-3 text-[12px] text-muted-foreground">{chain.error || "테스트용 네트워크를 읽는 중"}</p>
      )}
      <label className="mt-4 block rounded-lg bg-muted/70 px-3 py-3">
        <span className="flex items-center justify-between text-[12px] text-muted-foreground">
          내는 금액
          <span className="inline-flex items-center gap-1.5 text-foreground"><UsdcMark /> 달러 코인</span>
        </span>
        <Input
          inputMode="decimal"
          value={pay}
          placeholder="0.00"
          onChange={(event) => setPay(event.target.value.replace(/[^0-9.]/g, ""))}
          className="mt-1 h-9 border-0 bg-transparent p-0 text-[22px] font-medium shadow-none focus-visible:ring-0"
          aria-label="내는 달러 코인"
        />
      </label>
      <p className="mt-2 text-[12px] text-muted-foreground">받는 증서 {coins(shares)} {token}. 시장 가격이 아닙니다.</p>
      {!wallet ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button className="h-11 rounded-md" onClick={() => void connect("phantom")}>팬텀 지갑</Button>
          <Button variant="outline" className="h-11 rounded-md" onClick={() => void connect("solflare")}>솔플레어 지갑</Button>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="truncate text-[12px] text-muted-foreground">{wallet}</p>
          <Button variant="outline" className="h-10 w-full rounded-md" disabled={busy} onClick={() => void faucet()}>
            데모 본인 확인 후 시험용 달러 코인 받기
          </Button>
          <Button className="h-11 w-full rounded-md" disabled={busy || !live || base <= ZERO} onClick={() => void invest()}>
            이 금액으로 투자
          </Button>
          <label className="block text-[12px] text-muted-foreground">
            확인된 지갑으로 보내기
            <Input value={sendTo} onChange={(event) => setSendTo(event.target.value)} placeholder="받는 지갑" className="mt-1 h-9" aria-label="받는 지갑" />
          </label>
          <div className="flex gap-2">
            <Input value={sendAmount} onChange={(event) => setSendAmount(event.target.value.replace(/[^0-9.]/g, ""))} placeholder="증서 수" className="h-9" aria-label="보내는 증서 수" />
            <Button variant="outline" className="h-9 rounded-md" disabled={busy} onClick={() => void transferShares()}>보내기</Button>
          </div>
          {verified && !funded ? (
            <Button variant="outline" className="h-10 w-full rounded-md" disabled={busy} onClick={() => void fundMonth()}>
              가정한 리스료 입금
            </Button>
          ) : null}
          {funded ? (
            <Button className="h-10 w-full rounded-md" disabled={busy || !held || held <= ZERO} onClick={() => void claim()}>
              내 몫 받기
            </Button>
          ) : null}
        </div>
      )}
      <p className="mt-2 text-[12px] text-muted-foreground">지갑 앱을 테스트용 네트워크로 두세요. 받는 코인은 이 풀을 시험하려고 만든 달러 코인입니다.</p>
      {note ? <p className="mt-2 text-[12px] text-wake">{note}</p> : null}
      {txLink ? <p className="mt-1 text-[12px]"><a className="underline underline-offset-2" href={txLink}>거래 기록 보기</a></p> : null}
      {error ? <p className="mt-2 text-[12px] text-hold">{error}</p> : null}
    </div>
  );
}
