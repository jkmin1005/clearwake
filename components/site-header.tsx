"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, Moon, Search, Sun, Wallet } from "lucide-react";
import { cn } from "cn";
import { pools, reports } from "@/lib/data";
import { useDemo } from "@/lib/demo-state";
import { truncateAddress } from "@/lib/format";
import { LogoMark } from "@/components/marks";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";

const links = [
  { href: "/pools", label: "풀" },
  { href: "/oracle", label: "감축 확인", badge: "핵심" },
  { href: "/portfolio", label: "포트폴리오" },
  { href: "/owners", label: "선사" },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const demo = useDemo();
  const [searchOpen, setSearchOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletError, setWalletError] = useState("");
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const poolHits = pools.filter((pool) => {
      const hay = `${pool.name} ${pool.token} ${pool.equipmentLabel} ${pool.route}`.toLowerCase();
      return needle.length === 0 || hay.includes(needle);
    });
    const reportHits = reports.filter((report) => {
      const pool = pools.find((item) => item.id === report.poolId);
      const hay = `${pool?.name ?? ""} ${report.periodLabel}`.toLowerCase();
      return needle.length === 0 || hay.includes(needle);
    });
    return { poolHits: poolHits.slice(0, 6), reportHits: reportHits.slice(0, 4) };
  }, [query]);

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div className="shell grid h-16 grid-cols-[auto_1fr_auto] items-center gap-3">
        <Link href="/" className="flex items-center gap-2" aria-label="Clearwake 홈">
          <LogoMark />
        </Link>

        <nav className="hidden items-center justify-center gap-6 lg:flex" aria-label="주요">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "inline-flex items-center gap-1.5 text-[14px] text-foreground/80 hover:text-foreground",
                isActive(pathname, link.href) && "text-foreground underline decoration-2 underline-offset-[6px]",
              )}
            >
              {link.label}
              {link.badge ? (
                <span className="rounded-md bg-wake-soft px-1 py-px text-[10px] font-medium text-wake">
                  {link.badge}
                </span>
              ) : null}
            </Link>
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger
              className="inline-flex items-center gap-1 text-[14px] text-foreground/80 hover:text-foreground"
            >
              더 보기
              <ChevronDown className="size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-44">
              <DropdownMenuItem render={<Link href="/investors" />}>투자자 안내</DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/pools/scrubber" />}>스크러버 비교</DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/oracle/sc-2025" />}>
                틀린 값 넣어 보기
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>

        <div className="flex items-center justify-end gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label="검색"
            onClick={() => setSearchOpen(true)}
          >
            <Search />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={demo.theme === "dark" ? "라이트 모드" : "다크 모드"}
            onClick={demo.toggleTheme}
          >
            {demo.theme === "dark" ? <Sun /> : <Moon />}
          </Button>
          <Button
            className="hidden h-9 rounded-md px-3.5 sm:inline-flex"
            onClick={() => (demo.connected ? demo.disconnect() : setWalletOpen(true))}
          >
            <Wallet className="size-3.5" />
            {demo.connected && demo.address ? truncateAddress(demo.address) : "지갑 연결"}
          </Button>
          <Sheet>
            <SheetTrigger
              className="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted lg:hidden"
              aria-label="메뉴"
            >
              <Menu className="size-4" />
            </SheetTrigger>
            <SheetContent side="right" className="w-[280px]">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <LogoMark />
                  Clearwake
                </SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col gap-1 px-4" aria-label="모바일">
                {links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="rounded-md px-2 py-2 text-[15px] hover:bg-muted"
                  >
                    {link.label}
                  </Link>
                ))}
                <Link href="/investors" className="rounded-md px-2 py-2 text-[15px] hover:bg-muted">
                  투자자 안내
                </Link>
                <Link href="/oracle/sc-2025" className="rounded-md px-2 py-2 text-[15px] hover:bg-muted">
                  틀린 값 넣어 보기
                </Link>
              </nav>
              <div className="mt-auto p-4">
                <Button
                  className="h-10 w-full rounded-md"
                  onClick={() => (demo.connected ? demo.disconnect() : setWalletOpen(true))}
                >
                  {demo.connected && demo.address ? truncateAddress(demo.address) : "지갑 연결"}
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="sm:max-w-lg" showCloseButton>
          <DialogHeader>
            <DialogTitle>검색</DialogTitle>
            <DialogDescription>풀 이름, 토큰, 설비, 월간 보고.</DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="예: 로터세일, ZHOU, 11월"
            className="h-10"
          />
          <div className="max-h-80 space-y-4 overflow-auto">
            <div>
              <p className="mb-1 text-[12px] text-muted-foreground">풀</p>
              <ul>
                {results.poolHits.map((pool) => (
                  <li key={pool.id}>
                    <Link
                      href={`/pools/${pool.id}`}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-baseline justify-between rounded-md px-2 py-2 hover:bg-muted"
                    >
                      <span className="text-[14px] font-medium">{pool.name}</span>
                      <span className="text-[12px] text-muted-foreground">{pool.equipmentLabel}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-[12px] text-muted-foreground">감축 확인</p>
              <ul>
                {results.reportHits.map((report) => {
                  const pool = pools.find((item) => item.id === report.poolId);
                  return (
                    <li key={report.id}>
                      <Link
                        href={`/oracle/${report.id}`}
                        onClick={() => setSearchOpen(false)}
                        className="flex items-baseline justify-between rounded-md px-2 py-2 hover:bg-muted"
                      >
                        <span className="text-[14px]">{pool?.name}</span>
                        <span className="text-[12px] text-muted-foreground">{report.periodLabel}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={walletOpen} onOpenChange={(open) => { setWalletOpen(open); if (!open) setWalletError(""); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>지갑 연결 (Solana Devnet)</DialogTitle>
            <DialogDescription>
              팬텀 또는 솔플레어를 연결하면 풀 투자·전송·포트폴리오 조회까지 한 번에 연동됩니다. 지갑 앱이 없으면 읽기 전용 체험 주소로 둘러볼 수 있습니다.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Button
              className="h-11 w-full rounded-md"
              onClick={async () => {
                setWalletError("");
                try {
                  await demo.connectWallet("phantom");
                  setWalletOpen(false);
                } catch (err) {
                  setWalletError(err instanceof Error ? err.message : "팬텀 연결에 실패했습니다.");
                }
              }}
            >
              팬텀(Phantom) 연결
            </Button>
            <Button
              variant="outline"
              className="h-11 w-full rounded-md"
              onClick={async () => {
                setWalletError("");
                try {
                  await demo.connectWallet("solflare");
                  setWalletOpen(false);
                } catch (err) {
                  setWalletError(err instanceof Error ? err.message : "솔플레어 연결에 실패했습니다.");
                }
              }}
            >
              솔플레어(Solflare) 연결
            </Button>
            <Button
              variant="ghost"
              className="h-10 w-full rounded-md text-muted-foreground"
              onClick={() => {
                demo.connect();
                setWalletOpen(false);
              }}
            >
              지갑 없이 읽기 전용 체험 주소로 둘러보기
            </Button>
          </div>
          {walletError ? <p className="text-center text-[12px] text-hold">{walletError}</p> : null}
        </DialogContent>
      </Dialog>
    </header>
  );
}
