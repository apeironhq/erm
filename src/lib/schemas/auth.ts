import { z } from "zod";
import { kodePemulihanValid, normalisasiKodePemulihan } from "../recovery-code";
import { isZonaPraktik } from "../time";
import { teksOpsional, teksWajib } from "../validation";

export const PASSWORD_MIN = 10;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,32}$/, "Username 3–32 karakter: huruf kecil, angka, titik, garis bawah, atau tanda hubung");

export const passwordBaruSchema = z
  .string()
  .min(PASSWORD_MIN, `Kata sandi minimal ${PASSWORD_MIN} karakter`)
  .max(128, "Kata sandi maksimal 128 karakter");

export const kodePemulihanSchema = z
  .string()
  .refine(kodePemulihanValid, "Kode pemulihan tidak valid")
  .transform(normalisasiKodePemulihan);

export const profilDokterSchema = z.object({
  namaDokter: teksWajib("Nama lengkap dokter", 120),
  str: teksOpsional(40),
  sip: teksOpsional(60),
});

export const praktikSchema = z.object({
  namaPraktik: teksWajib("Nama tempat praktik", 120),
  alamatPraktik: teksWajib("Alamat praktik", 300),
  teleponPraktik: teksOpsional(30).refine(
    (v) => v === null || /^[0-9+()\s-]{6,30}$/.test(v),
    "Nomor telepon tidak valid",
  ),
  zonaWaktu: z.string().refine(isZonaPraktik, "Pilih zona waktu praktik"),
});

export const formatRmSchema = z.object({
  prefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9./-]{0,10}$/, "Prefix maksimal 10 karakter: huruf, angka, titik, garis miring, atau tanda hubung"),
  panjangAngka: z.coerce.number().int().min(3, "Minimal 3 digit").max(10, "Maksimal 10 digit"),
  nomorAwal: z.coerce.number().int("Harus bilangan bulat").min(1, "Minimal 1").max(999_999_999, "Terlalu besar"),
});

export const akunSchema = z
  .object({
    username: usernameSchema,
    password: passwordBaruSchema,
    konfirmasi: z.string(),
  })
  .refine((v) => v.password === v.konfirmasi, { path: ["konfirmasi"], message: "Konfirmasi kata sandi tidak sama" });

export const backupSchema = z
  .object({
    password: passwordBaruSchema,
    konfirmasi: z.string(),
  })
  .refine((v) => v.password === v.konfirmasi, { path: ["konfirmasi"], message: "Konfirmasi kata sandi tidak sama" });

export const setupSchema = z
  .object({
    profil: profilDokterSchema,
    praktik: praktikSchema,
    formatRm: formatRmSchema,
    akun: akunSchema,
    backup: backupSchema,
    kodePemulihan: kodePemulihanSchema,
  })
  .refine((v) => v.akun.password !== v.backup.password, {
    path: ["backup", "password"],
    message: "Kata sandi backup harus berbeda dari kata sandi login",
  })
  .refine((v) => v.formatRm.nomorAwal < 10 ** v.formatRm.panjangAngka, {
    path: ["formatRm", "nomorAwal"],
    message: "Nomor awal melebihi panjang angka",
  });

export type SetupInput = z.input<typeof setupSchema>;
export type SetupData = z.output<typeof setupSchema>;

export function contohNomorRm(prefix: string, panjang: number, nomor: number) {
  return `${prefix.toUpperCase()}${String(nomor).padStart(panjang, "0")}`;
}

export const IDLE_PILIHAN = [5, 10, 15, 30] as const;
