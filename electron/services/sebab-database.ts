/**
 * Menebak penyebab database tidak merespons dari ringkasan log PostgreSQL dan ruang disk, agar layar galat
 * memberi tahu pengguna apa yang bisa dilakukan, bukan hanya "tidak terhubung".
 *
 * Pola yang dikenali berasal dari log nyata di Windows:
 * - error code 1455 (ERROR_COMMITMENT_LIMIT): memori virtual Windows habis, PostgreSQL tidak bisa membuat proses
 *   koneksi baru. Biasanya karena banyak aplikasi terbuka dan file paging tidak bisa membesar karena disk C penuh.
 * - out of memory / could not fork: sama, dari sisi PostgreSQL.
 * - No space left on device / error code 112 (ERROR_DISK_FULL): disk data penuh.
 */
export type SebabDatabase = "memori" | "disk" | null;

const POLA_MEMORI = [/error code 1455/i, /out of memory/i, /could not fork/i, /not enough memory/i, /paging file/i];
const POLA_DISK = [/no space left on device/i, /error code 112\b/i, /could not extend file/i, /disk is full/i];

/** Batas ruang kosong drive data yang dianggap terlalu sempit untuk berjalan normal. */
export const BATAS_DISK_SEMPIT = 2 * 1024 ** 3;

export function sebabDatabase(diagnosis: string, ruangKosongByte: number | null): SebabDatabase {
  if (POLA_DISK.some((p) => p.test(diagnosis))) return "disk";
  if (POLA_MEMORI.some((p) => p.test(diagnosis))) return "memori";
  if (ruangKosongByte !== null && ruangKosongByte < BATAS_DISK_SEMPIT) return "disk";
  return null;
}

const UMUM =
  "Data yang sudah tersimpan tidak diubah dan tidak ada yang direset. Pilih Coba lagi untuk menyalakan ulang layanan database. Jika masih gagal, buka folder log untuk bantuan pemulihan.";

export function pesanSebabDatabase(sebab: SebabDatabase): string {
  if (sebab === "memori")
    return `Memori komputer hampir habis sehingga database tidak bisa menerima koneksi baru. Tutup aplikasi lain yang tidak dipakai (misalnya browser dengan banyak tab), dan pastikan disk C masih punya ruang kosong minimal beberapa GB. ${UMUM}`;
  if (sebab === "disk")
    return `Ruang kosong di disk tempat data disimpan hampir habis, sehingga database tidak bisa berjalan normal. Kosongkan sebagian ruang disk (misalnya hapus berkas unduhan yang tidak dipakai atau kosongkan Recycle Bin). ${UMUM}`;
  return `Layanan database berhenti saat aplikasi berjalan. ${UMUM}`;
}
