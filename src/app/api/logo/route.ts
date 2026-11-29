import { bacaSesi } from "@/server/auth/session";
import { logoPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await bacaSesi();
  if (s.status !== "aktif") return new Response(null, { status: 403 });
  const p = await logoPraktik();
  if (!p?.logo || !p.logoMime) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(p.logo), {
    headers: { "content-type": p.logoMime, "cache-control": "private, no-store", "x-content-type-options": "nosniff" },
  });
}
