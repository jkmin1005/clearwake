export type ChainPool = {
  id: number;
  state: string;
  shareMint: string;
  vault: string;
  distVault: string;
  extraMetas: string;
  payoutPeriod: number;
  /** Present only when the installation cost was supplied at registration. */
  raiseUsd?: number;
  reports: Record<string, { address: string; baseline: number[] }>;
};

export type ChainFile = {
  cluster: "devnet";
  programId: string;
  usdcMint: string;
  publishers: string[];
  pools: Record<string, ChainPool>;
};
