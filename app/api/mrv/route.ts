import { getMrvDataset, getMrvForPool, getMrvSynthesis } from "@/lib/mrv/load";
import { aggregate } from "@/lib/oracle";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const reportId = url.searchParams.get("report");
  const poolId = url.searchParams.get("pool");
  const dataset = getMrvDataset();

  const enrich = (item: (typeof dataset.reports)[number]) => ({
    ...item,
    aggregate: aggregate(item.publishers.map((p) => ({ publisher: p.publisher, value: p.value }))),
  });

  if (reportId) {
    const hit = getMrvSynthesis(reportId);
    if (!hit) return Response.json({ error: "해당 감축 검증 보고를 찾을 수 없습니다." }, { status: 404 });
    return Response.json({
      version: dataset.version,
      generatedAt: dataset.generatedAt,
      sources: dataset.sources,
      report: enrich(hit),
    });
  }

  const list = poolId ? getMrvForPool(poolId) : dataset.reports;
  return Response.json({
    version: dataset.version,
    generatedAt: dataset.generatedAt,
    sources: dataset.sources,
    reports: list.map(enrich),
  });
}
