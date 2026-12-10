import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Membaca semua berkas di sebuah folder secara paralel tanpa memakai isinya.
 *
 * Server Next standalone memuat ribuan modul satu per satu. Pada pembukaan pertama (setelah komputer
 * dinyalakan atau antivirus memperbarui definisinya) setiap berkas dipindai antivirus saat pertama dibuka,
 * sehingga pemuatan berurutan bisa memakan puluhan detik. Membaca berkas yang sama secara paralel lebih dulu
 * membuat pemindaian berjalan serentak dan isinya masuk cache sistem, sehingga pemuatan modul sesudahnya cepat.
 * Diukur pada 2.206 berkas baru: baca berurutan 3,3–3,9 detik, baca paralel 0,8–0,9 detik.
 *
 * Kegagalan membaca diabaikan: ini hanya percepatan, bukan syarat aplikasi berjalan.
 */
export async function panaskanFolder(dir: string, paralel = 32): Promise<{ berkas: number; ms: number }> {
  const mulai = performance.now();
  let entri: string[];
  try {
    entri = (await readdir(dir, { recursive: true, withFileTypes: true }))
      .filter((e) => e.isFile())
      .map((e) => path.join(e.parentPath, e.name));
  } catch {
    return { berkas: 0, ms: Math.round(performance.now() - mulai) };
  }
  let i = 0;
  const kerja = async () => {
    while (i < entri.length) {
      const p = entri[i++];
      await readFile(p).catch(() => undefined);
    }
  };
  await Promise.all(Array.from({ length: Math.min(paralel, entri.length) }, kerja));
  return { berkas: entri.length, ms: Math.round(performance.now() - mulai) };
}
