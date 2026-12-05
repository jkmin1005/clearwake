"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Check, Copy, Wallet } from "lucide-react";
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
import { useWallet } from "@/lib/wallet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { truncateAddress } from "@/lib/format";
import { claimIx, claimPda, depositIx, explorerTx, monthPda, netShares } from "@/lib/chain/program";

const ZERO = BigInt(0);

function coins(base: string | bigint | null) {
  if (base === null) return "—";
  return (Number(base) / 1_000_000).toLocaleString("ko-KR", { maximumFractionDigits: 2 });
}

export function DevnetBuy({ token, poolName, poolId }: { token: string; poolName: string; poolId: string }) {
  const chain = useChain(poolId);
  const connection = useMemo(() => new Connection("https://api.devnet.solana.com", "confirmed"), []);
  const [pay, setPay] = useState("");
  const privyWallet = useWallet();
  const wallet = privyWallet.address ?? "";
  const [held, setHeld] = useState<bigint | null>(null);
  const [sendTo, setSendTo] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [txLink, setTxLink] = useState("");
  const [copied, setCopied] = useState(false);
  const live = chain.data;
  const amount = Number(pay);
  const base = Number.isFinite(amount) && amount > 0 ? BigInt(Math.round(amount * 1_000_000)) : ZERO;
  const shares = base > ZERO ? netShares(base) : ZERO;
  const verified = live?.report.status === 1 && !live.report.paused;
  const funded = Boolean(live?.month);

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

  async function copyWalletAddress() {
    if (!wallet) return;
    try {
      await navigator.clipboard.writeText(wallet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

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
      const body = await response.json() as { error?: string; explorer?: string; gasFunded?: boolean };
      if (!response.ok) throw new Error(body.error ?? "테스트 USDC 지급에 실패했습니다.");
      setNote(
        body.gasFunded
          ? "데모 본인확인을 마쳤고, 시험용 달러 코인 1,000개와 수수료용 솔을 넣었습니다."
          : "데모 본인확인을 마쳤고, 시험용 달러 코인 1,000개를 넣었습니다.",
      );
      setTxLink(body.explorer ?? "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "테스트 USDC 지급에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function sendSigned(tx: Transaction) {
    const signature = await privyWallet.signAndSend(tx, connection);
    setTxLink(explorerTx(signature));
  }

  async function invest() {
    if (!live || !wallet || base <= ZERO) return;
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
      await sendSigned(tx);
      setNote(`${amount.toLocaleString("ko-KR")} USDC 예치가 완료되었습니다. 수수료 0.30% 차감 후 ${coins(shares)} ${token} 증서가 발행되었습니다.`);
      chain.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "매입 트랜잭션이 거절되었습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function transferShares() {
    if (!live || !wallet) return;
    let destination: PublicKey;
    try {
      destination = new PublicKey(sendTo.trim());
    } catch {
      setError("올바른 Solana 지갑 주소가 아닙니다.");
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
        await sendSigned(open);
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
      await sendSigned(tx);
      setNote("본인확인을 마친 지갑으로 증서를 보냈습니다.");
      chain.reload();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "증서 전송에 실패했습니다.";
      setError(message.includes("InvalidAccountData") ? "받는 쪽이 데모 본인확인을 아직 하지 않았습니다." : message);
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
      if (!response.ok) throw new Error(body.error ?? "월 배분금 예치에 실패했습니다.");
      setNote("이번 회차 리스료 및 탄소 절감 배분금이 분배 금고에 예치되었습니다.");
      setTxLink(body.explorer ?? "");
      chain.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "월 배분금 예치에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function claim() {
    if (!live || !wallet || !live.month) return;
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
      await sendSigned(tx);
      setNote("보유 증서 비율에 따라 이번 회차 배분금이 지갑으로 수령되었습니다.");
      chain.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "배분금 청구에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="surface-card rounded-2xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[15px] font-semibold tracking-tight">{token} 증서 매입</p>
          <p className="text-[12px] text-muted-foreground">{poolName} · 테스트망</p>
        </div>
        {live ? (
          <a
            href={live.explorer.state}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 text-[11.5px] font-medium text-muted-foreground hover:text-wake"
          >
            온체인 계좌
            <ArrowUpRight className="size-3" />
          </a>
        ) : null}
      </div>

      {live ? (
        <div className="mt-3.5 space-y-2.5">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/80 bg-muted/35 p-2.5 text-[12px]">
            <div>
              <p className="text-[10.5px] text-muted-foreground">누적 예치금</p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums">{coins(live.state.deposits)} USDC</p>
            </div>
            <div>
              <p className="text-[10.5px] text-muted-foreground">발행 증서</p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums">{coins(live.state.sharesMinted)} {token}</p>
            </div>
            <div>
              <p className="text-[10.5px] text-muted-foreground">내 보유 증서</p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums">
                {held === null ? "—" : `${coins(held)} ${token}`}
              </p>
            </div>
            <div>
              <p className="text-[10.5px] text-muted-foreground">수익 배분 상태</p>
              <p className={verified ? "mt-0.5 font-medium text-ok" : "mt-0.5 font-medium text-hold"}>
                {verified ? "검증 완료 · 배분 가능" : "검증 보류 · 배분 정지"}
              </p>
            </div>
          </div>

          {funded && live.month ? (
            <p className="rounded-lg bg-ok-soft px-3 py-2 text-[12px] text-ok">
              예치된 배분금 <span className="font-mono font-semibold">{coins(live.month.total)} USDC</span> · 수령 완료{" "}
              <span className="font-mono font-semibold">{coins(live.month.claimed)} USDC</span>
            </p>
          ) : null}
        </div>
      ) : (
        <div className="mt-3.5 h-24 animate-pulse rounded-xl bg-muted/60" />
      )}

      <label className="mt-4 block rounded-xl border border-border bg-muted/40 px-3.5 py-3">
        <span className="flex items-center justify-between text-[12px] text-muted-foreground">
          <span>투자 금액</span>
          <span className="inline-flex items-center gap-1.5 font-mono font-medium text-foreground">
            <UsdcMark /> USDC
          </span>
        </span>
        <Input
          inputMode="decimal"
          value={pay}
          placeholder="0.00"
          onChange={(event) => setPay(event.target.value.replace(/[^0-9.]/g, ""))}
          className="mt-1 h-9 border-0 bg-transparent p-0 font-mono text-[22px] font-semibold shadow-none focus-visible:ring-0"
          aria-label="투자 금액 (USDC)"
        />
      </label>

      <div className="mt-2.5 flex items-center justify-between rounded-xl border border-border/70 bg-background/70 px-3.5 py-2.5 text-[12.5px]">
        <span className="text-muted-foreground">예상 수령 증서</span>
        <span className="font-mono font-semibold tabular-nums">
          {coins(shares)} {token}
        </span>
      </div>
      <p className="mt-1.5 text-[11px] leading-4 text-muted-foreground">
        매입 수수료 0.30% 차감 후 액면 1 USDC당 1 {token}이 발행됩니다. (유통 시장가 아님)
      </p>

      {!wallet ? (
        <div className="mt-4 space-y-2">
          {privyWallet.privyEnabled && !privyWallet.authenticated ? (
            <Button
              className="h-10 w-full rounded-lg bg-wake text-white hover:bg-wake/90"
              disabled={!privyWallet.ready}
              onClick={() => privyWallet.login()}
            >
              <Wallet className="size-4" />
              이메일로 로그인
            </Button>
          ) : null}
          {privyWallet.privyEnabled && privyWallet.authenticated && !privyWallet.address ? (
            <Button
              className="h-10 w-full rounded-lg bg-wake text-white hover:bg-wake/90"
              disabled={privyWallet.creatingWallet}
              onClick={() => void privyWallet.createEmbeddedWallet()}
            >
              <Wallet className="size-4" />
              {privyWallet.creatingWallet ? "지갑 만드는 중" : "내장 지갑 만들기"}
            </Button>
          ) : null}
          <div className="grid grid-cols-3 gap-2">
            <Button variant="outline" className="h-9 rounded-lg text-[12px]" onClick={() => void privyWallet.connectNamed("phantom").catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "지갑을 열지 못했습니다."))}>팬텀</Button>
            <Button variant="outline" className="h-9 rounded-lg text-[12px]" onClick={() => void privyWallet.connectNamed("solflare").catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "지갑을 열지 못했습니다."))}>솔플레어</Button>
            <Button variant="outline" className="h-9 rounded-lg text-[12px]" onClick={() => void privyWallet.connectNamed("backpack").catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "지갑을 열지 못했습니다."))}>백팩</Button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-1.5 text-[11.5px]">
            <span className="text-muted-foreground">{privyWallet.walletLabel}</span>
            <button
              type="button"
              onClick={() => void copyWalletAddress()}
              className="inline-flex items-center gap-1 font-mono font-medium hover:text-wake"
            >
              {truncateAddress(wallet)}
              {copied ? <Check className="size-3 text-ok" /> : <Copy className="size-3 text-muted-foreground" />}
            </button>
          </div>
          <Button variant="outline" className="h-9 w-full rounded-lg text-[12.5px]" disabled={busy} onClick={() => void faucet()}>
            데모 본인확인 후 시험용 달러 코인 받기
          </Button>
          <Button className="h-10 w-full rounded-lg bg-wake text-white hover:bg-wake/90" disabled={busy || !live || base <= ZERO} onClick={() => void invest()}>
            증서 매입하기
          </Button>

          <div className="border-t border-border pt-3">
            <p className="mb-1.5 text-[11.5px] font-medium text-muted-foreground">본인확인을 마친 지갑으로 보내기</p>
            <Input
              value={sendTo}
              onChange={(event) => setSendTo(event.target.value)}
              placeholder="수신 Solana 지갑 주소"
              className="h-9 font-mono text-[12px]"
              aria-label="수신 지갑 주소"
            />
            <div className="mt-1.5 flex gap-2">
              <Input
                value={sendAmount}
                onChange={(event) => setSendAmount(event.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="전송 수량"
                className="h-9 font-mono text-[12.5px]"
                aria-label="전송 수량"
              />
              <Button variant="outline" className="h-9 rounded-lg px-4" disabled={busy} onClick={() => void transferShares()}>
                전송
              </Button>
            </div>
          </div>

          {verified && !funded ? (
            <Button variant="outline" className="h-9 w-full rounded-lg text-[12.5px]" disabled={busy} onClick={() => void fundMonth()}>
              월 배분금 예치 (시뮬레이션)
            </Button>
          ) : null}
          {funded ? (
            <Button className="h-10 w-full rounded-lg" disabled={busy || !held || held <= ZERO} onClick={() => void claim()}>
              내 배분금 청구하기
            </Button>
          ) : null}
        </div>
      )}

      <p className="mt-3 text-[11px] leading-4 text-muted-foreground">
        팬텀, 솔플레어, 백팩으로 테스트망에 바로 연결합니다. 이메일 로그인은 따로 켠 경우에만 보입니다.
      </p>
      {note ? <p className="mt-2 rounded-lg bg-wake-soft px-2.5 py-1.5 text-[12px] text-wake">{note}</p> : null}
      {txLink ? (
        <p className="mt-1.5 text-[12px]">
          <a className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-wake" href={txLink} target="_blank" rel="noreferrer">
            Solana Explorer에서 거래 확인
            <ArrowUpRight className="size-3" />
          </a>
        </p>
      ) : null}
      {error ? <p className="mt-2 rounded-lg bg-hold-soft px-2.5 py-1.5 text-[12px] text-hold">{error}</p> : null}
    </div>
  );
}
