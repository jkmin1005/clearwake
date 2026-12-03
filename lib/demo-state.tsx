"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Transaction } from "@solana/web3.js";
import { DEMO_ADDRESS } from "./data";

const SIM_KEY = "clearwake-sim";
const WALLET_KEY = "clearwake-wallet";
const THEME_KEY = "clearwake-theme";

export type WalletKind = "phantom" | "solflare" | "demo";

export interface SolanaWalletProvider {
  isPhantom?: boolean;
  publicKey: { toString(): string } | null;
  connect: () => Promise<{ publicKey: { toString(): string } }>;
  disconnect?: () => Promise<void>;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
}

interface Snapshot {
  injected: string[];
  connected: boolean;
  walletKind: WalletKind | null;
  address: string | null;
}

const serverSnapshot: Snapshot = {
  injected: [],
  connected: false,
  walletKind: null,
  address: null,
};

let snapshot: Snapshot = serverSnapshot;
let activeProvider: SolanaWalletProvider | null = null;
let loaded = false;
const listeners = new Set<() => void>();
const themeListeners = new Set<() => void>();

export function detectInjectedWallets(): {
  phantom: SolanaWalletProvider | null;
  solflare: SolanaWalletProvider | null;
} {
  if (typeof window === "undefined") return { phantom: null, solflare: null };
  const browser = window as Window & {
    solana?: SolanaWalletProvider;
    solflare?: SolanaWalletProvider;
  };
  return {
    phantom: browser.solana?.isPhantom ? browser.solana : null,
    solflare: browser.solflare ?? null,
  };
}

function loadSnapshot(): Snapshot {
  if (loaded || typeof window === "undefined") return snapshot;
  loaded = true;
  try {
    const raw = sessionStorage.getItem(SIM_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const injected =
      Array.isArray(parsed) && parsed.every((item) => typeof item === "string") ? parsed : [];
    const savedWallet = sessionStorage.getItem(WALLET_KEY);
    if (savedWallet === "1" || savedWallet === "demo") {
      snapshot = {
        injected,
        connected: true,
        walletKind: "demo",
        address: DEMO_ADDRESS,
      };
    } else {
      snapshot = { injected, connected: false, walletKind: null, address: null };
    }
  } catch {
    snapshot = serverSnapshot;
  }
  return snapshot;
}

function emit() {
  listeners.forEach((listener) => listener());
}

function write(next: Snapshot) {
  snapshot = next;
  loaded = true;
  try {
    sessionStorage.setItem(SIM_KEY, JSON.stringify(next.injected));
    if (next.connected && next.walletKind === "demo") {
      sessionStorage.setItem(WALLET_KEY, "demo");
    } else {
      sessionStorage.removeItem(WALLET_KEY);
    }
  } catch {
    // ignore storage errors
  }
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return loadSnapshot();
}

function getServerSnapshot() {
  return serverSnapshot;
}

function subscribeTheme(listener: () => void) {
  themeListeners.add(listener);
  return () => themeListeners.delete(listener);
}

function getTheme() {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function getServerTheme() {
  return "light" as const;
}

export function useDemo() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const theme = useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);

  const inject = useCallback((reportId: string) => {
    const current = loadSnapshot();
    if (current.injected.includes(reportId)) return;
    write({ ...current, injected: [...current.injected, reportId] });
  }, []);

  const reset = useCallback((reportId: string) => {
    const current = loadSnapshot();
    write({ ...current, injected: current.injected.filter((id) => id !== reportId) });
  }, []);

  const connect = useCallback(() => {
    activeProvider = null;
    write({
      ...loadSnapshot(),
      connected: true,
      walletKind: "demo",
      address: DEMO_ADDRESS,
    });
  }, []);

  const connectWallet = useCallback(async (kind: "phantom" | "solflare"): Promise<string> => {
    const found = detectInjectedWallets()[kind];
    if (!found) {
      throw new Error(
        kind === "phantom"
          ? "이 브라우저에 팬텀(Phantom) 지갑이 설치되어 있지 않습니다."
          : "이 브라우저에 솔플레어(Solflare) 지갑이 설치되어 있지 않습니다.",
      );
    }
    const res = await found.connect();
    const pubkey = res?.publicKey?.toString() ?? found.publicKey?.toString();
    if (!pubkey) throw new Error("지갑 주소를 읽지 못했습니다.");
    activeProvider = found;
    write({
      ...loadSnapshot(),
      connected: true,
      walletKind: kind,
      address: pubkey,
    });
    return pubkey;
  }, []);

  const disconnect = useCallback(() => {
    const prev = activeProvider;
    activeProvider = null;
    if (prev?.disconnect) {
      void prev.disconnect().catch(() => {});
    }
    write({
      ...loadSnapshot(),
      connected: false,
      walletKind: null,
      address: null,
    });
  }, []);

  const toggleTheme = useCallback(() => {
    const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    localStorage.setItem(THEME_KEY, next);
    themeListeners.forEach((listener) => listener());
  }, []);

  return {
    injected: state.injected,
    inject,
    reset,
    isInjected: (reportId: string) => state.injected.includes(reportId),
    connected: state.connected,
    walletKind: state.walletKind,
    isRealWallet: state.walletKind === "phantom" || state.walletKind === "solflare",
    address: state.address,
    provider: activeProvider,
    connect,
    connectWallet,
    disconnect,
    theme,
    toggleTheme,
  };
}
