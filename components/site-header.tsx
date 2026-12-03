"use client";

import { useEffect, useMemo, useState } from "react";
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
  { href: "/pools", label: "설비 풀" },
  { href: "/oracle", label: "MRV 오라클", badge: "LIVE" },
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const poolHits = pools.filter((pool) => {
      const hay = `${pool.name} ${pool.token} ${pool.equipmentLabel} ${pool.route} ${pool.imo ?? ""}`.toLowerCase();
      return needle.length === 0 || hay.includes(needle);
    });
    const reportHits = reports.filter((report) => {
      const pool = pools.find((item) => item.id === report.poolId);
      const hay = `${pool?.name ?? ""} ${report.periodLabel} ${report.id}`.toLowerCase();
      return needle.length === 0 || hay.includes(needle);
    });
    return { poolHits: poolHits.slice(0, 7), reportHits: reportHits.slice(0, 6) };
  }, [query]);

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-xl">
      <div className="shell grid h-16 grid-cols-[auto_1fr_auto] items-center gap-4">
        <Link href="/" className="flex items-center gap-2.5 group" aria-label="Clearwake 홈">
          <LogoMark className="size-8 transition-transform duration-300 group-hover:scale-105" />
          <div className="flex flex-col leading-none">
            <span className="text-[15px] font-semibold tracking-tight">Clearwake</span>
            <span className="mt-0.5 hidden text-[10px] font-mono tracking-wide text-muted-foreground sm:block">
              MARITIME RWA · MRV
            </span>
          </div>
        </Link>

        <nav className="hidden items-center justify-center gap-1 lg:flex" aria-label="주요">
          {links.map((link) => {
            const active = isActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[14px] font-medium transition-colors",
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {link.label}
                {link.badge ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-wake-soft px-1.5 py-0.5 text-[9.5px] font-mono font-semibold text-wake">
                    <span className="size-1.5 rounded-full bg-wake animate-pulse" />
                    {link.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
          <DropdownMenu>
            <DropdownMenuTrigger
              className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[14px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
            >
              가이드
              <ChevronDown className="size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
              <DropdownMenuItem render={<Link href="/investors" />}>투자자 구조 안내</DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/pools/busan-amp" />}>부산항 AMP (HMM NURI)</DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/pools/scrubber" />}>스크러버 비교 분석</DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/oracle/sc-2026" />}>
                온체인 이상값 검증 시연
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>

        <div className="flex items-center justify-end gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-mono text-muted-foreground xl:inline-flex">
            <span className="size-1.5 rounded-full bg-ok" />
            Devnet
          </span>
          <button
            type="button"
            aria-label="검색"
            onClick={() => setSearchOpen(true)}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-[13px] text-muted-foreground transition-colors hover:border-wake/40 hover:text-foreground"
          >
            <Search className="size-3.5" />
            <span className="hidden md:inline">검색</span>
            <kbd className="hidden rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline">
              ⌘K
            </kbd>
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="size-9 rounded-lg"
            aria-label={demo.theme === "dark" ? "라이트 모드" : "다크 모드"}
            onClick={demo.toggleTheme}
          >
            {demo.theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
          <Button
            className={cn(
              "hidden h-9 rounded-lg px-3.5 text-[13px] font-medium sm:inline-flex",
              demo.isRealWallet && "bg-wake text-white hover:bg-wake/90",
            )}
            onClick={() => (demo.connected ? demo.disconnect() : setWalletOpen(true))}
          >
            <Wallet className="size-3.5" />
            {demo.connected && demo.address ? (
              <span className="font-mono text-[12px]">
                {demo.walletKind === "phantom" ? "Phantom · " : demo.walletKind === "solflare" ? "Solflare · " : ""}
                {truncateAddress(demo.address)}
              </span>
            ) : (
              "지갑 연결"
            )}
          </Button>
          <Sheet>
            <SheetTrigger
              className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card hover:bg-muted lg:hidden"
              aria-label="메뉴"
            >
              <Menu className="size-4" />
            </SheetTrigger>
            <SheetContent side="right" className="w-[280px]">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <LogoMark className="size-7" />
                  Clearwake
                </SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col gap-1 px-4" aria-label="모바일">
                {links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(
                      "rounded-lg px-3 py-2 text-[15px] font-medium hover:bg-muted",
                      isActive(pathname, link.href) && "bg-muted text-foreground",
                    )}
                  >
                    {link.label}
                  </Link>
                ))}
                <Link href="/investors" className="rounded-lg px-3 py-2 text-[15px] hover:bg-muted">
                  투자자 구조 안내
                </Link>
                <Link href="/oracle/sc-2026" className="rounded-lg px-3 py-2 text-[15px] hover:bg-muted">
                  온체인 이상값 검증 시연
                </Link>
              </nav>
              <div className="mt-auto p-4">
                <Button
                  className="h-10 w-full rounded-lg"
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
            <DialogTitle>빠른 검색</DialogTitle>
            <DialogDescription>선박명, IMO 번호, 토큰 심볼, 설비, MRV 기간으로 이동합니다.</DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="예: HMM NURI, 부산, 로터세일, 9131993, 2026"
            className="h-10"
          />
          <div className="max-h-80 space-y-4 overflow-auto">
            <div>
              <p className="mb-1.5 text-[11px] font-mono uppercase tracking-wider text-muted-foreground">설비 풀</p>
              <ul className="space-y-0.5">
                {results.poolHits.map((pool) => (
                  <li key={pool.id}>
                    <Link
                      href={`/pools/${pool.id}`}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-baseline justify-between rounded-lg px-2.5 py-2 hover:bg-muted"
                    >
                      <span className="text-[14px] font-medium">
                        {pool.name}{" "}
                        <span className="font-mono text-[11px] text-muted-foreground">${pool.token}</span>
                      </span>
                      <span className="text-[12px] text-muted-foreground">{pool.equipmentLabel}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-mono uppercase tracking-wider text-muted-foreground">MRV 오라클 보고</p>
              <ul className="space-y-0.5">
                {results.reportHits.map((report) => {
                  const pool = pools.find((item) => item.id === report.poolId);
                  return (
                    <li key={report.id}>
                      <Link
                        href={`/oracle/${report.id}`}
                        onClick={() => setSearchOpen(false)}
                        className="flex items-baseline justify-between rounded-lg px-2.5 py-2 hover:bg-muted"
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
              팬텀 또는 솔플레어를 연결하면 풀 투자·Token-2022 전송·포트폴리오 잔액이 즉시 연동됩니다. 지갑 앱이 없으면 읽기 전용 체험 주소로 둘러볼 수 있습니다.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Button
              className="h-11 w-full rounded-lg bg-wake text-white hover:bg-wake/90"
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
              className="h-11 w-full rounded-lg"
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
              className="h-10 w-full rounded-lg text-muted-foreground"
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
