import { checkRateLimit } from "@/lib/chain/rate-limit";
import { prepareRetireCarbonTx } from "@/lib/carbon/tx";
import type { CarbonAsset } from "@/lib/carbon/types";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "carbon-retire", 15);
  if (limited) return limited;
  try {
    const body = (await request.json()) as {
      wallet?: string;
      asset?: CarbonAsset;
      tonnes?: number;
      beneficiary?: string;
      purpose?: string;
    };
    if (!body.wallet) return Response.json({ error: "지갑을 먼저 연결해 주세요." }, { status: 400 });
    const asset: CarbonAsset = body.asset === "KAU" ? "KAU" : "EUA";
    const result = await prepareRetireCarbonTx({
      wallet: body.wallet,
      asset,
      tonnes: Number(body.tonnes),
      beneficiary: body.beneficiary ?? "",
      purpose: body.purpose ?? "",
    });
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "배출권 소각 트랜잭션 생성에 실패했습니다.";
    return Response.json({ error: message }, { status: 400 });
  }
}
