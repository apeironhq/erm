/** Penulis CSV untuk ekspor: UTF-8 dengan BOM, CRLF, kutip RFC 4180, aman dibuka di Excel. */

/** Nilai yang ditulis apa adanya tanpa perlindungan rumus; hanya untuk teks yang dibuat aplikasi. */
export type Mentah = { mentah: string };
export type NilaiCsv = string | number | boolean | null | undefined | Mentah;

export const PEMISAH_CSV = { titikkoma: ";", koma: "," } as const;
export type PemisahCsv = keyof typeof PEMISAH_CSV;

const BOM = "\uFEFF";

function kutip(s: string, pemisah: string) {
  return s.includes(pemisah) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Isian pengguna yang diawali karakter rumus diberi awalan petik agar Excel tidak menjalankannya
 * (CSV injection).
 */
export function amankanTeks(s: string) {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function selCsv(v: NilaiCsv, pemisah: string) {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") return kutip(v.mentah, pemisah);
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  if (typeof v === "boolean") return v ? "Ya" : "Tidak";
  return kutip(amankanTeks(v), pemisah);
}

export function barisCsv(nilai: NilaiCsv[], pemisah: string) {
  return nilai.map((v) => selCsv(v, pemisah)).join(pemisah);
}

export function tulisCsv(kepala: string[], baris: NilaiCsv[][], pemisah: PemisahCsv = "titikkoma") {
  const p = PEMISAH_CSV[pemisah];
  return BOM + [barisCsv(kepala, p), ...baris.map((b) => barisCsv(b, p))].join("\r\n") + "\r\n";
}

/** Excel mengubah 16 digit menjadi notasi ilmiah dan memotong digit terakhir; tulis sebagai teks. */
export function angkaSebagaiTeks(digit: string | null | undefined): NilaiCsv {
  if (!digit) return null;
  return /^\d{1,30}$/.test(digit) ? { mentah: `="${digit}"` } : digit;
}
