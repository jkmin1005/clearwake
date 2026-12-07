import { checkRateLimit } from "@/lib/chain/rate-limit";
import { prepareBorrowTx } from "@/lib/carbon/tx";
import type { CarbonAsset, LoanDirection, SharePoolId } from "@/lib/carbon/types";

const VALID_DIRECTIONS = new Set<LoanDirection>([
  "borrow-credit",
  "borrow-usdc",
  "share-to-credit",
  "share-to-usdc",
]);
const VALID_SHARES = new Set<SharePoolId>(["sc-connector", "estraden", "pyxis-ocean", "busan-amp"]);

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
      sharePoolId?: SharePoolId;
    };
    if (!body.wallet) return Response.json({ error: "지갑을 먼저 연결해 주세요." }, { status: 400 });
    const asset: CarbonAsset = body.asset === "KAU" ? "KAU" : "EUA";
    const direction: LoanDirection =
      body.direction && VALID_DIRECTIONS.has(body.direction) ? body.direction : "borrow-credit";
    const sharePoolId: SharePoolId =
      body.sharePoolId && VALID_SHARES.has(body.sharePoolId) ? body.sharePoolId : "sc-connector";

    const result = await prepareBorrowTx({
      wallet: body.wallet,
      direction,
      asset,
      borrowAmount: Number(body.borrowAmount),
      collateralAmount: Number(body.collateralAmount),
      sharePoolId,
    });
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "차입 트랜잭션 생성에 실패했습니다.";
    return Response.json({ error: message }, { status: 400 });
  }
}
