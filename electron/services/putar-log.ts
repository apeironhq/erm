import { existsSync, renameSync, rmSync, statSync } from "node:fs";

/** Batas ukuran satu berkas log sebelum diputar. */
export const BATAS_LOG = 5 * 1024 * 1024;

/**
 * Memutar berkas log yang melewati batas: `x.log` → `x.1.log` → … → `x.{simpan}.log`; yang tertua dibuang.
 * Dipanggil saat berkas belum dipegang proses lain (awal sesi), dan tidak pernah melempar galat:
 * log yang gagal diputar tetap ditulis seperti biasa.
 */
export function putarLog(berkas: string, batas = BATAS_LOG, simpan = 3) {
  try {
    if (!existsSync(berkas) || statSync(berkas).size < batas) return;
    const ke = (n: number) => berkas.replace(/(\.log)?$/, `.${n}$1`);
    rmSync(ke(simpan), { force: true });
    for (let n = simpan - 1; n >= 1; n--) if (existsSync(ke(n))) renameSync(ke(n), ke(n + 1));
    renameSync(berkas, ke(1));
  } catch {
    // Berkas sedang dipakai atau izin ditolak: biarkan tumbuh daripada menghentikan aplikasi.
  }
}
