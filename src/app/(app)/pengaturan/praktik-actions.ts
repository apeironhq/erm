"use server";

import { revalidatePath } from "next/cache";
import { gagal, type ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { sesiAksi } from "@/server/auth/guard";
import { resetGagal, verifikasiPasswordDokter } from "@/server/auth/service";
import { catatAudit } from "@/server/audit";
import { db } from "@/server/db";
import { keDomain, mulaiPraktikBaruMain } from "@/server/main-bridge";

export async function aksiMulaiPraktikBaru(
  password: string,
  sandiBackup: string,
  namaPraktik: string,
  konfirmasi: string,
): Promise<ActionState> {
  try {
    await sesiAksi();
    if (konfirmasi.trim() !== "MULAI PRAKTIK BARU")
      throw new DomainError("VALIDASI", "Ketik MULAI PRAKTIK BARU untuk melanjutkan.", {
        konfirmasi: "Ketik MULAI PRAKTIK BARU",
      });
    await verifikasiPasswordDokter(password, "praktik.autentikasi_gagal");
    await db.$transaction((tx) => resetGagal(tx));
    const profil = await db.profilPraktik.findUniqueOrThrow({ where: { id: 1 }, select: { namaPraktik: true } });
    if (namaPraktik.trim() !== profil.namaPraktik)
      throw new DomainError("VALIDASI", "Nama praktik tidak sama dengan nama di profil.", {
        namaPraktik: "Nama praktik tidak sama",
      });
    if (!sandiBackup) throw new DomainError("VALIDASI", "Masukkan kata sandi backup.", { sandiBackup: "Wajib diisi" });
    // Dicatat di database lama sebelum diarsipkan, sehingga arsip memuat jejak peralihan ini.
    await catatAudit({ aksi: "praktik.mulai", entitas: "profil_praktik", entitasId: "1" });
    await mulaiPraktikBaruMain(sandiBackup).catch(keDomain);
    revalidatePath("/pengaturan");
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}
