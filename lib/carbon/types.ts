export type CarbonAsset = "EUA" | "KAU";
export type SharePoolId = "sc-connector" | "estraden" | "pyxis-ocean" | "busan-amp";
export type LoanDirection = "borrow-credit" | "borrow-usdc" | "share-to-credit" | "share-to-usdc";
export type LoanStatus = "active" | "repaid";

export interface CarbonAssetConfig {
  symbol: "cwEUA" | "cwKAU";
  name: string;
  regime: "EU ETS" | "K-ETS";
  decimals: number;
  mint: string;
  treasuryVault: string;
  collateralVault: string;
  initTx: string;
  genesisIssuanceTx: string;
}

export interface ShareCollateralConfig {
  poolId: SharePoolId;
  symbol: string;
  name: string;
  shareMint: string;
  collateralVault: string;
  unitPriceUsd: number;
  decimals: number;
}

export interface CarbonConfig {
  cluster: string;
  authority: string;
  usdcMint: string;
  usdcMarketVault: string;
  usdcCollateralVault: string;
  usdcInitTx: string;
  createdAt: string;
  assets: Record<CarbonAsset, CarbonAssetConfig>;
  shareCollaterals: Record<SharePoolId, ShareCollateralConfig>;
  shareCollateralInitTx?: string;
}

export interface CarbonIssuance {
  id: string;
  reportId: string;
  poolId: string;
  poolName: string;
  asset: CarbonAsset;
  tonnes: number;
  recipient: string;
  destination: "treasury" | "wallet";
  issuer: string;
  txSignature: string;
  createdAt: string;
}

export interface CarbonTrade {
  id: string;
  asset: CarbonAsset;
  wallet: string;
  tonnes: number;
  priceUsd: number;
  feeUsd: number;
  totalUsd: number;
  txSignature: string;
  createdAt: string;
}

export interface CarbonRetirement {
  id: string;
  asset: CarbonAsset;
  wallet: string;
  tonnes: number;
  beneficiary: string;
  purpose: string;
  txSignature: string;
  createdAt: string;
}

export interface CarbonLoan {
  id: string;
  direction: LoanDirection;
  asset: CarbonAsset;
  borrower: string;
  status: LoanStatus;
  /** For borrow-credit / share-to-credit: borrowed cwEUA/cwKAU tonnes */
  borrowedTonnes: number;
  /** For borrow-credit: locked USDC collateral */
  collateralUsdc: number;
  /** For borrow-usdc / share-to-usdc: borrowed USDC principal */
  borrowedUsdc: number;
  /** For borrow-usdc: locked cwEUA/cwKAU collateral tonnes */
  collateralTonnes: number;
  /** For share-to-credit / share-to-usdc: locked Token-2022 equipment share info */
  collateralSharePoolId?: SharePoolId;
  collateralShareSymbol?: string;
  collateralShares?: number;
  apr: number;
  entryPriceUsd: number;
  openTxSignature: string;
  repayTxSignature?: string;
  interestPaidUsd?: number;
  openedAt: string;
  repaidAt?: string;
}

export interface CarbonLedger {
  version: number;
  updatedAt: string;
  issuances: CarbonIssuance[];
  trades: CarbonTrade[];
  retirements: CarbonRetirement[];
  loans: CarbonLoan[];
}

export interface CarbonPriceQuote {
  asset: CarbonAsset;
  symbol: "cwEUA" | "cwKAU";
  name: string;
  regime: "EU ETS" | "K-ETS";
  priceUsd: number;
  nativePrice: string;
  sourceLabel: string;
  asOf: string;
  isAssumption: boolean;
  fxDetail?: string;
}

export interface MintableReportQuota {
  reportId: string;
  poolId: string;
  poolName: string;
  periodLabel: string;
  asset: CarbonAsset;
  regime: "EU ETS" | "K-ETS";
  status: "verified" | "hold" | "pending";
  verifiedTonnes: number;
  issuedTonnes: number;
  remainingTonnes: number;
  ciHalfWidthPct: number | null;
  eligible: boolean;
  blockReason: string | null;
}

export interface EnrichedLoan extends CarbonLoan {
  currentPriceUsd: number;
  debtValueUsd: number;
  collateralValueUsd: number;
  currentLtv: number;
  liqLtv: number;
  healthFactor: number;
  accruedInterestUsd: number;
}

export interface CarbonVaultBalances {
  euaTreasury: number;
  euaCollateral: number;
  euaTotalSupply: number;
  kauTreasury: number;
  kauCollateral: number;
  kauTotalSupply: number;
  usdcMarketLiquidity: number;
  usdcCollateralLocked: number;
  shareCollateralLocked: Record<SharePoolId, number>;
  totalShareCollateralUsd: number;
}

export interface CarbonOverview {
  config: CarbonConfig;
  prices: Record<CarbonAsset, CarbonPriceQuote>;
  vaults: CarbonVaultBalances;
  quotas: MintableReportQuota[];
  issuances: CarbonIssuance[];
  trades: CarbonTrade[];
  retirements: CarbonRetirement[];
  loans: EnrichedLoan[];
  stats: {
    totalVerifiedTonnes: number;
    totalIssuedTonnes: number;
    totalRetiredTonnes: number;
    totalTradeVolumeUsd: number;
    activeLoansCount: number;
    activeDebtUsd: number;
    activeCollateralUsd: number;
  };
}
