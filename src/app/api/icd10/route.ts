import { bacaSesi } from "@/server/auth/session";
import { cariIcd10, sumberIcdAktif } from "@/server/pemeriksaan/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const s = await bacaSesi();
  if (s.status !== "aktif" || s.modePasien) return new Response(null, { status: 403 });
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const [data, sumber] = await Promise.all([cariIcd10(q), sumberIcdAktif()]);
  return Response.json({ data, sumber }, { headers: { "cache-control": "no-store" } });
}
