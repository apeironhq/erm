import { DialogFormPasien } from "@/components/pasien/dialog-form-pasien";
import { HalamanDaftarPasien } from "@/components/pasien/halaman-daftar";
import { NILAI_KOSONG } from "@/components/pasien/nilai";
import { devToolsEnabled } from "@/lib/env";
import { contohNomorRm } from "@/lib/schemas/auth";
import { ZONA_DEFAULT } from "@/lib/time";
import { db } from "@/server/db";
import { daftarJenisPasien } from "@/server/pasien/service";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

export default async function PasienBaruPage({ searchParams }: { searchParams: Promise<{ lanjut?: string }> }) {
  const { lanjut } = await searchParams;
  const [jenis, profil, format] = await Promise.all([
    daftarJenisPasien(),
    profilPraktik(),
    db.formatRm.findUnique({ where: { id: 1 } }),
  ]);
  const umum = jenis.find((j) => j.nama === "Umum") ?? jenis[0];
  return (
    <>
      <HalamanDaftarPasien sp={{}} />
      <DialogFormPasien
        judul="Tambah pasien"
        deskripsi="Satu identitas untuk seluruh kunjungan pasien."
        tutupKe={lanjut === "pemeriksaan" ? "/rekam-medis/baru" : "/pasien"}
        form={{
          mode: "buat",
          awal: { ...NILAI_KOSONG, jenisPasienId: String(umum?.id ?? "") },
          contohNomorRm: format ? contohNomorRm(format.prefix, format.panjangAngka, format.nomorBerikutnya) : undefined,
          jenisOpsi: jenis.map((j) => ({ value: String(j.id), label: j.nama })),
          zona: profil?.zonaWaktu ?? ZONA_DEFAULT,
          tandaiMenunggu: devToolsEnabled(),
          lanjutPemeriksaan: lanjut === "pemeriksaan",
        }}
      />
    </>
  );
}
