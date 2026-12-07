"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import { WalletContext, type ClearwakeWalletState, type ListedWallet } from "@/lib/wallet";

type Kind = "phantom" | "solflare" | "backpack";

type Injected = {
  isPhantom?: boolean;
  publicKey: { toString(): string } | null;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toString(): string } }>;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
  disconnect?: () => Promise<void>;
};

const LABELS: Record<Kind, string> = {
  phantom: "팬텀 지갑",
  solflare: "솔플레어 지갑",
  backpack: "백팩 지갑",
};

function readInjected(kind: Kind): Injected | null {
  if (typeof window === "undefined") return null;
  const browser = window as Window & {
    solana?: Injected;
    solflare?: Injected;
    backpack?: Injected;
  };
  if (kind === "phantom") return browser.solana?.isPhantom ? browser.solana : null;
  if (kind === "solflare") return browser.solflare ?? null;
  return browser.backpack ?? null;
}

export function DirectWalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [provider, setProvider] = useState<Injected | null>(null);
  const [wallets, setWallets] = useState<ListedWallet[]>([]);

  const connectNamed = useCallback(async (kind: Kind) => {
    const found = readInjected(kind);
    if (!found) {
      throw new Error(`${LABELS[kind]}이 이 브라우저에 없습니다.`);
    }
    const connected = await found.connect();
    const next = connected.publicKey.toString();
    setProvider(found);
    setAddress(next);
    setLabel(LABELS[kind]);
    setWallets((current) => {
      const rest = current.filter((item) => item.address !== next);
      return [...rest, { address: next, name: LABELS[kind] }];
    });
  }, []);

  const disconnect = useCallback(async () => {
    try {
      await provider?.disconnect?.();
    } catch {
      // the wallet may already be closed
    }
    setProvider(null);
    setAddress(null);
    setLabel("");
  }, [provider]);

  const signAndSend = useCallback(
    async (tx: Transaction, connection: Connection) => {
      if (!provider || !address) throw new Error("먼저 지갑을 연결해 주세요.");
      const owner = new PublicKey(address);
      const latest = await connection.getLatestBlockhash("confirmed");
      tx.feePayer = owner;
      tx.recentBlockhash = latest.blockhash;
      const signed = await provider.signTransaction(tx);
      const signature = await connection.sendRawTransaction(signed.serialize());
      await connection.confirmTransaction({ signature, ...latest }, "confirmed");
      return signature;
    },
    [address, provider],
  );

  const signPreparedTx = useCallback(
    async (txBase64: string) => {
      if (!provider || !address) throw new Error("먼저 지갑을 연결해 주세요.");
      const binary = atob(txBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const tx = Transaction.from(bytes);
      const signed = await provider.signTransaction(tx);
      const outBytes = signed.serialize({ requireAllSignatures: false, verifySignatures: false });
      let out = "";
      for (let i = 0; i < outBytes.length; i += 1) out += String.fromCharCode(outBytes[i]);
      return btoa(out);
    },
    [address, provider],
  );

  const value = useMemo<ClearwakeWalletState>(
    () => ({
      ready: true,
      authenticated: Boolean(address),
      connected: Boolean(address),
      address,
      walletLabel: label,
      userLabel: null,
      isEmbedded: false,
      creatingWallet: false,
      privyEnabled: false,
      wallets,
      selectWallet: setAddress,
      login: () => {
        void connectNamed("phantom").catch(() => undefined);
      },
      connectExternal: () => {
        void connectNamed("phantom").catch(() => undefined);
      },
      connectNamed,
      createEmbeddedWallet: async () => null,
      disconnect,
      signAndSend,
      signPreparedTx,
    }),
    [address, label, wallets, connectNamed, disconnect, signAndSend, signPreparedTx],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
