import { z } from "zod";
import { tokenInternalSah } from "@/lib/internal-auth";
import { catatAudit } from "@/server/audit";
import { catatBackup, terapkanRetensiPraPembaruan } from "@/server/backup/service";

export const dynamic = "force-dynamic";

const hasil = z.object({
  lokasi: z.string(),
  ukuran: z.number(),
  checksum: z.string(),
  schemaVersion: z.string(),
  dimulaiAt: z.string(),
});

const skema = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("backup"), hasil, ke: z.string() }),
  z.object({ aksi: z.literal("selesai"), dari: z.string(), ke: z.string(), migrasi: z.array(z.string()) }),
  z.object({ aksi: z.literal("gagal"), dari: z.string(), ke: z.string(), versiTerpasang: z.string() }),
]);

export async function POST(req: Request) {
  if (!tokenInternalSah(req.headers.get("x-bd-internal"))) return new Response(null, { status: 403 });
  const data = skema.safeParse(await req.json().catch(() => null));
  if (!data.success) return new Response(null, { status: 400 });
  const d = data.data;
  if (d.aksi === "backup") {
    await catatBackup("PRE_UPDATE", new Date(d.hasil.dimulaiAt), d.hasil, null);
    await catatAudit({ aksi: "pembaruan.siap", entitas: "aplikasi", ringkasan: { ke: d.ke, backup: d.hasil.lokasi } });
    await terapkanRetensiPraPembaruan().catch(() => 0);
  } else if (d.aksi === "selesai") {
    await catatAudit({
      aksi: "pembaruan.selesai",
      entitas: "aplikasi",
      ringkasan: { dari: d.dari, ke: d.ke, migrasi: d.migrasi.join(", ") || "tidak ada" },
    });
  } else {
    await catatAudit({
      aksi: "pembaruan.gagal",
      entitas: "aplikasi",
      ringkasan: { dari: d.dari, ke: d.ke, versiTerpasang: d.versiTerpasang },
    });
  }
  return Response.json({ ok: true });
}
