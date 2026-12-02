import { NextResponse, type NextRequest } from "next/server";

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Content-Security-Policy per permintaan. Skrip hanya boleh dari bundel aplikasi yang membawa
 * nonce (Next.js memasangnya otomatis pada halaman dinamis); tidak ada sumber di luar 127.0.0.1.
 * - wasm-unsafe-eval: decoder meshopt model gigi 3D memakai WebAssembly.
 * - style 'unsafe-inline': dokumen cetak dan beberapa komponen menyisipkan <style>/atribut style.
 */
export function kebijakanKonten(nonce: string, dev = process.env.NODE_ENV === "development") {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws://127.0.0.1:*" : ""}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function proxy(req: NextRequest) {
  const token = process.env.BD_LAUNCH_TOKEN;
  const port = process.env.PORT;
  if (!token || !port) return new NextResponse(null, { status: 503 });
  if (req.headers.get("host") !== `127.0.0.1:${port}`) return new NextResponse(null, { status: 403 });
  const provided = req.cookies.get("bd_launch")?.value ?? req.headers.get("x-bd-launch");
  if (!provided || !safeEqual(provided, token)) return new NextResponse(null, { status: 403 });

  const nonce = btoa(crypto.randomUUID());
  const csp = kebijakanKonten(nonce);
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = { matcher: "/:path*" };
