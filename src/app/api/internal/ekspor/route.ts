import { z } from "zod";
import { DomainError } from "@/lib/errors";
import { tokenInternalSah } from "@/lib/internal-auth";
import { batalkanEkspor, isiEkspor, selesaikanEkspor } from "@/server/ekspor/service";

export const dynamic = "force-dynamic";

const skema = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("isi"), token: z.uuid() }),
  z.object({ aksi: z.literal("batal"), token: z.uuid() }),
  z.object({
    aksi: z.literal("selesai"),
    token: z.uuid(),
    berkas: z.object({
      nama: z.string().min(1).max(260),
      ukuran: z.number().int().nonnegative(),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
    }),
  }),
]);

/** Dipanggil hanya oleh proses utama Electron saat menulis berkas ekspor. */
export async function POST(req: Request) {
  if (!tokenInternalSah(req.headers.get("x-bd-internal"))) return new Response(null, { status: 403 });
  const data = skema.safeParse(await req.json().catch(() => null));
  if (!data.success) return new Response(null, { status: 400 });
  const d = data.data;
  try {
    if (d.aksi === "isi") {
      const { isi, format } = await isiEkspor(d.token);
      return new Response(new Uint8Array(isi), {
        headers: {
          "content-type":
            format === "xlsx"
              ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              : "text/csv; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    }
    if (d.aksi === "batal") batalkanEkspor(d.token);
    else await selesaikanEkspor(d.token, d.berkas);
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof DomainError) return Response.json({ ok: false, pesan: err.message }, { status: 409 });
    throw err;
  }
}
