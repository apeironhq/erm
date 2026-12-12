import "server-only";
import type { PropsFormPasien } from "@/components/pasien/form-pasien";
import { NILAI_KOSONG } from "@/components/pasien/nilai";
import { devToolsEnabled } from "@/lib/env";
import { contohNomorRm } from "@/lib/schemas/auth";
import { ZONA_DEFAULT } from "@/lib/time";
import { db } from "@/server/db";
import { daftarJenisPasien } from "@/server/pasien/service";
import { profilPraktik } from "@/server/profil";

/** Isian awal dan pilihan formulir "Tambah pasien". */
export async function propsFormPasienBaru(lanjutPemeriksaan = false): Promise<PropsFormPasien> {
  const [jenis, profil, format] = await Promise.all([
    daftarJenisPasien(),
    profilPraktik(),
    db.formatRm.findUnique({ where: { id: 1 } }),
  ]);
  const umum = jenis.find((j) => j.nama === "Umum") ?? jenis[0];
  return {
    mode: "buat",
    awal: { ...NILAI_KOSONG, jenisPasienId: String(umum?.id ?? "") },
    contohNomorRm: format ? contohNomorRm(format.prefix, format.panjangAngka, format.nomorBerikutnya) : undefined,
    jenisOpsi: jenis.map((j) => ({ value: String(j.id), label: j.nama })),
    zona: profil?.zonaWaktu ?? ZONA_DEFAULT,
    tandaiMenunggu: devToolsEnabled(),
    lanjutPemeriksaan,
  };
}
