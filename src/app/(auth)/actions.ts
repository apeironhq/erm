"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { gagal, type ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { buatKodePemulihan } from "@/lib/recovery-code";
import { kodePemulihanSchema, passwordBaruSchema, setupSchema } from "@/lib/schemas/auth";
import { bacaSesi, hapusCookieSesi, pasangCookieSesi } from "@/server/auth/session";
import { akhiriSesi, bukaKunci, masuk, pulihkanAkses, selesaikanSetup, sudahSetup } from "@/server/auth/service";
import { bacaLogo } from "@/server/logo";
import { aturLayarPasien } from "@/server/main-bridge";

export async function aksiSetup(_prev: ActionState, form: FormData): Promise<ActionState> {
  let token: string;
  try {
    if (await sudahSetup()) throw new DomainError("TIDAK_DIIZINKAN", "Aplikasi sudah memiliki akun dokter.");
    const input = setupSchema.parse(JSON.parse(String(form.get("data") ?? "{}")));
    const logo = await bacaLogo(form.get("logo"));
    ({ token } = await selesaikanSetup(input, logo));
  } catch (err) {
    return gagal(err);
  }
  await pasangCookieSesi(token);
  redirect("/dashboard");
}

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi"),
  password: z.string().min(1, "Kata sandi wajib diisi"),
});

export async function aksiMasuk(_prev: ActionState, form: FormData): Promise<ActionState> {
  let token: string;
  const username = String(form.get("username") ?? "");
  try {
    const v = loginSchema.parse({ username, password: form.get("password") ?? "" });
    ({ token } = await masuk(v.username, v.password));
  } catch (err) {
    return { ...gagal(err), data: { username } };
  }
  await pasangCookieSesi(token);
  redirect("/dashboard");
}

export async function aksiBukaKunci(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const s = await bacaSesi();
    if (s.status === "tidak-ada")
      throw new DomainError("TIDAK_DIIZINKAN", "Sesi sudah berakhir. Silakan masuk kembali.");
    if (s.status === "terkunci") {
      const password = String(form.get("password") ?? "");
      if (!password)
        throw new DomainError("VALIDASI", "Kata sandi wajib diisi.", { password: "Kata sandi wajib diisi" });
      await bukaKunci(s.id, password);
      await aturLayarPasien(false).catch(() => false);
    }
  } catch (err) {
    return gagal(err);
  }
  redirect("/dashboard");
}

export async function aksiKeluarDariKunci() {
  const s = await bacaSesi();
  if (s.status !== "tidak-ada") await akhiriSesi(s.id, "logout");
  await aturLayarPasien(false).catch(() => false);
  await hapusCookieSesi();
  redirect("/login");
}

const pulihSchema = z
  .object({
    username: z.string().trim().min(1, "Username wajib diisi"),
    kode: kodePemulihanSchema,
    password: passwordBaruSchema,
    konfirmasi: z.string(),
  })
  .refine((v) => v.password === v.konfirmasi, { path: ["konfirmasi"], message: "Konfirmasi kata sandi tidak sama" });

export async function aksiPulihkan(_prev: ActionState, form: FormData): Promise<ActionState> {
  const username = String(form.get("username") ?? "");
  try {
    const v = pulihSchema.parse({
      username,
      kode: form.get("kode") ?? "",
      password: form.get("password") ?? "",
      konfirmasi: form.get("konfirmasi") ?? "",
    });
    const kodeBaru = buatKodePemulihan();
    await pulihkanAkses(v.username, v.kode, v.password, kodeBaru);
    await hapusCookieSesi();
    return { ok: true, data: { kodeBaru } };
  } catch (err) {
    return { ...gagal(err), data: { username } };
  }
}
