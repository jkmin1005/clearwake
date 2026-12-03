import type { Metadata } from "next";
import { OracleBrowser } from "@/components/oracle-browser";

export const metadata: Metadata = { title: "감축 확인" };

export default function OraclePage() {
  return <OracleBrowser />;
}
