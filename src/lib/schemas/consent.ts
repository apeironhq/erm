import { z } from "zod";

const teks = (max: number) =>
  z
    .string()
    .max(max, `Maksimal ${max} karakter`)
    .transform((v) => (v.trim() === "" ? null : v.trim()));

export const drafConsentSchema = z.object({
  tindakan: z
    .array(z.string().trim().min(1, "Nama tindakan wajib diisi").max(200, "Maksimal 200 karakter"))
    .max(20, "Maksimal 20 tindakan")
    .refine((v) => new Set(v.map((x) => x.toLowerCase())).size === v.length, "Tindakan tidak boleh ganda"),
  /** Kunci tindakan kunjungan yang dicakup consent ini (B-01). */
  tautan: z
    .array(z.uuid("Tindakan terkait tidak valid"))
    .max(50, "Maksimal 50 tindakan")
    .refine((v) => new Set(v).size === v.length, "Tindakan tidak boleh ganda")
    .default([]),
  indikasi: teks(4000),
  manfaat: teks(4000),
  risiko: teks(4000),
  alternatif: teks(4000),
  pemberiHubungan: z.enum(["PASIEN", "WALI"]).nullable(),
  pemberiNama: teks(200),
  waliKeterangan: teks(200),
  metodeBukti: z.enum(["TANDA_TANGAN_LAYAR", "FORMULIR_KERTAS", "LAINNYA"]).nullable(),
  buktiKeterangan: teks(500),
});

export type DrafConsentInput = z.input<typeof drafConsentSchema>;
export type DrafConsent = z.output<typeof drafConsentSchema>;

export const keputusanSchema = z.object({
  keputusan: z.enum(["SETUJU", "MENOLAK", "DITARIK", "TIDAK_DIPERLUKAN"], {
    error: "Pilih keputusan",
  }),
  alasan: teks(2000),
});

const titik = z.tuple([z.number().finite(), z.number().finite(), z.number().finite().nonnegative()]);

export const tandaTanganSchema = z.object({
  png: z
    .string()
    .startsWith("data:image/png;base64,", "Format tanda tangan tidak valid")
    .max(700_000, "Tanda tangan terlalu besar"),
  strokes: z
    .array(z.array(titik).min(1).max(4000))
    .min(1, "Tanda tangan belum diisi")
    .max(400, "Tanda tangan terlalu rumit")
    .refine((s) => s.reduce((n, x) => n + x.length, 0) <= 20_000, "Tanda tangan terlalu rumit"),
  lebar: z.number().int().min(240).max(2000),
  tinggi: z.number().int().min(120).max(1000),
});

export type TandaTanganInput = z.input<typeof tandaTanganSchema>;
