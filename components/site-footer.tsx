"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { LogoMark } from "@/components/marks";
import { useChain } from "@/components/use-chain";

const columns = [
  {
    title: "프로토콜",
    links: [
      { href: "/pools", label: "설비 풀 전체" },
      { href: "/pools/busan-amp", label: "부산항 AMP (HMM NURI)" },
      { href: "/oracle", label: "MRV 오라클" },
      { href: "/portfolio", label: "포트폴리오 · Devnet" },
    ],
  },
  {
    title: "검증 · API",
    links: [
      { href: "/oracle/sc-2026", label: "온체인 오라클 시연" },
      { href: "/api/mrv", label: "MRV 역산 JSON API", external: true },
      { href: "/api/market", label: "실시간 시세·AIS API", external: true },
      { href: "/pools/sc-connector?tab=basis", label: "금리·설치비 산출 근거" },
    ],
  },
  {
    title: "구조 안내",
    links: [
      { href: "/owners", label: "선사 안내" },
      { href: "/investors", label: "투자자·보유물 라벨" },
      { href: "/pools/scrubber", label: "스크러버 비교 풀" },
    ],
  },
];

export function SiteFooter() {
  const chain = useChain("sc-connector");

  return (
    <footer className="mt-16 border-t border-border bg-card/60">
      <div className="shell grid gap-10 py-12 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <LogoMark className="size-7" />
            <span className="text-[15px] font-semibold tracking-tight">Clearwake</span>
          </div>
          <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
            선박 탈탄소 설비 리스 현금흐름과 4-출처 공개 데이터(EMSA THETIS · GFW AIS · Open-Meteo ERA5 · GIR) 기반 MRV 오라클을 Solana Token-2022로 연결합니다.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-mono text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1">
              <span className="size-1.5 rounded-full bg-ok" />
              Solana Devnet · Token-2022 KYC
            </span>
            {chain.data ? (
              <a
                href={chain.data.explorer.program}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 hover:border-wake/40 hover:text-foreground"
              >
                {chain.data.programId.slice(0, 6)}…{chain.data.programId.slice(-4)}
                <ArrowUpRight className="size-3" />
              </a>
            ) : null}
          </div>
        </div>
        {columns.map((column) => (
          <div key={column.title}>
            <h2 className="text-[12px] font-mono font-semibold uppercase tracking-wider text-muted-foreground">
              {column.title}
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              {column.links.map((link) => (
                <li key={link.href + link.label}>
                  {"external" in link && link.external ? (
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[13.5px] text-foreground/80 transition-colors hover:text-wake"
                    >
                      {link.label}
                      <ArrowUpRight className="size-3 text-muted-foreground" />
                    </a>
                  ) : (
                    <Link
                      href={link.href}
                      className="text-[13.5px] text-foreground/80 transition-colors hover:text-wake"
                    >
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="shell flex flex-wrap items-center justify-between gap-2 py-4 text-[12px] text-muted-foreground">
          <span>© 2026 Clearwake · Busan Blockchain Hackathon 2026 (Busan RWA)</span>
          <span>리스 계약 조건은 공개 시장금리 기반 시뮬레이션이며 투자 권유가 아닙니다.</span>
        </div>
      </div>
    </footer>
  );
}
