import type { UkuranKertas } from "./kuitansi";

export type CakupanDokumen = "pasien" | "pemeriksaan" | "consent" | "laporan";

export const JENIS_DOKUMEN = {
  identitas: { judul: "Identitas pasien", cakupan: "pasien" },
  riwayat: { judul: "Riwayat pemeriksaan", cakupan: "pasien" },
  salinan: { judul: "Salinan rekam medis", cakupan: "pasien" },
  "rekam-medis": { judul: "Rekam medis", cakupan: "pemeriksaan" },
  resume: { judul: "Resume medis", cakupan: "pemeriksaan" },
  odontogram: { judul: "Odontogram", cakupan: "pemeriksaan" },
  rencana: { judul: "Rencana perawatan", cakupan: "pemeriksaan" },
  "tindak-lanjut": { judul: "Tindak lanjut", cakupan: "pemeriksaan" },
  tindakan: { judul: "Rincian tindakan", cakupan: "pemeriksaan" },
  pembayaran: { judul: "Bukti pembayaran", cakupan: "pemeriksaan" },
  consent: { judul: "Informed consent", cakupan: "consent" },
  laporan: { judul: "Laporan periode", cakupan: "laporan" },
} as const satisfies Record<string, { judul: string; cakupan: CakupanDokumen }>;

export type JenisDokumen = keyof typeof JENIS_DOKUMEN;

export const URUTAN_PEMERIKSAAN: JenisDokumen[] = [
  "rekam-medis",
  "resume",
  "odontogram",
  "rencana",
  "tindak-lanjut",
  "tindakan",
  "pembayaran",
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isJenisDokumen(v: string): v is JenisDokumen {
  return Object.hasOwn(JENIS_DOKUMEN, v);
}

export function isIdDokumen(v: string) {
  return UUID.test(v);
}

export function jalurDokumen(jenis: JenisDokumen, id: string, versi?: number | null, ukuran?: UkuranKertas | null) {
  if (jenis === "pembayaran") return `/dokumen/${jenis}/${id}${ukuran ? `?ukuran=${ukuran}` : ""}`;
  return `/dokumen/${jenis}/${id}${versi ? `?versi=${versi}` : ""}`;
}

export function jalurPratinjau(jenis: JenisDokumen, id: string, versi?: number | null) {
  return `/cetak?jenis=${jenis}&id=${id}${versi && jenis !== "pembayaran" ? `&versi=${versi}` : ""}`;
}

export const POLA_JALUR_DOKUMEN =
  /^\/dokumen\/([a-z-]+)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(\?(versi=[0-9]{1,3}|ukuran=(58|80|a5|a4)))?$/;

/** Laporan periode dicetak A4 lanskap agar tabel rinci muat. */
export function lanskapDariJalur(jalur: string) {
  return POLA_JALUR_DOKUMEN.exec(jalur)?.[1] === "laporan";
}

export function ukuranDariJalur(jalur: string): UkuranKertas | null {
  const m = POLA_JALUR_DOKUMEN.exec(jalur);
  return m?.[1] === "pembayaran" ? ((m[5] as UkuranKertas | undefined) ?? "a4") : null;
}

export function namaBerkasDokumen(jenis: JenisDokumen, nomorRm: string, tanggalIso: string) {
  const aman = (s: string) => s.replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  return `${aman(JENIS_DOKUMEN[jenis].judul)}_${aman(nomorRm)}_${tanggalIso}.pdf`;
}
