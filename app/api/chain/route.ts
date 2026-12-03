import { connection as nextConnection } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { chainPool, readChain } from "@/lib/chain/file";
import { decodeMonth, decodeReport, decodeState, explorerAddress, explorerTx, monthPda } from "@/lib/chain/program";
import { connection } from "@/lib/chain/send";

export async function GET(request: Request) {
  await nextConnection();
  const url = new URL(request.url);
  const poolId = url.searchParams.get("pool") ?? "sc-connector";
  const file = readChain();
  let pool;
  try {
    pool = chainPool(file, poolId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "요청한 선박 풀을 찾을 수 없습니다.";
    return Response.json({ ready: false, error: message }, { status: 404 });
  }
  const period = Number(url.searchParams.get("period") ?? pool.payoutPeriod);
  const reportMeta = pool.reports[String(period)];
  if (!reportMeta) {
    return Response.json({ ready: false, error: "이 기간의 보고가 없습니다." }, { status: 404 });
  }
  const rpc = connection();
  const [stateInfo, reportInfo, monthInfo, signatures] = await Promise.all([
    rpc.getAccountInfo(new PublicKey(pool.state)),
    rpc.getAccountInfo(new PublicKey(reportMeta.address)),
    rpc.getAccountInfo(monthPda(pool.id, period)[0]),
    rpc.getSignaturesForAddress(new PublicKey(reportMeta.address), { limit: 5 }),
  ]);
  if (!stateInfo || !reportInfo) {
    return Response.json({ ready: false }, { status: 503 });
  }
  return Response.json({
    ready: true,
    cluster: "devnet",
    programId: file.programId,
    poolId,
    stateAddress: pool.state,
    reportAddress: reportMeta.address,
    usdcMint: file.usdcMint,
    shareMint: pool.shareMint,
    vault: pool.vault,
    distVault: pool.distVault,
    payoutPeriod: pool.payoutPeriod,
    publishers: file.publishers,
    baseline: reportMeta.baseline,
    state: decodeState(stateInfo.data),
    report: decodeReport(reportInfo.data),
    month: monthInfo ? decodeMonth(monthInfo.data) : null,
    signatures: signatures.map((row) => ({
      signature: row.signature,
      err: row.err,
      explorer: explorerTx(row.signature),
    })),
    explorer: {
      program: explorerAddress(file.programId),
      state: explorerAddress(pool.state),
      report: explorerAddress(reportMeta.address),
      usdcMint: explorerAddress(file.usdcMint),
      shareMint: explorerAddress(pool.shareMint),
    },
  });
}
