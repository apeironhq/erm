import { gagal } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { sumberIcdSchema } from "@/lib/schemas/master";
import { bacaSesi } from "@/server/auth/session";
import { bacaIcdCsv, imporIcd, MAKS_BERKAS_ICD, pratinjauIcd } from "@/server/icd10/importer";

export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const s = await bacaSesi();
  if (s.status !== "aktif" || s.modePasien) return json({ error: "Sesi tidak berlaku." }, 403);
  try {
    const form = await req.formData();
    const berkas = form.get("berkas");
    if (!(berkas instanceof File) || berkas.size === 0) throw new DomainError("VALIDASI", "Pilih berkas CSV.");
    if (berkas.size > MAKS_BERKAS_ICD) throw new DomainError("VALIDASI", "Berkas melebihi 20 MB.");
    const kolomKode = form.get("kolomKode");
    const kolomNama = form.get("kolomNama");
    const pemetaan =
      typeof kolomKode === "string" && typeof kolomNama === "string" && kolomKode !== "" && kolomNama !== ""
        ? { kode: Number(kolomKode), nama: Number(kolomNama) }
        : null;
    const { entri, kolom } = bacaIcdCsv(
      new TextDecoder("utf-8", { fatal: true }).decode(await berkas.arrayBuffer()),
      pemetaan,
    );
    if (form.get("mode") !== "impor") return json({ ok: true, pratinjau: pratinjauIcd(entri, kolom) });
    const sumber = sumberIcdSchema.parse({ nama: form.get("nama") ?? "", versi: form.get("versi") ?? "" });
    const hasil = await imporIcd(entri, sumber);
    return json({ ok: true, hasil });
  } catch (err) {
    if (err instanceof TypeError && /decode|encoded/i.test(err.message))
      return json({ error: "Berkas harus berenkode UTF-8." }, 400);
    return json(gagal(err), 400);
  }
}
