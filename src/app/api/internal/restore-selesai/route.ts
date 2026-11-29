import { z } from "zod";
import { tokenInternalSah } from "@/lib/internal-auth";
import { catatRestoreSelesai } from "@/server/backup/service";

export const dynamic = "force-dynamic";

const hasil = z.object({
  lokasi: z.string(),
  ukuran: z.number(),
  checksum: z.string(),
  schemaVersion: z.string(),
  dimulaiAt: z.string(),
});

const skema = z.object({
  backup: z.object({ appVersion: z.string(), schemaVersion: z.string(), createdAt: z.string(), jenis: z.string() }),
  databaseSebelumnya: z.string(),
  preRestore: hasil.nullable(),
});

export async function POST(req: Request) {
  if (!tokenInternalSah(req.headers.get("x-bd-internal"))) return new Response(null, { status: 403 });
  const data = skema.safeParse(await req.json().catch(() => null));
  if (!data.success) return new Response(null, { status: 400 });
  await catatRestoreSelesai(data.data);
  return Response.json({ ok: true });
}
