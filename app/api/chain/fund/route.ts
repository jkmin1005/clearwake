import { checkRateLimit } from "@/lib/chain/rate-limit";
import { PublicKey } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { carbonMonthBase } from "@/lib/basis";
import { chainPool, readChain } from "@/lib/chain/file";
import { decodeReport, decodeState, explorerTx, fundIx, monthPda } from "@/lib/chain/program";
import { connection, loadKey, send } from "@/lib/chain/send";
import { getPool } from "@/lib/data";
import { loadMarket } from "@/lib/market/load";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "fund", 6);
  if (limited) return limited;
  const body = await request.json() as { poolId?: string };
  if (!body.poolId) return Response.json({ error: "어느 배인지 없습니다." }, { status: 400 });
  const file = readChain();
  const pool = chainPool(file, body.poolId);
  const ship = getPool(body.poolId);
  const meta = pool.reports[String(pool.payoutPeriod)];
  if (!meta || !ship) return Response.json({ error: "나눔에 쓸 보고가 없습니다." }, { status: 404 });
  const report = new PublicKey(meta.address);
  const info = await connection().getAccountInfo(report);
  if (!info) return Response.json({ error: "보고를 찾지 못했습니다." }, { status: 404 });
  const decoded = decodeReport(info.data);
  if (decoded.status !== 1 || decoded.paused) {
    return Response.json({
      error: "감축 확인이 보류이거나 아직 모이는 중이라 이번 달 나눔을 열 수 없습니다. 계산이 서로 너무 멀면 나눔은 멈춥니다.",
    }, { status: 409 });
  }
  const [month] = monthPda(pool.id, pool.payoutPeriod);
  const existing = await connection().getAccountInfo(month);
  if (existing) return Response.json({ error: "이번 달 나눔은 이미 넣어 두었습니다." }, { status: 409 });

  const market = await loadMarket();
  const eua = market.eu.eurPerTonne;
  if (eua === null) return Response.json({ error: "배출권 경매가를 아직 받지 못했습니다." }, { status: 503 });
  const carbon = carbonMonthBase(ship.allowanceSavingsT, eua, market.fx.eurUsd);
  const deployer = loadKey("clearwake-deployer.json");
  const usdcMint = new PublicKey(file.usdcMint);
  const payerUsdc = getAssociatedTokenAddressSync(usdcMint, deployer.publicKey, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const state = new PublicKey(pool.state);
  const stateInfo = await connection().getAccountInfo(state);
  if (!stateInfo) return Response.json({ error: "풀 기록을 찾지 못했습니다." }, { status: 404 });
  const lease = BigInt(decodeState(stateInfo.data).monthlyLease);
  const need = lease + carbon;
  try {
    const signature = await send([
      createAssociatedTokenAccountIdempotentInstruction(deployer.publicKey, payerUsdc, deployer.publicKey, usdcMint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID),
      createMintToInstruction(usdcMint, payerUsdc, deployer.publicKey, need, [], TOKEN_PROGRAM_ID),
      fundIx({
        authority: deployer.publicKey,
        state,
        report,
        month,
        payerUsdc,
        distVault: new PublicKey(pool.distVault),
        tokenProgram: TOKEN_PROGRAM_ID,
        id: pool.id,
        period: pool.payoutPeriod,
        carbon,
      }),
    ]);
    return Response.json({
      signature,
      explorer: explorerTx(signature),
      lease: lease.toString(),
      carbon: carbon.toString(),
      eua,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "가정한 리스료를 넣지 못했습니다.";
    const plain = message.includes("Paused")
      ? "감축 확인이 보류라 이번 달 나눔을 열 수 없습니다."
      : message.slice(0, 400);
    return Response.json({ error: plain }, { status: 500 });
  }
}
