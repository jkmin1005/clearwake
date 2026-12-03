"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DEMO_ADDRESS } from "./data";

const SIM_KEY = "clearwake-sim";
const WALLET_KEY = "clearwake-wallet";
const THEME_KEY = "clearwake-theme";

interface Snapshot {
  injected: string[];
  connected: boolean;
}

const serverSnapshot: Snapshot = { injected: [], connected: false };
let snapshot: Snapshot = serverSnapshot;
let loaded = false;
const listeners = new Set<() => void>();
const themeListeners = new Set<() => void>();

function loadSnapshot(): Snapshot {
  if (loaded || typeof window === "undefined") return snapshot;
  loaded = true;
  try {
    const raw = sessionStorage.getItem(SIM_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const injected =
      Array.isArray(parsed) && parsed.every((item) => typeof item === "string") ? parsed : [];
    snapshot = {
      injected,
      connected: sessionStorage.getItem(WALLET_KEY) === "1",
    };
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
  sessionStorage.setItem(SIM_KEY, JSON.stringify(next.injected));
  if (next.connected) sessionStorage.setItem(WALLET_KEY, "1");
  else sessionStorage.removeItem(WALLET_KEY);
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
    write({ ...loadSnapshot(), connected: true });
  }, []);

  const disconnect = useCallback(() => {
    write({ ...loadSnapshot(), connected: false });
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
    address: state.connected ? DEMO_ADDRESS : null,
    connect,
    disconnect,
    theme,
    toggleTheme,
  };
}
