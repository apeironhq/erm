"use server";

import { revalidatePath } from "next/cache";
import { gagal, type ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { sesiAksi } from "@/server/auth/guard";
import { cabutPengesahanTemplateConsent, sahkanTemplateConsent } from "@/server/consent/template";

function teks(form: FormData, nama: string) {
  const v = form.get(nama);
  return typeof v === "string" ? v : "";
}

export async function aksiSahkanTemplateConsent(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    await sesiAksi();
    const oleh = teks(form, "oleh").trim().replace(/\s+/g, " ");
    const fields: Record<string, string> = {};
    if (oleh.length < 3) fields.oleh = "Isi nama penanggung jawab yang mengesahkan";
    else if (oleh.length > 120) fields.oleh = "Maksimal 120 karakter";
    if (form.get("tinjau") !== "on") fields.tinjau = "Centang bila isi formulir sudah ditinjau";
    if (!teks(form, "password")) fields.password = "Wajib diisi";
    if (Object.keys(fields).length) throw new DomainError("VALIDASI", "Periksa kembali isian yang ditandai.", fields);
    await sahkanTemplateConsent(oleh, teks(form, "password"));
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiCabutTemplateConsent(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    await sesiAksi();
    if (!teks(form, "password")) throw new DomainError("VALIDASI", "Masukkan kata sandi.", { password: "Wajib diisi" });
    await cabutPengesahanTemplateConsent(teks(form, "password"));
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}
