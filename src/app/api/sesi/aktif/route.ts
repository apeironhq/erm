import { bacaSesi, tandaiAktivitas } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export async function POST() {
  const s = await bacaSesi();
  if (s.status === "aktif") await tandaiAktivitas(s.id);
  return Response.json({ status: s.status }, { headers: { "cache-control": "no-store" } });
}
