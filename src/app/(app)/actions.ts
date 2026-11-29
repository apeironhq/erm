"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { gagal, type ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { buatKodePemulihan } from "@/lib/recovery-code";
import { IDLE_PILIHAN, passwordBaruSchema, praktikSchema, profilDokterSchema } from "@/lib/schemas/auth";
import { sesiAksi } from "@/server/auth/guard";
import { akhiriSesi, gantiKodePemulihan, gantiPassword, kunciSesi, ubahIdle } from "@/server/auth/service";
import { bacaSesi, hapusCookieSesi } from "@/server/auth/session";
import { bacaLogo } from "@/server/logo";
import { ubahProfil } from "@/server/profil";

export async function aksiKunci(alasan: "manual" | "idle") {
  const s = await bacaSesi();
  if (s.status === "aktif") await kunciSesi(s.id, alasan === "idle" ? "idle" : "manual");
  redirect(s.status === "tidak-ada" ? "/login" : "/terkunci");
}

export async function aksiKeluar() {
  const s = await bacaSesi();
  if (s.status === "aktif" && s.modePasien) return;
  if (s.status !== "tidak-ada") await akhiriSesi(s.id, "logout");
  await hapusCookieSesi();
  redirect("/login");
}

const profilSchema = profilDokterSchema.and(praktikSchema);

export async function aksiUbahProfil(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    await sesiAksi();
    const input = profilSchema.parse({
      namaDokter: form.get("namaDokter") ?? "",
      str: form.get("str") ?? "",
      sip: form.get("sip") ?? "",
      namaPraktik: form.get("namaPraktik") ?? "",
      alamatPraktik: form.get("alamatPraktik") ?? "",
      teleponPraktik: form.get("teleponPraktik") ?? "",
      zonaWaktu: form.get("zonaWaktu") ?? "",
    });
    const logo = form.get("hapusLogo") === "1" ? "hapus" : await bacaLogo(form.get("logo"));
    await ubahProfil(input, logo);
  } catch (err) {
    return gagal(err);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

const gantiPasswordSchema = z
  .object({
    passwordLama: z.string().min(1, "Kata sandi saat ini wajib diisi"),
    passwordBaru: passwordBaruSchema,
    konfirmasi: z.string(),
  })
  .refine((v) => v.passwordBaru === v.konfirmasi, {
    path: ["konfirmasi"],
    message: "Konfirmasi kata sandi tidak sama",
  });

export async function aksiGantiPassword(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const s = await sesiAksi();
    const v = gantiPasswordSchema.parse({
      passwordLama: form.get("passwordLama") ?? "",
      passwordBaru: form.get("passwordBaru") ?? "",
      konfirmasi: form.get("konfirmasi") ?? "",
    });
    await gantiPassword(s.id, v.passwordLama, v.passwordBaru);
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiGantiKodePemulihan(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    await sesiAksi();
    const password = String(form.get("passwordLama") ?? "");
    if (!password)
      throw new DomainError("VALIDASI", "Kata sandi wajib diisi.", { passwordLama: "Kata sandi saat ini wajib diisi" });
    const kode = buatKodePemulihan();
    await gantiKodePemulihan(password, kode);
    return { ok: true, data: { kode } };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiUbahIdle(menit: number): Promise<ActionState> {
  try {
    await sesiAksi();
    if (!IDLE_PILIHAN.includes(menit as (typeof IDLE_PILIHAN)[number]))
      throw new DomainError("VALIDASI", "Pilihan durasi tidak dikenal.");
    await ubahIdle(menit);
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}
