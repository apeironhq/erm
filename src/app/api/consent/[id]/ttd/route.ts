import { bacaSesi } from "@/server/auth/session";
import { tandaTanganConsent } from "@/server/consent/service";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await bacaSesi();
  if (s.status !== "aktif" || s.modePasien) return new Response(null, { status: 403 });
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const png = await tandaTanganConsent(id);
  if (!png) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png", "cache-control": "private, no-store" },
  });
}
