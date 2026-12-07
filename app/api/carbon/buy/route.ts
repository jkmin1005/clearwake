import { checkRateLimit } from "@/lib/chain/rate-limit";
import { prepareBuyCarbonTx } from "@/lib/carbon/tx";
import type { CarbonAsset } from "@/lib/carbon/types";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "carbon-buy", 15);
  if (limited) return limited;
  try {
    const body = (await request.json()) as {
      wallet?: string;
      asset?: CarbonAsset;
      tonnes?: number;
    };
    if (!body.wallet) return Response.json({ error: "지갑을 먼저 연결해 주세요." }, { status: 400 });
    const asset: CarbonAsset = body.asset === "KAU" ? "KAU" : "EUA";
    const result = await prepareBuyCarbonTx({
      wallet: body.wallet,
      asset,
      tonnes: Number(body.tonnes),
    });
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "배출권 매입 트랜잭션 생성에 실패했습니다.";
    return Response.json({ error: message }, { status: 400 });
  }
}
