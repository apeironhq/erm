import { z } from "zod";
import { isTanggalValid } from "../time";

const teksPanjang = (max: number) =>
  z
    .string()
    .max(max, `Maksimal ${max} karakter`)
    .transform((v) => (v.trim() === "" ? null : v));

export const diagnosisSchema = z.object({
  icdId: z.number().int().positive(),
  peran: z.enum(["UTAMA", "SEKUNDER"]),
});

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
  })
  .superRefine((v, ctx) => {
    const ids = v.diagnosis.map((d) => d.icdId);
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({ code: "custom", path: ["diagnosis"], message: "Diagnosis yang sama dipilih lebih dari sekali" });
    if (v.diagnosis.filter((d) => d.peran === "UTAMA").length > 1) {
      ctx.addIssue({ code: "custom", path: ["diagnosis"], message: "Hanya satu diagnosis utama" });
    }
  });

export type DrafInput = z.input<typeof drafSchema>;
export type DrafData = z.output<typeof drafSchema>;

export const STATUS_PEMERIKSAAN = { DRAF: "Draf", FINAL: "Final", BATAL: "Batal" } as const;
export type StatusPemeriksaan = keyof typeof STATUS_PEMERIKSAAN;

export const PERIODE = {
  hari: "Hari ini",
  minggu: "7 hari terakhir",
  bulan: "30 hari terakhir",
  semua: "Semua waktu",
} as const;
export type Periode = keyof typeof PERIODE;
