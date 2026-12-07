import { checkRateLimit } from "@/lib/chain/rate-limit";
import { prepareBorrowTx } from "@/lib/carbon/tx";
import type { CarbonAsset, LoanDirection } from "@/lib/carbon/types";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "carbon-borrow", 15);
  if (limited) return limited;
  try {
    const body = (await request.json()) as {
      wallet?: string;
      direction?: LoanDirection;
      asset?: CarbonAsset;
      borrowAmount?: number;
      collateralAmount?: number;
    };
    if (!body.wallet) return Response.json({ error: "지갑을 먼저 연결해 주세요." }, { status: 400 });
    const asset: CarbonAsset = body.asset === "KAU" ? "KAU" : "EUA";
    const direction: LoanDirection = body.direction === "borrow-usdc" ? "borrow-usdc" : "borrow-credit";
    const result = await prepareBorrowTx({
      wallet: body.wallet,
      direction,
      asset,
      borrowAmount: Number(body.borrowAmount),
      collateralAmount: Number(body.collateralAmount),
    });
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "차입 트랜잭션 생성에 실패했습니다.";
    return Response.json({ error: message }, { status: 400 });
  }
}
