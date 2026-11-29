"use server";

import { gagal, type ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { sudahSetup } from "@/server/auth/service";
import { batalRestoreMain, keDomain, terapkanRestoreMain } from "@/server/main-bridge";
import { siapkanDampak, type DampakRestore } from "@/server/backup/restore";

async function wajibBelumSetup() {
  if (await sudahSetup())
    throw new DomainError("TIDAK_DIIZINKAN", "Instalasi ini sudah disiapkan. Pulihkan dari Pengaturan.");
}

export async function aksiSiapkanRestoreAwal(
  berkas: string,
  sandi: string | null,
): Promise<ActionState & { dampak?: DampakRestore }> {
  try {
    await wajibBelumSetup();
    if (!sandi) throw new DomainError("VALIDASI", "Masukkan kata sandi backup.", { sandiBackup: "Wajib diisi" });
    return { ok: true, dampak: await siapkanDampak(berkas, sandi, false) };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiBatalRestoreAwal(): Promise<ActionState> {
  try {
    await wajibBelumSetup();
    await batalRestoreMain().catch(keDomain);
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiTerapkanRestoreAwal(konfirmasi: string): Promise<ActionState> {
  try {
    await wajibBelumSetup();
    if (konfirmasi.trim() !== "PULIHKAN")
      throw new DomainError("VALIDASI", "Ketik PULIHKAN untuk melanjutkan.", { konfirmasi: "Ketik PULIHKAN" });
    await terapkanRestoreMain(false).catch(keDomain);
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}
