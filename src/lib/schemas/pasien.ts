import { z } from "zod";
import { isTanggalValid } from "../time";
import { nikOpsional, teksOpsional, teksWajib } from "../validation";

export const STATUS_INFO = ["BELUM_DIKETAHUI", "TIDAK_ADA_DILAPORKAN", "ADA"] as const;
export type StatusInfo = (typeof STATUS_INFO)[number];

export const LABEL_STATUS_INFO: Record<StatusInfo, string> = {
  BELUM_DIKETAHUI: "Belum diketahui",
  TIDAK_ADA_DILAPORKAN: "Tidak ada yang dilaporkan",
  ADA: "Ada",
};

export const JENIS_KELAMIN = { L: "Laki-laki", P: "Perempuan" } as const;
export const AGAMA = ["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu", "Kepercayaan", "Lainnya"] as const;
export const STATUS_PERNIKAHAN = ["Belum kawin", "Kawin", "Cerai hidup", "Cerai mati"] as const;

const pilihanOpsional = <T extends readonly string[]>(daftar: T, label: string) =>
  z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .refine((v) => v === null || (daftar as readonly string[]).includes(v), `${label} tidak dikenal`);

export const pasienSchema = z
  .object({
    nama: teksWajib("Nama", 150),
    nomorRmManual: z
      .string()
      .trim()
      .toUpperCase()
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .refine(
        (v) => v === null || /^[A-Z0-9./-]{1,30}$/.test(v),
        "Nomor RM hanya huruf, angka, titik, garis miring, atau tanda hubung",
      ),
    nik: nikOpsional,
    tempatLahir: teksOpsional(100),
    tanggalLahir: z.string().refine(isTanggalValid, "Tanggal lahir wajib diisi dengan tanggal yang valid"),
    jenisKelamin: pilihanOpsional(Object.keys(JENIS_KELAMIN) as unknown as readonly string[], "Jenis kelamin"),
    alamat: teksOpsional(500),
    agama: pilihanOpsional(AGAMA, "Agama"),
    pekerjaan: teksOpsional(100),
    statusPernikahan: pilihanOpsional(STATUS_PERNIKAHAN, "Status"),
    kontak: teksOpsional(60),
    jenisPasienId: z.coerce.number().int().positive("Pilih jenis pasien"),
    riwayatPenyakitStatus: z.enum(STATUS_INFO),
    riwayatPenyakit: teksOpsional(2000),
    alergiStatus: z.enum(STATUS_INFO),
    alergi: teksOpsional(1000),
  })
  .superRefine((v, ctx) => {
    if (v.riwayatPenyakitStatus === "ADA" && !v.riwayatPenyakit) {
      ctx.addIssue({ code: "custom", path: ["riwayatPenyakit"], message: "Isi riwayat penyakit yang dilaporkan" });
    }
    if (v.alergiStatus === "ADA" && !v.alergi) {
      ctx.addIssue({ code: "custom", path: ["alergi"], message: "Isi alergi yang dilaporkan" });
    }
  });

export type PasienInput = z.input<typeof pasienSchema>;
export type PasienData = z.output<typeof pasienSchema>;

export function samarkanNik(nik: string | null) {
  if (!nik) return "—";
  return `•••• •••• •••• ${nik.slice(-4)}`;
}
