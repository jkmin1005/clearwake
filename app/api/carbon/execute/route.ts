import { checkRateLimit } from "@/lib/chain/rate-limit";
import { executeCarbonIntent } from "@/lib/carbon/tx";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "carbon-execute", 20);
  if (limited) return limited;
  try {
    const body = (await request.json()) as {
      signedTxBase64?: string;
      intentToken?: string;
    };
    if (!body.signedTxBase64 || !body.intentToken) {
      return Response.json({ error: "서명된 트랜잭션과 승인 토큰이 필요합니다." }, { status: 400 });
    }
    const result = await executeCarbonIntent({
      signedTxBase64: body.signedTxBase64,
      intentToken: body.intentToken,
    });
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "온체인 실행에 실패했습니다.";
    return Response.json({ error: message }, { status: 400 });
  }
}
