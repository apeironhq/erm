import { timingSafeEqual } from "node:crypto";
import { kunciSemuaSesi } from "@/server/auth/service";

export const dynamic = "force-dynamic";

function sah(header: string | null) {
  const token = process.env.BD_INTERNAL_TOKEN;
  if (!token || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!sah(req.headers.get("x-bd-internal"))) return new Response(null, { status: 403 });
  await kunciSemuaSesi("windows");
  return Response.json({ ok: true });
}
