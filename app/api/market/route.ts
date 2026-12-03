import { loadMarket } from "@/lib/market/load";

export async function GET() {
  const snapshot = await loadMarket();
  return Response.json(snapshot, {
    headers: { "cache-control": "public, max-age=60, stale-while-revalidate=300" },
  });
}
