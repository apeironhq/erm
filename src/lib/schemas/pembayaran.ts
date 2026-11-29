import { z } from "zod";
import { parseRupiah } from "../format";
import { isTanggalValid } from "../time";

export const NOMINAL_MAKS = 999_999_999_999;

export const pembayaranSchema = z.object({
  nominal: z
    .string()
    .trim()
    .min(1, "Nominal wajib diisi")
    .transform((v, ctx) => {
      const n = parseRupiah(v);
      if (n === null) {
        ctx.addIssue({ code: "custom", message: "Nominal hanya berisi angka rupiah tanpa desimal" });
        return z.NEVER;
      }
      if (n > BigInt(NOMINAL_MAKS)) {
        ctx.addIssue({ code: "custom", message: "Nominal terlalu besar" });
        return z.NEVER;
      }
      return Number(n);
    }),
  tanggalBayar: z.string().refine(isTanggalValid, "Tanggal bayar tidak valid"),
  catatan: z
    .string()
    .max(500, "Maksimal 500 karakter")
    .transform((v) => (v.trim() === "" ? null : v.trim())),
});

export type PembayaranInput = z.input<typeof pembayaranSchema>;
export type PembayaranData = z.output<typeof pembayaranSchema>;

export const alasanSchema = z
  .string()
  .trim()
  .min(5, "Alasan minimal 5 karakter")
  .max(500, "Alasan maksimal 500 karakter");
