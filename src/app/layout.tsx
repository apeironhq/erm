import type { Metadata } from "next";
import { connection } from "next/server";
import { GulirSementara } from "@/components/shell/gulir-sementara";
import { PenandaTerhidrasi } from "@/components/shell/penanda-terhidrasi";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = { title: "BrinaDental ERM" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Semua halaman dirender per permintaan agar nonce CSP dari proxy terpasang pada skrip Next.js.
  await connection();
  return (
    <html lang="id">
      <head>
        <link
          rel="preload"
          href="/fonts/plus-jakarta-sans-latin-wght-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin=""
        />
      </head>
      <body>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster />
        <GulirSementara />
        <PenandaTerhidrasi />
      </body>
    </html>
  );
}
