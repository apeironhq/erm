"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { gagal, type ActionState } from "@/lib/action-state";
import { sesiAksi } from "@/server/auth/guard";
import { kirimUlang, prosesOutbox, simpanKonfigurasi, tesKoneksi } from "@/server/satusehat/service";

const idTeks = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} wajib diisi`)
    .max(100, "Terlalu panjang")
    .regex(/^[A-Za-z0-9._-]+$/, "Hanya huruf, angka, titik, garis bawah, atau tanda hubung");

const konfigurasiSchema = z.object({
  organizationId: idTeks("Organization ID"),
  lokasiId: idTeks("Location ID"),
  practitionerIhs: idTeks("IHS number dokter"),
  clientId: z.string().trim().min(1, "Client ID wajib diisi").max(200, "Terlalu panjang"),
  clientSecret: z
    .string()
    .max(500, "Terlalu panjang")
    .transform((v) => (v.trim() ? v.trim() : null)),
});

export async function aksiSimpanSatusehat(input: z.input<typeof konfigurasiSchema>): Promise<ActionState> {
  try {
    await sesiAksi();
    await simpanKonfigurasi(konfigurasiSchema.parse(input));
    revalidatePath("/pengaturan");
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiTesSatusehat(): Promise<ActionState & { pesan?: string }> {
  try {
    await sesiAksi();
    const r = await tesKoneksi();
    revalidatePath("/pengaturan");
    return r.ok ? { ok: true, pesan: r.pesan } : { error: r.pesan };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiKirimSatusehat(): Promise<ActionState & { diproses?: number }> {
  try {
    await sesiAksi();
    const r = await prosesOutbox();
    revalidatePath("/pengaturan");
    return { ok: true, diproses: r.diproses };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiKirimUlangSatusehat(pemeriksaanId: string): Promise<ActionState> {
  try {
    await sesiAksi();
    await kirimUlang(z.uuid().parse(pemeriksaanId));
    await prosesOutbox();
    revalidatePath("/pengaturan");
    revalidatePath(`/riwayat/${pemeriksaanId}`);
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}
