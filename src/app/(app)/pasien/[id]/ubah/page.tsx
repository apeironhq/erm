import Link from "next/link";
import { notFound } from "next/navigation";
import { FormPasien } from "@/components/pasien/form-pasien";
import { PageHeader } from "@/components/shell/page-header";
import { devToolsEnabled } from "@/lib/env";
import { ZONA_DEFAULT } from "@/lib/time";
import { ambilPasien, daftarJenisPasien } from "@/server/pasien/service";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

export default async function UbahPasienPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [p, jenis, profil] = await Promise.all([ambilPasien(id), daftarJenisPasien(), profilPraktik()]);
  if (!p) notFound();
  const opsi = jenis.map((j) => ({ value: String(j.id), label: j.nama }));
  if (!opsi.some((o) => o.value === String(p.jenisPasienId)))
    opsi.push({ value: String(p.jenisPasienId), label: p.jenisPasien.nama });
  return (
    <>
      <nav aria-label="Lokasi" className="mb-2 text-caption text-muted-foreground">
        <Link href="/pasien" className="hover:text-foreground hover:underline">
          Data Pasien
        </Link>{" "}
        /{" "}
        <Link href={`/pasien/${p.id}`} className="hover:text-foreground hover:underline">
          {p.nama}
        </Link>{" "}
        / Ubah
      </nav>
      <PageHeader
        title="Ubah data pasien"
        description="Perubahan tercatat di riwayat perubahan dan tidak mengubah catatan pemeriksaan yang sudah disahkan."
      />
      <FormPasien
        mode="ubah"
        id={p.id}
        revisi={p.revisi}
        nomorRm={p.nomorRm}
        awal={{
          nama: p.nama,
          nomorRmManual: "",
          nik: p.nik ?? "",
          tempatLahir: p.tempatLahir ?? "",
          tanggalLahir: p.tanggalLahir,
          jenisKelamin: p.jenisKelamin ?? "",
          alamat: p.alamat ?? "",
          agama: p.agama ?? "",
          pekerjaan: p.pekerjaan ?? "",
          statusPernikahan: p.statusPernikahan ?? "",
          kontak: p.kontak ?? "",
          jenisPasienId: String(p.jenisPasienId),
          riwayatPenyakitStatus: p.riwayatPenyakitStatus,
          riwayatPenyakit: p.riwayatPenyakit ?? "",
          alergiStatus: p.alergiStatus,
          alergi: p.alergi ?? "",
        }}
        jenisOpsi={opsi}
        zona={profil?.zonaWaktu ?? ZONA_DEFAULT}
        tandaiMenunggu={devToolsEnabled()}
      />
    </>
  );
}
