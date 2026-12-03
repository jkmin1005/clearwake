import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PoolDetail } from "@/components/pool-detail";
import { getPool, pools } from "@/lib/data";

export function generateStaticParams() {
  return pools.map((pool) => ({ id: pool.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const pool = getPool(id);
  return { title: pool?.name ?? "풀" };
}

export default function PoolPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="shell py-20 text-sm text-muted-foreground">풀을 불러오는 중</p>}>
      <PoolBody params={params} />
    </Suspense>
  );
}

async function PoolBody({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!getPool(id)) notFound();
  return <PoolDetail poolId={id} />;
}
