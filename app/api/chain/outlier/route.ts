import { checkRateLimit } from "@/lib/chain/rate-limit";
import { PublicKey } from "@solana/web3.js";
import { chainPool, readChain } from "@/lib/chain/file";
import { decodeReport, explorerTx, valueIx } from "@/lib/chain/program";
import { connection, loadKey, send } from "@/lib/chain/send";
import { median } from "@/lib/oracle";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "outlier", 12);
  if (limited) return limited;
  const body = await request.json() as { poolId?: string; period?: number };
  if (!body.poolId) return Response.json({ error: "대상 선박 풀을 지정해 주세요." }, { status: 400 });
  const file = readChain();
  const pool = chainPool(file, body.poolId);
  const period = body.period ?? pool.payoutPeriod;
  const meta = pool.reports[String(period)];
  if (!meta) return Response.json({ error: "이 기간의 보고를 찾지 못했습니다." }, { status: 404 });
  const report = new PublicKey(meta.address);
  const state = new PublicKey(pool.state);
  const info = await connection().getAccountInfo(report);
  if (!info) return Response.json({ error: "온체인에서 해당 검증 보고를 찾을 수 없습니다." }, { status: 404 });
  const decoded = decodeReport(info.data);
  const rest = decoded.baseline.slice(1).filter((value) => value > 0);
  const center = median(rest.length > 0 ? rest : decoded.baseline);
  const jump = Math.max(Math.abs(center) * 0.45, 40);
  const spiked = center + jump;
  const publisher = loadKey("publisher-0.json");
  try {
    const signature = await send([
      valueIx("revise", publisher.publicKey, state, report, pool.id, 0, spiked),
    ], [publisher]);
    const next = await connection().getAccountInfo(report);
    return Response.json({
      signature,
      explorer: explorerTx(signature),
      spiked,
      report: next ? decodeReport(next.data) : null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "이상값 시뮬레이션 요청을 처리하지 못했습니다.";
    return Response.json({ error: message.slice(0, 400) }, { status: 500 });
  }
}
