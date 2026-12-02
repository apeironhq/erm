import "server-only";
import { pengaturanBackup, backupBerhasilTerakhir } from "./backup/service";
import { db } from "./db";
import { infoBackup, perlindunganDisk } from "./main-bridge";

export type ItemKesiapan = {
  kode: "diagnosis" | "kondisi" | "tarif" | "lokasi-backup" | "backup-pertama" | "perlindungan-disk";
  label: string;
  keterangan: string;
  /** null: belum dapat diperiksa (misalnya proses utama tidak menjawab). */
  selesai: boolean | null;
  href: string;
};

/**
 * Persiapan instalasi baru sebelum dipakai praktik. Instalasi sengaja kosong (tanpa data karangan),
 * jadi dashboard mengingatkan hal yang perlu diisi dokter, termasuk backup di drive lain (PRD §8.1, §15).
 * Data sintetis tidak dihitung sebagai siap.
 */
export async function kesiapanInstalasi(): Promise<ItemKesiapan[]> {
  const [icd, kondisi, tarif, pb, backup] = await Promise.all([
    db.icd10Sumber.count({ where: { aktif: true, sintetis: false } }),
    db.masterKondisiGigi.count({ where: { aktif: true, sintetis: false } }),
    db.masterTindakan.count({ where: { aktif: true, sintetis: false, tarif: { not: null } } }),
    pengaturanBackup(),
    backupBerhasilTerakhir(),
  ]);
  const [info, disk] = await Promise.all([
    infoBackup(pb.lokasi).catch(() => null),
    perlindunganDisk().catch(() => null),
  ]);
  return [
    {
      kode: "diagnosis",
      label: "Impor daftar diagnosis resmi",
      keterangan: "Diagnosis ICD-10 dipilih dari daftar ini saat pemeriksaan",
      selesai: icd > 0,
      href: "/master?tab=icd10",
    },
    {
      kode: "kondisi",
      label: "Isi kamus kondisi gigi",
      keterangan: "Dipakai untuk mencatat temuan di odontogram",
      selesai: kondisi > 0,
      href: "/master?tab=kondisi",
    },
    {
      kode: "tarif",
      label: "Isi tarif tindakan",
      keterangan: "Tagihan terisi otomatis dari tarif master",
      selesai: tarif > 0,
      href: "/master?tab=tindakan",
    },
    {
      kode: "lokasi-backup",
      label: "Pilih folder backup di drive lain",
      keterangan: "Backup di drive yang sama tidak melindungi dari disk rusak atau perangkat hilang",
      selesai: info ? !info.satuDriveDenganData : null,
      href: "/pengaturan?bagian=backup",
    },
    {
      kode: "backup-pertama",
      label: "Buat backup pertama",
      keterangan: "Pastikan backup terenkripsi berhasil dibuat dan dapat ditemukan",
      selesai: !!backup,
      href: "/pengaturan?bagian=backup",
    },
    {
      kode: "perlindungan-disk",
      label: disk?.drive ? `Aktifkan BitLocker di drive ${disk.drive}` : "Aktifkan BitLocker di drive data",
      keterangan:
        disk?.aktif === false
          ? "Database aktif tidak dienkripsi aplikasi. Tanpa BitLocker, data terbaca bila disk dicabut"
          : "Periksa di Windows: Pengaturan › Privasi & keamanan › Enkripsi perangkat atau BitLocker",
      selesai: disk?.aktif ?? null,
      href: "/pengaturan?bagian=database",
    },
  ];
}
