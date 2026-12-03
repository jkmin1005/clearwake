import type { Metadata } from "next";
import { Suspense } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PrivyProviders } from "@/components/privy-providers";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Clearwake — 해양 탈탄소 설비 리스 RWA",
    template: "%s — Clearwake",
  },
  description:
    "선박 탈탄소 설비(로터세일·윈드윙·부산항 육상전원)의 리스 수익과 4개 독립 공공 데이터 기반 탄소 감축 검증을 온체인으로 연결하는 해양 RWA 플랫폼.",
};

const themeScript = `try{if(localStorage.getItem("clearwake-theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* Full KR families + JetBrains Mono for institutional telemetry/financial metrics */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Noto+Serif+KR:wght@500;600&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground selection:bg-wake/20 selection:text-foreground">
        <PrivyProviders>
          <TooltipProvider>
            <Suspense fallback={<div className="h-16 border-b border-border" />}>
              <SiteHeader />
            </Suspense>
            <main className="flex-1">{children}</main>
            <SiteFooter />
          </TooltipProvider>
        </PrivyProviders>
      </body>
    </html>
  );
}
