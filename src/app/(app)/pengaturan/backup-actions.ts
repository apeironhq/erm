"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { gagal, type ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { sesiAksi } from "@/server/auth/guard";
import { resetGagal, verifikasiPasswordDokter } from "@/server/auth/service";
import { catatAudit, verifikasiRantaiAudit } from "@/server/audit";
import { siapkanDampak, type DampakRestore } from "@/server/backup/restore";
import { jalankanBackup, simpanPengaturanBackup } from "@/server/backup/service";
import { db } from "@/server/db";
import { batalRestoreMain, infoBackup, keDomain, terapkanRestoreMain, type InfoBackupMain } from "@/server/main-bridge";

const pathWindows = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^[A-Za-z]:[\\/]/.test(v) || v.startsWith("\\\\"), "Lokasi harus berupa folder lengkap");

export async function aksiBackupSekarang(): Promise<ActionState & { lokasi?: string }> {
  try {
    await sesiAksi();
    const h = await jalankanBackup("MANUAL");
    revalidatePath("/pengaturan");
    return { ok: true, lokasi: h.lokasi };
  } catch (err) {
    revalidatePath("/pengaturan");
    return gagal(err);
  }
}

export async function aksiInfoLokasi(folder: string | null): Promise<ActionState & { info?: InfoBackupMain }> {
  try {
    await sesiAksi();
    const f = folder === null ? null : pathWindows.parse(folder);
    return { ok: true, info: await infoBackup(f).catch(keDomain) };
  } catch (err) {
    return gagal(err);
  }
}

const pengaturanSchema = z.object({
  lokasi: pathWindows.nullable(),
  otomatis: z.boolean(),
  retensiHarian: z.coerce.number().int().min(1, "Minimal 1").max(365, "Maksimal 365"),
  retensiMingguan: z.coerce.number().int().min(0, "Minimal 0").max(104, "Maksimal 104"),
});

export async function aksiSimpanPengaturanBackup(input: z.input<typeof pengaturanSchema>): Promise<ActionState> {
  try {
    await sesiAksi();
    await simpanPengaturanBackup(pengaturanSchema.parse(input));
    revalidatePath("/pengaturan");
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiSiapkanRestore(
  berkas: string,
  sandi: string | null,
): Promise<ActionState & { dampak?: DampakRestore }> {
  try {
    await sesiAksi();
    return { ok: true, dampak: await siapkanDampak(berkas, sandi, true) };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiBatalRestore(): Promise<ActionState> {
  try {
    await sesiAksi();
    await batalRestoreMain().catch(keDomain);
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiTerapkanRestore(password: string, konfirmasi: string): Promise<ActionState> {
  try {
    await sesiAksi();
    if (konfirmasi.trim() !== "PULIHKAN")
      throw new DomainError("VALIDASI", "Ketik PULIHKAN untuk melanjutkan.", { konfirmasi: "Ketik PULIHKAN" });
    await verifikasiPasswordDokter(password, "restore.autentikasi_gagal");
    await db.$transaction((tx) => resetGagal(tx));
    await catatAudit({ aksi: "restore.mulai", entitas: "database" });
    await terapkanRestoreMain(true).catch(keDomain);
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiVerifikasiAudit(): Promise<
  ActionState & { hasil?: { utuh: boolean; jumlah: number; rusakDiSeq?: string } }
> {
  try {
    await sesiAksi();
    const hasil = await verifikasiRantaiAudit();
    await catatAudit({ aksi: "audit.verifikasi", entitas: "audit_log", ringkasan: hasil });
    return { ok: true, hasil };
  } catch (err) {
    return gagal(err);
  }
}
