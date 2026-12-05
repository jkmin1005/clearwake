import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  type AccountMeta,
} from "@solana/web3.js";

export const PROGRAM_ID = new PublicKey("HfRKCQY9caGewSijtktQtxYUefDWXUMkYx9ExAnGCE9w");
export const PERIOD = 2025;
export const BASELINE = [239.1, 244.4, 237.1, 242.9];
export const PRICE_USDC_PER_SHARE = BigInt(1_000_000);

const DISC = {
  init_state: "7cd5498850258d36",
  init_report: "7025a6d661b6480e",
  submit: "58a666b5a27faa30",
  revise: "d0a61da7e846b199",
  reset: "1751fb548ab7f0d6",
  deposit: "f223c68952e1f2b6",
  fund: "dabc6fdd9871ae07",
  claim: "3ec6d6c1d59f6cd2",
  allow: "3c678c416e6d93a4",
  init_metas: "6c8d6a435a61e07d",
} as const;

export const POOLS = {
  "sc-connector": 0,
  estraden: 1,
  "pyxis-ocean": 2,
} as const;

export type PoolKey = keyof typeof POOLS;

export function netShares(amount: bigint): bigint {
  const fee = (amount * BigInt(30)) / BigInt(10_000);
  const net = amount - fee;
  return (net * BigInt(1_000_000)) / PRICE_USDC_PER_SHARE;
}

function disc(hex: string): Buffer {
  return Buffer.from(hex, "hex");
}

const U64_MASK = BigInt("0xffffffff");

/** Writes a u64 without Buffer.writeBigUInt64LE, which the browser Buffer polyfill does not implement. */
export function writeU64LE(target: Uint8Array, value: bigint, offset: number): void {
  const lo = Number(value & U64_MASK);
  target[offset] = lo & 0xff;
  target[offset + 1] = (lo >> 8) & 0xff;
  target[offset + 2] = (lo >> 16) & 0xff;
  target[offset + 3] = (lo >> 24) & 0xff;
  const hi = Number((value >> BigInt(32)) & U64_MASK);
  target[offset + 4] = hi & 0xff;
  target[offset + 5] = (hi >> 8) & 0xff;
  target[offset + 6] = (hi >> 16) & 0xff;
  target[offset + 7] = (hi >> 24) & 0xff;
}

type U64Buffer = Uint8Array & {
  writeBigUInt64LE?: (value: bigint, offset?: number) => number;
};

/** Third-party instruction builders (the share-transfer hook) still call this method. */
export function installBrowserBufferU64(ctor: { prototype: U64Buffer } = Buffer): void {
  const proto = ctor.prototype;
  if (typeof proto.writeBigUInt64LE === "function") return;
  proto.writeBigUInt64LE = function writeBigUInt64LE(this: Uint8Array, value: bigint, offset = 0) {
    writeU64LE(this, value, offset);
    return offset + 8;
  };
}

installBrowserBufferU64();

function keys(rows: AccountMeta[]): AccountMeta[] {
  return rows;
}

export function poolPda(id: number) {
  return PublicKey.findProgramAddressSync([Buffer.from("pool"), Buffer.from([id])], PROGRAM_ID);
}

export function reportPda(id: number, period = PERIOD) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(period);
  return PublicKey.findProgramAddressSync([Buffer.from("report"), Buffer.from([id]), bytes], PROGRAM_ID);
}

export function monthPda(id: number, period: number) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(period);
  return PublicKey.findProgramAddressSync([Buffer.from("month"), Buffer.from([id]), bytes], PROGRAM_ID);
}

export function claimPda(month: PublicKey, wallet: PublicKey) {
  return PublicKey.findProgramAddressSync([Buffer.from("claim"), month.toBuffer(), wallet.toBuffer()], PROGRAM_ID);
}

export function allowPda(wallet: PublicKey) {
  return PublicKey.findProgramAddressSync([Buffer.from("allow"), wallet.toBuffer()], PROGRAM_ID);
}

export function extraMetasPda(shareMint: PublicKey) {
  return PublicKey.findProgramAddressSync([Buffer.from("extra-account-metas"), shareMint.toBuffer()], PROGRAM_ID);
}

export function explorerAddress(address: string) {
  return `https://explorer.solana.com/address/${address}?cluster=devnet`;
}

export function explorerTx(signature: string) {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

export function initStateIx(args: {
  authority: PublicKey;
  state: PublicKey;
  usdcMint: PublicKey;
  shareMint: PublicKey;
  vault: PublicKey;
  publishers: PublicKey[];
  id: number;
  raise: bigint;
}): TransactionInstruction {
  const data = Buffer.alloc(8 + 1 + 32 * 4 + 8 + 8);
  disc(DISC.init_state).copy(data, 0);
  data.writeUInt8(args.id, 8);
  args.publishers.forEach((publisher, index) => publisher.toBuffer().copy(data, 9 + index * 32));
  writeU64LE(data, PRICE_USDC_PER_SHARE, 9 + 128);
  writeU64LE(data, args.raise, 9 + 136);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: keys([
      { pubkey: args.authority, isSigner: true, isWritable: true },
      { pubkey: args.state, isSigner: false, isWritable: true },
      { pubkey: args.usdcMint, isSigner: false, isWritable: false },
      { pubkey: args.shareMint, isSigner: false, isWritable: false },
      { pubkey: args.vault, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ]),
    data,
  });
}

export function initReportIx(authority: PublicKey, state: PublicKey, report: PublicKey, id: number, period = PERIOD) {
  const data = Buffer.alloc(8 + 1 + 4);
  disc(DISC.init_report).copy(data, 0);
  data.writeUInt8(id, 8);
  data.writeUInt32LE(period, 9);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: authority, isSigner: true, isWritable: true },
      { pubkey: state, isSigner: false, isWritable: false },
      { pubkey: report, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function valueIx(name: "submit" | "revise", signer: PublicKey, state: PublicKey, report: PublicKey, id: number, index: number, value: number) {
  const data = Buffer.alloc(8 + 1 + 1 + 8);
  disc(DISC[name]).copy(data, 0);
  data.writeUInt8(id, 8);
  data.writeUInt8(index, 9);
  data.writeDoubleLE(value, 10);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: signer, isSigner: true, isWritable: false },
      { pubkey: state, isSigner: false, isWritable: true },
      { pubkey: report, isSigner: false, isWritable: true },
    ],
    data,
  });
}

export function resetIx(signer: PublicKey, state: PublicKey, report: PublicKey, id: number) {
  const data = Buffer.alloc(9);
  disc(DISC.reset).copy(data, 0);
  data.writeUInt8(id, 8);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: signer, isSigner: true, isWritable: false },
      { pubkey: state, isSigner: false, isWritable: true },
      { pubkey: report, isSigner: false, isWritable: true },
    ],
    data,
  });
}

export function depositIx(args: {
  investor: PublicKey;
  state: PublicKey;
  vault: PublicKey;
  shareMint: PublicKey;
  investorShare: PublicKey;
  tokenProgram: PublicKey;
  id: number;
  amount: bigint;
}) {
  const data = Buffer.alloc(8 + 1 + 8);
  disc(DISC.deposit).copy(data, 0);
  data.writeUInt8(args.id, 8);
  writeU64LE(data, args.amount, 9);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: args.investor, isSigner: true, isWritable: false },
      { pubkey: args.state, isSigner: false, isWritable: true },
      { pubkey: args.vault, isSigner: false, isWritable: false },
      { pubkey: args.shareMint, isSigner: false, isWritable: true },
      { pubkey: args.investorShare, isSigner: false, isWritable: true },
      { pubkey: args.tokenProgram, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function allowIx(authority: PublicKey, state: PublicKey, entry: PublicKey, wallet: PublicKey, id: number) {
  const data = Buffer.alloc(8 + 1 + 32);
  disc(DISC.allow).copy(data, 0);
  data.writeUInt8(id, 8);
  wallet.toBuffer().copy(data, 9);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: authority, isSigner: true, isWritable: true },
      { pubkey: state, isSigner: false, isWritable: false },
      { pubkey: entry, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function initMetasIx(authority: PublicKey, state: PublicKey, shareMint: PublicKey, extra: PublicKey, id: number) {
  const data = Buffer.alloc(9);
  disc(DISC.init_metas).copy(data, 0);
  data.writeUInt8(id, 8);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: authority, isSigner: true, isWritable: true },
      { pubkey: state, isSigner: false, isWritable: false },
      { pubkey: shareMint, isSigner: false, isWritable: false },
      { pubkey: extra, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function fundIx(args: {
  authority: PublicKey;
  state: PublicKey;
  report: PublicKey;
  month: PublicKey;
  payerUsdc: PublicKey;
  distVault: PublicKey;
  tokenProgram: PublicKey;
  id: number;
  period: number;
  carbon: bigint;
}) {
  const data = Buffer.alloc(8 + 1 + 4 + 8);
  disc(DISC.fund).copy(data, 0);
  data.writeUInt8(args.id, 8);
  data.writeUInt32LE(args.period, 9);
  writeU64LE(data, args.carbon, 13);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: args.authority, isSigner: true, isWritable: true },
      { pubkey: args.state, isSigner: false, isWritable: false },
      { pubkey: args.report, isSigner: false, isWritable: false },
      { pubkey: args.month, isSigner: false, isWritable: true },
      { pubkey: args.payerUsdc, isSigner: false, isWritable: true },
      { pubkey: args.distVault, isSigner: false, isWritable: true },
      { pubkey: args.tokenProgram, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function claimIx(args: {
  investor: PublicKey;
  state: PublicKey;
  month: PublicKey;
  mark: PublicKey;
  investorShare: PublicKey;
  investorUsdc: PublicKey;
  distVault: PublicKey;
  tokenProgram: PublicKey;
  id: number;
  period: number;
}) {
  const data = Buffer.alloc(8 + 1 + 4);
  disc(DISC.claim).copy(data, 0);
  data.writeUInt8(args.id, 8);
  data.writeUInt32LE(args.period, 9);
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: args.investor, isSigner: true, isWritable: true },
      { pubkey: args.state, isSigner: false, isWritable: false },
      { pubkey: args.month, isSigner: false, isWritable: true },
      { pubkey: args.mark, isSigner: false, isWritable: true },
      { pubkey: args.investorShare, isSigner: false, isWritable: false },
      { pubkey: args.investorUsdc, isSigner: false, isWritable: true },
      { pubkey: args.distVault, isSigner: false, isWritable: true },
      { pubkey: args.tokenProgram, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export type DecodedReport = {
  period: number;
  values: number[];
  baseline: number[];
  filled: number[];
  count: number;
  status: number;
  paused: boolean;
  median: number;
  ciLow: number;
  ciHigh: number;
  outlierBits: number;
  injected: boolean;
};

export function decodeReport(data: Uint8Array): DecodedReport {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let offset = 8;
  const period = view.getUint32(offset, true);
  offset += 4;
  const values = Array.from({ length: 4 }, () => {
    const value = view.getFloat64(offset, true);
    offset += 8;
    return value;
  });
  const baseline = Array.from({ length: 4 }, () => {
    const value = view.getFloat64(offset, true);
    offset += 8;
    return value;
  });
  const filled = Array.from({ length: 4 }, () => {
    const value = data[offset];
    offset += 1;
    return value;
  });
  const count = data[offset];
  offset += 1;
  const status = data[offset];
  offset += 1;
  const paused = data[offset] === 1;
  offset += 1;
  const median = view.getFloat64(offset, true);
  offset += 8;
  const ciLow = view.getFloat64(offset, true);
  offset += 8;
  const ciHigh = view.getFloat64(offset, true);
  offset += 8;
  const outlierBits = data[offset];
  offset += 1;
  const injected = data[offset] === 1;
  return { period, values, baseline, filled, count, status, paused, median, ciLow, ciHigh, outlierBits, injected };
}

export type DecodedState = {
  usdcMint: string;
  shareMint: string;
  vault: string;
  priceUsdcPerShare: string;
  paused: boolean;
  deposits: string;
  sharesMinted: string;
  raiseUsdc: string;
  monthlyLease: string;
  id: number;
};

export type DecodedMonth = {
  poolId: number;
  period: number;
  total: string;
  shares: string;
  claimed: string;
  lease: string;
  carbon: string;
};

export function decodeState(data: Uint8Array): DecodedState {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const usdcMint = new PublicKey(data.subarray(8 + 32 + 128, 8 + 32 + 128 + 32)).toBase58();
  const shareMint = new PublicKey(data.subarray(8 + 192, 8 + 224)).toBase58();
  const vault = new PublicKey(data.subarray(8 + 224, 8 + 256)).toBase58();
  const priceUsdcPerShare = view.getBigUint64(8 + 256, true).toString();
  const paused = data[8 + 264] === 1;
  const deposits = view.getBigUint64(8 + 265, true).toString();
  const sharesMinted = view.getBigUint64(8 + 273, true).toString();
  const raiseUsdc = data.length >= 298 ? view.getBigUint64(290, true).toString() : "0";
  const monthlyLease = data.length >= 306 ? view.getBigUint64(298, true).toString() : "0";
  const id = data.length >= 307 ? data[306] : 0;
  return { usdcMint, shareMint, vault, priceUsdcPerShare, paused, deposits, sharesMinted, raiseUsdc, monthlyLease, id };
}

export function decodeMonth(data: Uint8Array): DecodedMonth {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return {
    poolId: data[8],
    period: view.getUint32(9, true),
    total: view.getBigUint64(13, true).toString(),
    shares: view.getBigUint64(21, true).toString(),
    claimed: view.getBigUint64(29, true).toString(),
    lease: view.getBigUint64(37, true).toString(),
    carbon: view.getBigUint64(45, true).toString(),
  };
}
