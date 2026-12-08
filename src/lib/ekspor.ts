import { z } from "zod";
import { PEMISAH_CSV } from "./csv";
import { bagianNamaPeriode, DAFTAR_PERIODE } from "./periode";
import { isTanggalValid } from "./time";

/** Definisi ekspor Excel/CSV yang dipakai bersama oleh dialog dan server (EXPORT_AUDIT.md E1–E3). */

export const DATA_EKSPOR = {
  pasien: { label: "Data pasien", satuan: "pasien", berkas: "Data-Pasien" },
  kunjungan: { label: "Kunjungan", satuan: "kunjungan", berkas: "Riwayat-Kunjungan" },
  diagnosis: { label: "Diagnosis", satuan: "diagnosis", berkas: "Riwayat-Diagnosis" },
  tindakan: { label: "Tindakan", satuan: "tindakan", berkas: "Riwayat-Tindakan" },
  pembayaran: { label: "Pembayaran", satuan: "pembayaran", berkas: "Riwayat-Pembayaran" },
} as const;

export type DataEkspor = keyof typeof DATA_EKSPOR;
export const DATA_RIWAYAT = ["kunjungan", "diagnosis", "tindakan", "pembayaran"] as const satisfies DataEkspor[];

export type KolomEkspor = { kode: string; label: string; bawaan?: boolean; sensitif?: boolean };

const k = (kode: string, label: string, opsi: Omit<KolomEkspor, "kode" | "label"> = {}): KolomEkspor => ({
  kode,
  label,
  ...opsi,
});

const KUNJUNGAN_DASAR = [
  k("tanggal", "Tanggal kunjungan", { bawaan: true }),
  k("nomorRm", "Nomor RM", { bawaan: true }),
  k("nama", "Nama pasien", { bawaan: true }),
  k("kunjunganKe", "Kunjungan ke", { bawaan: true }),
];

export const KOLOM_EKSPOR: Record<DataEkspor, KolomEkspor[]> = {
  pasien: [
    k("nomorRm", "Nomor RM", { bawaan: true }),
    k("nama", "Nama", { bawaan: true }),
    k("jenisKelamin", "Jenis kelamin", { bawaan: true }),
    k("tanggalLahir", "Tanggal lahir", { bawaan: true }),
    k("umur", "Umur (tahun)", { bawaan: true }),
    k("jenisPasien", "Jenis pasien", { bawaan: true }),
    k("status", "Status", { bawaan: true }),
    k("terdaftar", "Terdaftar", { bawaan: true }),
    k("kunjunganTerakhir", "Kunjungan terakhir", { bawaan: true }),
    k("jumlahKunjungan", "Jumlah kunjungan", { bawaan: true }),
    k("tempatLahir", "Tempat lahir"),
    k("pekerjaan", "Pekerjaan"),
    k("nik", "NIK", { sensitif: true }),
    k("kontak", "Kontak", { sensitif: true }),
    k("alamat", "Alamat", { sensitif: true }),
    k("alergi", "Alergi", { sensitif: true }),
    k("riwayatPenyakit", "Riwayat penyakit", { sensitif: true }),
  ],
  kunjungan: [
    ...KUNJUNGAN_DASAR,
    k("jam", "Jam", { bawaan: true }),
    k("status", "Status", { bawaan: true }),
    k("versi", "Versi berlaku", { bawaan: true }),
    k("dikoreksi", "Dikoreksi", { bawaan: true }),
    k("diagnosisKode", "Kode diagnosis utama", { bawaan: true }),
    k("diagnosisNama", "Diagnosis utama", { bawaan: true }),
    k("jumlahTindakan", "Jumlah tindakan", { bawaan: true }),
    k("totalTagihan", "Total tagihan", { bawaan: true }),
    k("statusBayar", "Status bayar", { bawaan: true }),
    k("disahkan", "Disahkan pada"),
    k("alasanBatal", "Alasan batal"),
    k("nik", "NIK", { sensitif: true }),
    k("subjektif", "Subjektif", { sensitif: true }),
    k("objektif", "Objektif", { sensitif: true }),
    k("rencana", "Rencana perawatan", { sensitif: true }),
  ],
  diagnosis: [
    ...KUNJUNGAN_DASAR,
    k("versi", "Versi", { bawaan: true }),
    k("peran", "Peran", { bawaan: true }),
    k("kode", "Kode diagnosis", { bawaan: true }),
    k("namaDiagnosis", "Diagnosis", { bawaan: true }),
    k("nik", "NIK", { sensitif: true }),
  ],
  tindakan: [
    ...KUNJUNGAN_DASAR,
    k("versi", "Versi", { bawaan: true }),
    k("tindakan", "Tindakan", { bawaan: true }),
    k("kodeIcd9cm", "Kode tindakan", { bawaan: true }),
    k("gigi", "Gigi (FDI)", { bawaan: true }),
    k("jumlah", "Jumlah", { bawaan: true }),
    k("nik", "NIK", { sensitif: true }),
  ],
  pembayaran: [
    k("tanggalBayar", "Tanggal bayar", { bawaan: true }),
    k("nomorTransaksi", "Nomor transaksi", { bawaan: true }),
    k("nomorRm", "Nomor RM", { bawaan: true }),
    k("nama", "Nama pasien", { bawaan: true }),
    k("kunjunganKe", "Kunjungan ke", { bawaan: true }),
    k("tanggalKunjungan", "Tanggal kunjungan", { bawaan: true }),
    k("subtotal", "Subtotal", { bawaan: true }),
    k("potongan", "Potongan", { bawaan: true }),
    k("total", "Total", { bawaan: true }),
    k("dibayar", "Dibayar", { bawaan: true }),
    k("diterima", "Uang diterima", { bawaan: true }),
    k("metode", "Metode", { bawaan: true }),
    k("statusBayar", "Status bayar", { bawaan: true }),
    k("diubahSetelahFinal", "Diubah setelah final", { bawaan: true }),
    k("alasanPotongan", "Alasan potongan"),
    k("catatan", "Catatan pembayaran"),
    k("nik", "NIK", { sensitif: true }),
  ],
};

/**
 * Jenis isi kolom, dipakai untuk format sel Excel dan agar CSV tidak kehilangan nol di depan.
 * kode: teks berdigit (nomor RM, NIK, telepon); panjang: teks bebas yang dibungkus.
 */
export type JenisKolom = "teks" | "kode" | "tanggal" | "uang" | "angka" | "panjang";

const JENIS_KOLOM: Record<string, JenisKolom> = {
  nomorRm: "kode",
  nik: "kode",
  kontak: "kode",
  nomorTransaksi: "kode",
  kode: "kode",
  diagnosisKode: "kode",
  kodeIcd9cm: "kode",
  tanggal: "tanggal",
  tanggalLahir: "tanggal",
  terdaftar: "tanggal",
  kunjunganTerakhir: "tanggal",
  tanggalBayar: "tanggal",
  tanggalKunjungan: "tanggal",
  totalTagihan: "uang",
  subtotal: "uang",
  potongan: "uang",
  total: "uang",
  dibayar: "uang",
  diterima: "uang",
  umur: "angka",
  jumlahKunjungan: "angka",
  kunjunganKe: "angka",
  versi: "angka",
  jumlah: "angka",
  jumlahTindakan: "angka",
  gigi: "angka",
  alamat: "panjang",
  alergi: "panjang",
  riwayatPenyakit: "panjang",
  subjektif: "panjang",
  objektif: "panjang",
  rencana: "panjang",
  alasanBatal: "panjang",
  alasanPotongan: "panjang",
  catatan: "panjang",
  namaDiagnosis: "panjang",
  diagnosisNama: "panjang",
  tindakan: "panjang",
};

export function jenisKolom(kode: string): JenisKolom {
  return JENIS_KOLOM[kode] ?? "teks";
}

export const FORMAT_EKSPOR = {
  xlsx: { label: "Excel (.xlsx)", ekstensi: "xlsx" },
  csv: { label: "CSV", ekstensi: "csv" },
  pdf: { label: "PDF laporan", ekstensi: "pdf" },
} as const;
export type FormatEkspor = keyof typeof FORMAT_EKSPOR;

export function kolomBawaan(data: DataEkspor) {
  return KOLOM_EKSPOR[data].filter((x) => x.bawaan).map((x) => x.kode);
}

export function adaSensitif(data: DataEkspor, kolom: string[]) {
  return KOLOM_EKSPOR[data].some((x) => x.sensitif && kolom.includes(x.kode));
}

const STATUS_PASIEN = ["aktif", "nonaktif", "semua"] as const;
const STATUS_RIWAYAT = ["histori", "FINAL", "BATAL"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Batas baris terpilih untuk "Ekspor terpilih". */
export const BATAS_PILIHAN = 500;

const tanggalIso = z
  .string()
  .refine((v) => isTanggalValid(v), "Tanggal tidak valid")
  .nullable()
  .default(null);

export const permintaanEksporSchema = z
  .object({
    data: z.enum(Object.keys(DATA_EKSPOR) as [DataEkspor, ...DataEkspor[]]),
    format: z.enum(["xlsx", "csv", "pdf"]).default("xlsx"),
    kolom: z.array(z.string().max(40)).min(1, "Pilih minimal satu kolom").max(40),
    pemisah: z.enum(Object.keys(PEMISAH_CSV) as ["titikkoma", "koma"]).default("titikkoma"),
    nikLengkap: z.boolean().default(false),
    q: z.string().trim().max(100).default(""),
    status: z.string().default(""),
    periode: z.enum(DAFTAR_PERIODE).default("semua"),
    dari: tanggalIso,
    sampai: tanggalIso,
    pasienId: z
      .string()
      .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
      .nullable()
      .default(null),
    /** Baris terpilih (E6): id pasien untuk data pasien, id kunjungan untuk data riwayat. */
    ids: z
      .array(z.string().regex(UUID))
      .min(1)
      .max(BATAS_PILIHAN, `Pilih paling banyak ${BATAS_PILIHAN} baris`)
      .nullable()
      .default(null),
  })
  .superRefine((p, ctx) => {
    const dikenal = new Set(KOLOM_EKSPOR[p.data].map((x) => x.kode));
    if (p.kolom.some((x) => !dikenal.has(x)))
      ctx.addIssue({ code: "custom", path: ["kolom"], message: "Kolom tidak dikenal" });
    const daftar: readonly string[] = p.data === "pasien" ? STATUS_PASIEN : STATUS_RIWAYAT;
    if (p.status && !daftar.includes(p.status))
      ctx.addIssue({ code: "custom", path: ["status"], message: "Status tidak dikenal" });
    if (p.periode === "rentang" && !p.dari && !p.sampai)
      ctx.addIssue({ code: "custom", path: ["dari"], message: "Pilih tanggal awal atau akhir" });
    if (p.dari && p.sampai && p.dari > p.sampai)
      ctx.addIssue({ code: "custom", path: ["sampai"], message: "Tanggal akhir sebelum tanggal awal" });
    if (p.format === "pdf" && p.data === "pasien")
      ctx.addIssue({ code: "custom", path: ["format"], message: "Laporan PDF hanya untuk riwayat pemeriksaan" });
  });

export type PermintaanEkspor = z.output<typeof permintaanEksporSchema>;
export type PermintaanEksporInput = z.input<typeof permintaanEksporSchema>;

/**
 * Ekspor kolom sensitif untuk lebih dari satu pasien wajib dikonfirmasi dokter di dialog. Otorisasinya sesi
 * login dokter yang aktif; tidak ada kata sandi ulang.
 */
export function perluKonfirmasi(p: Pick<PermintaanEkspor, "data" | "kolom" | "pasienId">) {
  return !p.pasienId && adaSensitif(p.data, p.kolom);
}

export const BATAS_BARIS_EKSPOR = 200_000;

/**
 * Nama berkas tanpa nama pasien. Ekspor satu pasien memakai Nomor RM; periode yang dibatasi memakai
 * tanggal awal dan akhirnya, selain itu tanggal ekspor.
 */
export function namaBerkasEkspor(
  p: Pick<PermintaanEkspor, "data"> &
    Partial<Pick<PermintaanEkspor, "periode" | "dari" | "sampai" | "ids">> & { format?: FormatEkspor },
  tanggalIso: string,
  nomorRm?: string | null,
) {
  const aman = (s: string) => s.replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  const format = p.format ?? "xlsx";
  const ekstensi = FORMAT_EKSPOR[format].ekstensi;
  const awalan =
    format === "pdf" ? DATA_EKSPOR[p.data].berkas.replace(/^Riwayat-/, "Laporan-") : DATA_EKSPOR[p.data].berkas;
  const periode =
    p.data === "pasien" || !p.periode || p.ids?.length
      ? null
      : bagianNamaPeriode({ periode: p.periode, dari: p.dari ?? null, sampai: p.sampai ?? null }, tanggalIso);
  return `${awalan}${nomorRm ? `_${aman(nomorRm)}` : ""}_${periode ?? tanggalIso}.${ekstensi}`;
}
