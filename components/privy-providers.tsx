"use client";

import { useMemo, type ReactNode } from "react";
import { PrivyProvider, type PrivyClientConfig } from "@privy-io/react-auth";
import { toSolanaWalletConnectors } from "@privy-io/react-auth/solana";
import { createSolanaRpc, createSolanaRpcSubscriptions } from "@solana/kit";
import { DirectWalletProvider } from "@/lib/direct-wallet";
import { ClearwakeWalletProvider } from "@/lib/wallet";
import { useDemo } from "@/lib/demo-state";

const PRIVY_APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID?.trim() ?? "";

const solanaConnectors = toSolanaWalletConnectors({
  shouldAutoConnect: true,
});

const solanaRpcs = {
  "solana:devnet": {
    rpc: createSolanaRpc("https://api.devnet.solana.com"),
    rpcSubscriptions: createSolanaRpcSubscriptions("wss://api.devnet.solana.com"),
    blockExplorerUrl: "https://explorer.solana.com/?cluster=devnet",
  },
};

export function PrivyProviders({ children }: { children: ReactNode }) {
  if (!PRIVY_APP_ID) {
    return <DirectWalletProvider>{children}</DirectWalletProvider>;
  }
  return <PrivyShell appId={PRIVY_APP_ID}>{children}</PrivyShell>;
}

function PrivyShell({ appId, children }: { appId: string; children: ReactNode }) {
  const { theme } = useDemo();

  const config = useMemo<PrivyClientConfig>(
    () => ({
      appearance: {
        theme: theme === "dark" ? "dark" : "light",
        accentColor: "#0E7490",
        walletChainType: "solana-only",
        walletList: ["detected_solana_wallets", "phantom", "solflare", "backpack"],
      },
      externalWallets: {
        solana: {
          connectors: solanaConnectors,
          chain: "solana:devnet",
        },
      },
      solana: {
        rpcs: solanaRpcs,
      },
      embeddedWallets: {
        solana: {
          createOnLogin: "users-without-wallets",
        },
      },
    }),
    [theme],
  );

  return (
    <PrivyProvider appId={appId} config={config}>
      <ClearwakeWalletProvider>{children}</ClearwakeWalletProvider>
    </PrivyProvider>
  );
}
