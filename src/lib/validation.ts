import { z } from "zod";
import { isTanggalValid } from "./time";

export const teksWajib = (label: string, max = 200) =>
  z.string().trim().min(1, `${label} wajib diisi`).max(max, `${label} maksimal ${max} karakter`);

export const teksOpsional = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max, `Maksimal ${max} karakter`)
    .transform((v) => (v === "" ? null : v))
    .nullable();

export const nikOpsional = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .refine((v) => v === null || /^\d{16}$/.test(v), "NIK harus 16 digit angka");

export const tanggalIso = (label: string) => z.string().refine((v) => isTanggalValid(v), `${label} tidak valid`);

export const bilanganBulatPositif = (label: string) =>
  z.coerce.number().int(`${label} harus bilangan bulat`).positive(`${label} minimal 1`);

export function kesalahanField(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}
