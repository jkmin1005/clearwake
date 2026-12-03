import type { Metadata } from "next";
import { PoolsBrowser } from "@/components/pools-browser";

export const metadata: Metadata = { title: "풀" };

export default function PoolsPage() {
  return <PoolsBrowser />;
}
