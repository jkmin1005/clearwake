import { checkRateLimit } from "@/lib/chain/rate-limit";
import { issueCarbonCredits } from "@/lib/carbon/tx";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "carbon-issue", 10);
  if (limited) return limited;
  try {
    const body = (await request.json()) as {
      reportId?: string;
      tonnes?: number;
      destination?: "treasury" | "wallet";
      wallet?: string;
    };
    if (!body.reportId) {
      return Response.json({ error: "발행 대상 검증 보고서를 선택해 주세요." }, { status: 400 });
    }
    const result = await issueCarbonCredits({
      reportId: body.reportId,
      tonnes: Number(body.tonnes),
      destination: body.destination === "wallet" ? "wallet" : "treasury",
      wallet: body.wallet,
    });
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "배출권 발행에 실패했습니다.";
    return Response.json({ error: message }, { status: 400 });
  }
}
