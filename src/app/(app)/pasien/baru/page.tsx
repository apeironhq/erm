import { propsFormPasienBaru } from "@/components/pasien/data-form-baru";
import { DialogFormPasien } from "@/components/pasien/dialog-form-pasien";
import { HalamanDaftarPasien } from "@/components/pasien/halaman-daftar";
import { JUDUL_TAMBAH_PASIEN } from "@/components/pasien/judul-form";

export const dynamic = "force-dynamic";

/**
 * Rute langsung untuk menambah pasien, dipakai dari Dashboard dan Rekam Medis › Pemeriksaan baru. Tombol di halaman
 * Data Pasien membuka dialog yang sama tanpa berpindah halaman (TombolTambahPasien).
 */
export default async function PasienBaruPage({ searchParams }: { searchParams: Promise<{ lanjut?: string }> }) {
  const { lanjut } = await searchParams;
  return (
    <>
      <HalamanDaftarPasien sp={{}} />
      <DialogFormPasien
        {...JUDUL_TAMBAH_PASIEN}
        tutupKe={lanjut === "pemeriksaan" ? "/rekam-medis/baru" : "/pasien"}
        form={await propsFormPasienBaru(lanjut === "pemeriksaan")}
      />
    </>
  );
}
