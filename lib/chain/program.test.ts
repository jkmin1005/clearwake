import { describe, expect, it } from "vitest";
import { Keypair, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { claimIx, depositIx, fundIx, installBrowserBufferU64, writeU64LE } from "./program";

function readU64LE(data: Uint8Array, offset: number): bigint {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getBigUint64(offset, true);
}

function withoutBigIntBufferWrites<T>(run: () => T): T {
  const proto = Buffer.prototype as unknown as { writeBigUInt64LE?: (value: bigint, offset?: number) => number };
  const saved = proto.writeBigUInt64LE;
  proto.writeBigUInt64LE = undefined;
  try {
    return run();
  } finally {
    proto.writeBigUInt64LE = saved;
  }
}

describe("client instruction encoding without browser BigInt buffer writes", () => {
  const owner = Keypair.generate().publicKey;
  const state = Keypair.generate().publicKey;
  const vault = Keypair.generate().publicKey;
  const share = Keypair.generate().publicKey;
  const ata = Keypair.generate().publicKey;

  it("encodes a buy amount when Buffer.writeBigUInt64LE is missing", () => {
    const amount = BigInt("1500000");
    const ix = withoutBigIntBufferWrites(() =>
      depositIx({
        investor: owner,
        state,
        vault,
        shareMint: share,
        investorShare: ata,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
        id: 3,
        amount,
      }),
    );
    expect(readU64LE(ix.data, 9)).toBe(amount);
    expect(ix.data[8]).toBe(3);
  });

  it("encodes a claim and a payout without that method", () => {
    withoutBigIntBufferWrites(() => {
      claimIx({
        investor: owner,
        state,
        month: Keypair.generate().publicKey,
        mark: Keypair.generate().publicKey,
        investorShare: ata,
        investorUsdc: vault,
        distVault: share,
        tokenProgram: PublicKey.default,
        id: 3,
        period: 2026,
      });
      const ix = fundIx({
        authority: owner,
        state,
        report: Keypair.generate().publicKey,
        month: Keypair.generate().publicKey,
        payerUsdc: vault,
        distVault: share,
        tokenProgram: PublicKey.default,
        id: 3,
        period: 2026,
        carbon: BigInt("7650546092"),
      });
      expect(readU64LE(ix.data, 13)).toBe(BigInt("7650546092"));
    });
  });

  it("fills in the missing method used by the share-transfer hook", () => {
    withoutBigIntBufferWrites(() => {
      installBrowserBufferU64();
      const data = Buffer.alloc(16);
      expect(typeof data.writeBigUInt64LE).toBe("function");
      data.writeBigUInt64LE(BigInt("10000000"), 8);
      expect(readU64LE(data, 8)).toBe(BigInt("10000000"));
    });
  });

  it("writes the low and high 32 bits in little-endian order", () => {
    const data = new Uint8Array(8);
    writeU64LE(data, BigInt("0x0102030405060708"), 0);
    expect(Array.from(data)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
  });
});
