import { loadCarbonOverview } from "@/lib/carbon/store";

export async function GET() {
  try {
    const overview = await loadCarbonOverview();
    return Response.json(overview, {
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "배출권 시장 데이터를 불러오지 못했습니다.";
    return Response.json({ error: message }, { status: 500 });
  }
}
