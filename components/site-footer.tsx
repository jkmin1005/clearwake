"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LogoMark } from "@/components/marks";
import { useChain } from "@/components/use-chain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const columns = [
  {
    title: "상품",
    links: [
      { href: "/pools", label: "풀" },
      { href: "/oracle", label: "감축 확인" },
      { href: "/portfolio", label: "포트폴리오" },
    ],
  },
  {
    title: "자료",
    links: [
      { href: "/pools/sc-connector?tab=label", label: "보유물 라벨" },
      { href: "/oracle/sc-2025", label: "확인 규칙" },
      { href: "/investors", label: "가격 노출" },
    ],
  },
  {
    title: "안내",
    links: [
      { href: "/owners", label: "선사" },
      { href: "/investors", label: "투자자" },
      { href: "/pools/scrubber", label: "스크러버 비교" },
    ],
  },
];

export function SiteFooter() {
  const [note, setNote] = useState("");
  const chain = useChain("sc-connector");

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNote("주소는 저장하지 않습니다. 메일도 보내지 않습니다.");
  }

  return (
    <footer className="mt-8 border-t border-border">
      <div className="shell grid gap-10 py-12 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <LogoMark />
          <form onSubmit={onSubmit} className="mt-5 flex max-w-xs gap-2">
            <Input type="email" required placeholder="Email Address" aria-label="이메일" className="h-10" />
            <Button type="submit" size="icon" className="size-10" aria-label="주소만 확인">
              <ArrowRight />
            </Button>
          </form>
          <p className="mt-2 max-w-xs text-[13px] text-muted-foreground">
            풀과 감축 소식을 받는 칸입니다. 메일은 보내지 않습니다.
          </p>
          {note ? <p className="mt-2 max-w-xs text-[13px] text-wake">{note}</p> : null}
        </div>
        {columns.map((column) => (
          <div key={column.title}>
            <h2 className="text-[13px] font-medium">{column.title}</h2>
            <ul className="mt-3 space-y-2">
              {column.links.map((link) => (
                <li key={link.href + link.label}>
                  <Link href={link.href} className="text-[14px] text-muted-foreground hover:text-foreground">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="shell border-t border-border py-4 text-[12px] text-muted-foreground">
        {chain.data ? (
          <p className="mb-2">
            <a className="underline underline-offset-2" href={chain.data.explorer.program}>테스트용 네트워크에서 기록 보기</a>
          </p>
        ) : null}
        © 2026 Clearwake. 부산 블록체인 해커톤 2026 · Busan RWA. 리스 조건은 가정이며 투자 권유가 아닙니다.
      </div>
    </footer>
  );
}
