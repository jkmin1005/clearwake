"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePrivy } from "@privy-io/react-auth";
import {
  useCreateWallet,
  useSignAndSendTransaction,
  useSignTransaction,
  useWallets,
  type ConnectedStandardSolanaWallet,
} from "@privy-io/react-auth/solana";
import { Connection, PublicKey, type Transaction } from "@solana/web3.js";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  const digits = [0];
  for (let i = 0; i < bytes.length; i += 1) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j += 1) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let leadingZeros = 0;
  while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) {
    leadingZeros += 1;
  }
  let out = "1".repeat(leadingZeros);
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    out += BASE58_ALPHABET[digits[i]];
  }
  return out;
}

export interface ListedWallet {
  address: string;
  name: string;
}

export interface ClearwakeWalletState {
  ready: boolean;
  authenticated: boolean;
  connected: boolean;
  address: string | null;
  walletLabel: string;
  userLabel: string | null;
  isEmbedded: boolean;
  creatingWallet: boolean;
  privyEnabled: boolean;
  wallets: ListedWallet[];
  selectWallet: (address: string) => void;
  login: () => void;
  connectExternal: () => void;
  connectNamed: (name: "phantom" | "solflare" | "backpack") => Promise<void>;
  createEmbeddedWallet: () => Promise<string | null>;
  disconnect: () => Promise<void>;
  signAndSend: (tx: Transaction, connection: Connection) => Promise<string>;
  signPreparedTx: (txBase64: string) => Promise<string>;
}

export const WalletContext = createContext<ClearwakeWalletState | null>(null);

export function ClearwakeWalletProvider({ children }: { children: ReactNode }) {
  const { ready: privyReady, authenticated, user, login: privyLogin, logout, connectWallet } = usePrivy();
  const { ready: walletsReady, wallets } = useWallets();
  const { createWallet } = useCreateWallet();
  const { signTransaction } = useSignTransaction();
  const { signAndSendTransaction } = useSignAndSendTransaction();

  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);
  const [creatingWallet, setCreatingWallet] = useState(false);

  const activeWallet = useMemo<ConnectedStandardSolanaWallet | null>(() => {
    if (wallets.length === 0) return null;
    if (selectedAddress) {
      const found = wallets.find((w) => w.address === selectedAddress);
      if (found) return found;
    }
    return wallets[0] ?? null;
  }, [wallets, selectedAddress]);

  const createEmbeddedWallet = useCallback(async (): Promise<string | null> => {
    setCreatingWallet(true);
    try {
      const res = await createWallet();
      const addr = res.wallet.address;
      setSelectedAddress(addr);
      return addr;
    } finally {
      setCreatingWallet(false);
    }
  }, [createWallet]);

  const login = useCallback(() => {
    privyLogin();
  }, [privyLogin]);

  const connectExternal = useCallback(() => {
    connectWallet({ walletChainType: "solana-only" });
  }, [connectWallet]);

  const connectNamed = useCallback(async () => {
    connectWallet({ walletChainType: "solana-only" });
  }, [connectWallet]);

  const disconnect = useCallback(async () => {
    setSelectedAddress(null);
    if (authenticated) {
      await logout();
    }
    for (const w of wallets) {
      try {
        await w.disconnect();
      } catch {
        // ignore embedded wallet disconnect errors
      }
    }
  }, [authenticated, logout, wallets]);

  const signAndSend = useCallback(
    async (tx: Transaction, connection: Connection): Promise<string> => {
      if (!activeWallet) {
        throw new Error("먼저 Privy 로그인 또는 Solana 지갑을 연결해 주세요.");
      }
      const owner = new PublicKey(activeWallet.address);
      const latest = await connection.getLatestBlockhash("confirmed");
      tx.feePayer = owner;
      tx.recentBlockhash = latest.blockhash;

      const serialized = new Uint8Array(
        tx.serialize({ requireAllSignatures: false, verifySignatures: false }),
      );

      try {
        const { signedTransaction } = await signTransaction({
          transaction: serialized,
          wallet: activeWallet,
          chain: "solana:devnet",
        });
        const signature = await connection.sendRawTransaction(signedTransaction);
        await connection.confirmTransaction({ signature, ...latest }, "confirmed");
        return signature;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        const rejected = /reject|cancel|denied|declined|user closed/i.test(msg);
        if (rejected) {
          throw new Error("지갑에서 트랜잭션 서명이 취소되었습니다.");
        }
        const { signature: rawSig } = await signAndSendTransaction({
          transaction: serialized,
          wallet: activeWallet,
          chain: "solana:devnet",
        });
        const signature = encodeBase58(rawSig);
        await connection.confirmTransaction({ signature, ...latest }, "confirmed");
        return signature;
      }
    },
    [activeWallet, signTransaction, signAndSendTransaction],
  );

  const signPreparedTx = useCallback(
    async (txBase64: string): Promise<string> => {
      if (!activeWallet) {
        throw new Error("먼저 Privy 로그인 또는 Solana 지갑을 연결해 주세요.");
      }
      const binary = atob(txBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      try {
        const { signedTransaction } = await signTransaction({
          transaction: bytes,
          wallet: activeWallet,
          chain: "solana:devnet",
        });
        let out = "";
        for (let i = 0; i < signedTransaction.length; i += 1) {
          out += String.fromCharCode(signedTransaction[i]);
        }
        return btoa(out);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (/reject|cancel|denied|declined|user closed/i.test(msg)) {
          throw new Error("지갑에서 트랜잭션 서명이 취소되었습니다.");
        }
        throw err;
      }
    },
    [activeWallet, signTransaction],
  );

  const isEmbedded = activeWallet?.standardWallet.name === "Privy";
  const walletLabel = !activeWallet
    ? ""
    : isEmbedded
      ? "Privy 지갑"
      : activeWallet.standardWallet.name;

  const userLabel = useMemo(() => {
    if (!user) return null;
    if (user.email?.address) return user.email.address;
    if (user.google?.email) return user.google.email;
    if (user.phone?.number) return user.phone.number;
    return null;
  }, [user]);

  const value = useMemo<ClearwakeWalletState>(
    () => ({
      ready: privyReady && walletsReady,
      authenticated,
      connected: Boolean(activeWallet),
      address: activeWallet?.address ?? null,
      walletLabel,
      userLabel,
      isEmbedded,
      creatingWallet,
      privyEnabled: true,
      wallets: wallets.map((item) => ({
        address: item.address,
        name: item.standardWallet.name === "Privy" ? "내장 지갑" : item.standardWallet.name,
      })),
      selectWallet: setSelectedAddress,
      login,
      connectExternal,
      connectNamed,
      createEmbeddedWallet,
      disconnect,
      signAndSend,
      signPreparedTx,
    }),
    [
      privyReady,
      walletsReady,
      authenticated,
      activeWallet,
      walletLabel,
      userLabel,
      isEmbedded,
      creatingWallet,
      wallets,
      login,
      connectExternal,
      connectNamed,
      createEmbeddedWallet,
      disconnect,
      signAndSend,
      signPreparedTx,
    ],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): ClearwakeWalletState {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used inside ClearwakeWalletProvider");
  }
  return ctx;
}
