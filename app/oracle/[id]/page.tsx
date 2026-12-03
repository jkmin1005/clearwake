import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { OracleDetail } from "@/components/oracle-detail";
import { getPool, getReport, reports } from "@/lib/data";

export function generateStaticParams() {
  return reports.map((report) => ({ id: report.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const report = getReport(id);
  const pool = report ? getPool(report.poolId) : undefined;
  return { title: report && pool ? `${pool.name} ${report.periodLabel}` : "감축 확인" };
}

export default function OracleReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="shell py-20 text-sm text-muted-foreground">보고를 불러오는 중</p>}>
      <ReportBody params={params} />
    </Suspense>
  );
}

async function ReportBody({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!getReport(id)) notFound();
  return <OracleDetail reportId={id} />;
}
