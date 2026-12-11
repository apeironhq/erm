import { z } from "zod";
import { isFdiValid } from "../odontogram";
import { isTanggalValid } from "../time";

const teksPanjang = (max: number) =>
  z
    .string()
    .max(max, `Maksimal ${max} karakter`)
    .transform((v) => (v.trim() === "" ? null : v));

/** Kode diagnosis yang ditulis dokter: huruf, angka, titik, atau tanda hubung. */
export const POLA_KODE_DIAGNOSIS = /^[A-Z0-9][A-Z0-9.-]*$/;

export const diagnosisSchema = z
  .object({
    /** Diagnosis dari daftar referensi. Null bila dokter menulis diagnosis manual. */
    icdId: z.number().int().positive().nullable(),
    /** Hanya untuk diagnosis manual; diagnosis dari daftar memakai kode referensi. */
    kode: z
      .string()
      .trim()
      .max(20, "Kode maksimal 20 karakter")
      .optional()
      .transform((v) => (v ? v.toUpperCase() : null))
      .refine((v) => v === null || POLA_KODE_DIAGNOSIS.test(v), "Kode hanya huruf, angka, titik, atau tanda hubung"),
    /** Hanya untuk diagnosis manual. */
    nama: z
      .string()
      .trim()
      .max(300, "Nama diagnosis maksimal 300 karakter")
      .optional()
      .transform((v) => v || null),
    peran: z.enum(["UTAMA", "SEKUNDER"]),
  })
  .superRefine((d, ctx) => {
    if (d.icdId === null && !d.nama)
      ctx.addIssue({ code: "custom", path: ["nama"], message: "Nama diagnosis wajib diisi" });
  });

/** Kunci untuk mendeteksi diagnosis ganda: id referensi, atau kode/nama untuk diagnosis manual. */
export function kunciDiagnosis(d: { icdId: number | null; kode: string | null; nama: string | null }) {
  if (d.icdId !== null) return `ref:${d.icdId}`;
  return d.kode ? `kode:${d.kode}` : `nama:${(d.nama ?? "").toLocaleLowerCase("id-ID").replace(/s+/g, " ")}`;
}

export const tindakanSchema = z.object({
  /** Kunci tetap tindakan; dibuat server bila kosong atau tidak valid. */
  kunci: z.string().optional(),
  masterTindakanId: z.number().int().positive().nullable(),
  nama: z.string().trim().min(1, "Nama tindakan wajib diisi").max(200, "Maksimal 200 karakter"),
  jumlah: z
    .string()
    .trim()
    .min(1, "Jumlah wajib diisi")
    .regex(/^[0-9]+$/, "Jumlah harus bilangan bulat")
    .transform(Number)
    .refine((n) => n >= 1, "Jumlah minimal 1")
    .refine((n) => n <= 999, "Jumlah maksimal 999"),
  gigiFdi: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && isFdiValid(v)), "Nomor gigi FDI tidak valid"),
  memerlukanConsent: z.boolean().nullable(),
});

export type TindakanInput = z.input<typeof tindakanSchema>;

export const tindakLanjutSchema = z
  .object({
    tidakAda: z.boolean(),
    instruksi: teksPanjang(4000),
    tanggalKontrol: z
      .string()
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .refine((v) => v === null || isTanggalValid(v), "Tanggal kontrol tidak valid"),
  })
  .transform((v) => (v.tidakAda ? { tidakAda: true, instruksi: null, tanggalKontrol: null } : v));

export const drafSchema = z
  .object({
    waktuKunjungan: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Waktu kunjungan tidak valid"),
    subjektif: teksPanjang(10000),
    objektif: teksPanjang(10000),
    rencanaPerawatan: teksPanjang(10000),
    riwayatDikonfirmasi: z.boolean(),
    diagnosis: z.array(diagnosisSchema).max(20, "Maksimal 20 diagnosis"),
    tindakLanjut: tindakLanjutSchema,
    tindakan: z.array(tindakanSchema).max(50, "Maksimal 50 tindakan"),
  })
  .superRefine((v, ctx) => {
    const kunci = v.diagnosis.map(kunciDiagnosis);
    if (new Set(kunci).size !== kunci.length)
      ctx.addIssue({ code: "custom", path: ["diagnosis"], message: "Diagnosis yang sama dipilih lebih dari sekali" });
    if (v.diagnosis.filter((d) => d.peran === "UTAMA").length > 1) {
      ctx.addIssue({ code: "custom", path: ["diagnosis"], message: "Hanya satu diagnosis utama" });
    }
    // Dibandingkan dengan tanggal UTC kunjungan: untuk zona Indonesia (UTC+7 s.d. +9) tanggal itu tidak pernah
    // lebih lambat dari tanggal lokal, jadi kontrol pada hari kunjungan tidak pernah ditolak.
    const kontrol = v.tindakLanjut.tanggalKontrol;
    const kunjungan = Date.parse(v.waktuKunjungan);
    if (kontrol && !Number.isNaN(kunjungan) && kontrol < new Date(kunjungan).toISOString().slice(0, 10)) {
      ctx.addIssue({
        code: "custom",
        path: ["tindakLanjut", "tanggalKontrol"],
        message: "Tanggal kontrol tidak boleh sebelum tanggal kunjungan",
      });
    }
  });

export type DrafInput = z.input<typeof drafSchema>;
export type DrafData = z.output<typeof drafSchema>;

export const STATUS_PEMERIKSAAN = { DRAF: "Draf", FINAL: "Final", BATAL: "Batal" } as const;
export type StatusPemeriksaan = keyof typeof STATUS_PEMERIKSAAN;

export { PERIODE, type Periode } from "../periode";
