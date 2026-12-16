import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import Image from "next/image";
import "./globals.css";

export const metadata: Metadata = {
  title: "CodePack",
  icons: { icon: "/codepack-icon.png" },
  description:
    "Turn projects and lecture PDFs into structured text on your device.",
};

export const viewport: Viewport = { themeColor: "#0a0b0d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh font-sans">
        <header className="sticky top-0 z-40 border-b border-line bg-canvas/80 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
            <Link href="/" aria-label="CodePack home" className="inline-flex items-center">
              <Image src="/codepack-icon.png" width={32} height={32} alt="" unoptimized />
            </Link>
            <nav className="flex items-center gap-5 text-[13px]">
              <Link href="/lecture-pdfs" className="text-ink-dim transition-colors hover:text-ink">
                Lecture PDFs
              </Link>
              <Link href="/settings" className="text-ink-dim transition-colors hover:text-ink">
                Settings
              </Link>
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
