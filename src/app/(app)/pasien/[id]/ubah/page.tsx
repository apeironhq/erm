import { notFound } from "next/navigation";
import { DialogFormPasien } from "@/components/pasien/dialog-form-pasien";
import { HalamanDetailPasien } from "@/components/pasien/halaman-detail";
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
      <HalamanDetailPasien id={p.id} />
      <DialogFormPasien
        judul="Ubah data pasien"
        deskripsi="Perubahan tercatat di riwayat perubahan dan tidak mengubah catatan pemeriksaan yang sudah disahkan."
        tutupKe={`/pasien/${p.id}`}
        form={{
          mode: "ubah",
          id: p.id,
          revisi: p.revisi,
          nomorRm: p.nomorRm,
          awal: {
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
          },
          jenisOpsi: opsi,
          zona: profil?.zonaWaktu ?? ZONA_DEFAULT,
          tandaiMenunggu: devToolsEnabled(),
        }}
      />
    </>
  );
}
