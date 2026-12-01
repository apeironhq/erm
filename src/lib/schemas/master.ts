import { z } from "zod";
import { parseRupiah } from "../format";
import { NOMINAL_MAKS } from "./pembayaran";

const nama = (label: string, max = 200) =>
  z.string().trim().min(1, `${label} wajib diisi`).max(max, `${label} maksimal ${max} karakter`);

export const masterTindakanSchema = z.object({
  nama: nama("Nama tindakan"),
  kodeIcd9cm: z
    .string()
    .trim()
    .max(20, "Kode maksimal 20 karakter")
    .transform((v) => (v === "" ? null : v.toUpperCase()))
    .refine((v) => v === null || /^[A-Z0-9][A-Z0-9.-]*$/.test(v), "Kode hanya huruf, angka, titik, atau tanda hubung"),
  memerlukanConsent: z.boolean({ error: "Tentukan apakah tindakan memerlukan consent" }),
  tarif: z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      const n = parseRupiah(v);
      if (n === null || n > BigInt(NOMINAL_MAKS)) {
        ctx.addIssue({ code: "custom", message: "Tarif hanya berisi angka rupiah tanpa desimal" });
        return z.NEVER;
      }
      return n;
    }),
  aktif: z.boolean(),
});

export type MasterTindakanInput = z.input<typeof masterTindakanSchema>;

export const SIMBOL_PERMUKAAN = ["isi", "arsir", "titik", "kotak"] as const;
export const SIMBOL_GIGI = ["silang", "lingkaran", "segitiga"] as const;
export const WARNA_KONDISI = ["merah", "biru", "hijau", "kuning", "netral"] as const;

export const LABEL_SIMBOL: Record<string, string> = {
  isi: "Isi penuh",
  arsir: "Arsir",
  titik: "Titik",
  kotak: "Kotak",
  silang: "Silang",
  lingkaran: "Lingkaran",
  segitiga: "Segitiga",
};

export const LABEL_WARNA: Record<string, string> = {
  merah: "Merah",
  biru: "Biru",
  hijau: "Hijau",
  kuning: "Kuning",
  netral: "Netral",
};

export const kondisiBaruSchema = z
  .object({
    kode: z
      .string()
      .trim()
      .min(1, "Kode wajib diisi")
      .max(20, "Kode maksimal 20 karakter")
      .transform((v) => v.toUpperCase())
      .refine((v) => /^[A-Z0-9][A-Z0-9.-]*$/.test(v), "Kode hanya huruf, angka, titik, atau tanda hubung"),
    nama: nama("Nama kondisi"),
    cakupan: z.enum(["GIGI", "PERMUKAAN"], { error: "Pilih cakupan" }),
    simbol: z.string().min(1, "Pilih simbol"),
    warna: z.enum(WARNA_KONDISI, { error: "Pilih warna" }),
    singkatan: z.string().trim().min(1, "Singkatan wajib diisi").max(4, "Singkatan maksimal 4 karakter"),
  })
  .superRefine((v, ctx) => {
    const boleh: readonly string[] = v.cakupan === "PERMUKAAN" ? SIMBOL_PERMUKAAN : SIMBOL_GIGI;
    if (!boleh.includes(v.simbol))
      ctx.addIssue({ code: "custom", path: ["simbol"], message: "Simbol tidak sesuai dengan cakupan" });
  });

export type KondisiBaruInput = z.input<typeof kondisiBaruSchema>;

export const kondisiUbahSchema = z.object({ nama: nama("Nama kondisi"), aktif: z.boolean() });

export const jenisPasienSchema = z.object({ nama: nama("Nama jenis pasien", 100), aktif: z.boolean() });

export const sumberIcdSchema = z.object({
  nama: nama("Nama sumber", 120),
  versi: nama("Versi", 60),
});
