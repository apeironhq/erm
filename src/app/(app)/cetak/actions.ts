"use server";

import { isIdDokumen, isJenisDokumen } from "@/lib/dokumen";
import { wajibAktif } from "@/server/auth/guard";
import { catatDokumen, type AksiDokumen } from "@/server/dokumen";

const AKSI: AksiDokumen[] = ["pratinjau", "cetak", "pdf"];

export async function aksiCatatDokumen(jenis: string, id: string, aksi: AksiDokumen, versi: number | null) {
  await wajibAktif();
  if (!isJenisDokumen(jenis) || !isIdDokumen(id) || !AKSI.includes(aksi)) return { ok: false };
  await catatDokumen(jenis, id, aksi, versi && Number.isInteger(versi) ? versi : null);
  return { ok: true };
}
