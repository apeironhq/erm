import Link from "next/link";
import { FormPasien } from "@/components/pasien/form-pasien";
import { NILAI_KOSONG } from "@/components/pasien/nilai";
import { PageHeader } from "@/components/shell/page-header";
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
      <nav aria-label="Lokasi" className="mb-2 text-caption text-muted-foreground">
        <Link href="/pasien" className="hover:text-foreground hover:underline">
          Data Pasien
        </Link>{" "}
        / Pasien baru
      </nav>
      <PageHeader title="Tambah pasien" description="Satu identitas untuk seluruh kunjungan pasien." />
      <FormPasien
        mode="buat"
        awal={{ ...NILAI_KOSONG, jenisPasienId: String(umum?.id ?? "") }}
        contohNomorRm={format ? contohNomorRm(format.prefix, format.panjangAngka, format.nomorBerikutnya) : undefined}
        jenisOpsi={jenis.map((j) => ({ value: String(j.id), label: j.nama }))}
        zona={profil?.zonaWaktu ?? ZONA_DEFAULT}
        tandaiMenunggu={devToolsEnabled()}
        lanjutPemeriksaan={lanjut === "pemeriksaan"}
      />
    </>
  );
}
