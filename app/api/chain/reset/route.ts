import { checkRateLimit } from "@/lib/chain/rate-limit";
import { PublicKey } from "@solana/web3.js";
import { chainPool, readChain } from "@/lib/chain/file";
import { decodeReport, explorerTx, resetIx } from "@/lib/chain/program";
import { connection, loadKey, send } from "@/lib/chain/send";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "reset", 12);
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
  const publisher = loadKey("publisher-0.json");
  try {
    const signature = await send([
      resetIx(publisher.publicKey, state, report, pool.id),
    ], [publisher]);
    const next = await connection().getAccountInfo(report);
    return Response.json({
      signature,
      explorer: explorerTx(signature),
      report: next ? decodeReport(next.data) : null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "정상값 복원에 실패했습니다.";
    return Response.json({ error: message.slice(0, 400) }, { status: 500 });
  }
}
