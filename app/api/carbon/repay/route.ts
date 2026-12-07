import { checkRateLimit } from "@/lib/chain/rate-limit";
import { prepareRepayTx } from "@/lib/carbon/tx";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "carbon-repay", 15);
  if (limited) return limited;
  try {
    const body = (await request.json()) as {
      wallet?: string;
      loanId?: string;
    };
    if (!body.wallet || !body.loanId) {
      return Response.json({ error: "지갑 주소와 차입 번호가 필요합니다." }, { status: 400 });
    }
    const result = await prepareRepayTx({
      wallet: body.wallet,
      loanId: body.loanId,
    });
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "상환 트랜잭션 생성에 실패했습니다.";
    return Response.json({ error: message }, { status: 400 });
  }
}
