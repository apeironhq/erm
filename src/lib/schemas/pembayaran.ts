import { z } from "zod";
import { formatRupiah, parseRupiah } from "../format";
import { JENIS_ITEM, METODE_BAYAR } from "../tagihan";
import { isTanggalValid } from "../time";

export const NOMINAL_MAKS = 999_999_999_999;
export const ITEM_MAKS = 100;

function rupiah(label: string) {
  return z
    .string()
    .trim()
    .min(1, `${label} wajib diisi`)
    .transform((v, ctx) => {
      const n = parseRupiah(v);
      if (n === null) {
        ctx.addIssue({ code: "custom", message: `${label} hanya berisi angka rupiah tanpa desimal` });
        return z.NEVER;
      }
      if (n > BigInt(NOMINAL_MAKS)) {
        ctx.addIssue({ code: "custom", message: `${label} terlalu besar` });
        return z.NEVER;
      }
      return Number(n);
    });
}

const teksOpsional = (maks: number) =>
  z
    .string()
    .max(maks, `Maksimal ${maks} karakter`)
    .transform((v) => (v.trim() === "" ? null : v.trim()));

export const itemTagihanSchema = z.object({
  jenis: z.enum(JENIS_ITEM),
  masterTindakanId: z.number().int().positive().nullable(),
  nama: z.string().trim().min(1, "Nama biaya wajib diisi").max(200, "Nama maksimal 200 karakter"),
  jumlah: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, "Jumlah 1 sampai 999")
    .transform(Number)
    .refine((n) => n >= 1, "Jumlah minimal 1"),
  tarif: rupiah("Tarif"),
});

export const pembayaranSchema = z
  .object({
    item: z.array(itemTagihanSchema).max(ITEM_MAKS, `Maksimal ${ITEM_MAKS} rincian`),
    potongan: z
      .object({
        jenis: z.enum(["NOMINAL", "PERSEN"]),
        nilai: z.string().trim(),
        alasan: z.string().trim().max(200, "Alasan maksimal 200 karakter"),
      })
      .nullable(),
    metode: z.enum(METODE_BAYAR, { error: "Pilih metode pembayaran" }),
    metodeKeterangan: teksOpsional(100),
    uangDiterima: rupiah("Nominal dibayar"),
    tanggalBayar: z.string().refine(isTanggalValid, "Tanggal bayar tidak valid"),
    catatan: teksOpsional(500),
  })
  .transform((d, ctx) => {
    let potongan: { jenis: "NOMINAL" | "PERSEN"; nilai: number; alasan: string } | null = null;
    if (d.potongan && d.potongan.nilai !== "") {
      const n = parseRupiah(d.potongan.nilai);
      const nilai = n === null ? NaN : Number(n);
      if (!Number.isFinite(nilai) || nilai < 1) {
        ctx.addIssue({ code: "custom", path: ["potongan", "nilai"], message: "Isi pengurangan lebih dari 0" });
      } else if (d.potongan.jenis === "PERSEN" && nilai > 100) {
        ctx.addIssue({ code: "custom", path: ["potongan", "nilai"], message: "Persentase maksimal 100" });
      } else if (nilai > NOMINAL_MAKS) {
        ctx.addIssue({ code: "custom", path: ["potongan", "nilai"], message: "Pengurangan terlalu besar" });
      }
      if (d.potongan.alasan.length < 3)
        ctx.addIssue({ code: "custom", path: ["potongan", "alasan"], message: "Alasan pengurangan wajib diisi" });
      potongan = { jenis: d.potongan.jenis, nilai, alasan: d.potongan.alasan };
    }
    // Batas per tarif saja belum cukup: 100 rincian × 999 × tarif maksimal melampaui bilangan bulat aman JavaScript,
    // sehingga total kehilangan presisi. Subtotal dihitung dengan BigInt dan dibatasi sama dengan nominal lain.
    const subtotal = d.item.reduce((n, i) => n + BigInt(i.jumlah) * BigInt(i.tarif), 0n);
    if (subtotal > BigInt(NOMINAL_MAKS))
      ctx.addIssue({
        code: "custom",
        path: ["item"],
        message: `Total rincian melebihi ${formatRupiah(NOMINAL_MAKS)}. Periksa jumlah dan tarif`,
      });
    if (d.metode === "LAINNYA" && !d.metodeKeterangan)
      ctx.addIssue({ code: "custom", path: ["metodeKeterangan"], message: "Sebutkan metode pembayarannya" });
    return { ...d, potongan };
  });

export type ItemTagihanInput = z.input<typeof itemTagihanSchema>;
export type PembayaranInput = z.input<typeof pembayaranSchema>;
export type PembayaranData = z.output<typeof pembayaranSchema>;

export const alasanSchema = z
  .string()
  .trim()
  .min(5, "Alasan minimal 5 karakter")
  .max(500, "Alasan maksimal 500 karakter");
