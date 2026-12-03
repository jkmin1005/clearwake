import { loadDerivedThetis } from "@/lib/market/thetis";

export async function GET() {
  return Response.json(loadDerivedThetis());
}
