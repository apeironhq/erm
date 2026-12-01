import { tokenInternalSah } from "@/lib/internal-auth";
import { prosesOutbox } from "@/server/satusehat/service";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!tokenInternalSah(req.headers.get("x-bd-internal"))) return new Response(null, { status: 403 });
  const r = await prosesOutbox();
  return Response.json({ ok: true, diproses: r.diproses });
}
