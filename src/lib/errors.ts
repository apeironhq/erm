export type ErrorCode =
  | "VALIDASI"
  | "TIDAK_DITEMUKAN"
  | "KONFLIK_REVISI"
  | "DUPLIKAT"
  | "TIDAK_DIIZINKAN"
  | "KREDENSIAL"
  | "PERCOBAAN_DIBATASI"
  | "DATABASE"
  | "TIDAK_DIKETAHUI";

const PESAN: Record<ErrorCode, string> = {
  VALIDASI: "Periksa kembali isian yang ditandai.",
  TIDAK_DITEMUKAN: "Data tidak ditemukan. Muat ulang halaman lalu coba lagi.",
  KONFLIK_REVISI: "Data telah diubah di tempat lain. Muat ulang untuk melihat versi terbaru.",
  DUPLIKAT: "Data serupa sudah ada. Tinjau data tersebut sebelum melanjutkan.",
  TIDAK_DIIZINKAN: "Sesi terkunci atau tidak berlaku. Masuk kembali untuk melanjutkan.",
  KREDENSIAL: "Username atau kata sandi tidak sesuai.",
  PERCOBAAN_DIBATASI: "Terlalu banyak percobaan yang gagal. Tunggu sebentar lalu coba lagi.",
  DATABASE: "Database lokal tidak dapat diakses. Coba lagi dalam beberapa saat.",
  TIDAK_DIKETAHUI: "Terjadi kendala yang belum dikenali. Data yang belum tersimpan tidak dihapus.",
};

export class DomainError extends Error {
  constructor(
    public code: ErrorCode,
    message?: string,
    public fields?: Record<string, string>,
  ) {
    super(message ?? PESAN[code]);
    this.name = "DomainError";
  }
}

export function pesanPengguna(err: unknown): string {
  if (err instanceof DomainError) return err.message;
  return PESAN.TIDAK_DIKETAHUI;
}
