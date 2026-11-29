import { tokenInternalSah } from "@/lib/internal-auth";
import { backupOtomatis } from "@/server/backup/service";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!tokenInternalSah(req.headers.get("x-bd-internal"))) return new Response(null, { status: 403 });
  const r = await backupOtomatis();
  return Response.json({ ok: true, dijalankan: r.dijalankan });
}
