import "server-only";
import { statusTemplateConsent, VERSI_TEMPLATE_CONSENT, type StatusTemplateConsent } from "@/lib/consent";
import { DomainError } from "@/lib/errors";
import { tulisAudit } from "../audit";
import { resetGagal, verifikasiPasswordDokter } from "../auth/service";
import { db } from "../db";

/** Status pengesahan isi formulir consent; "BELUM" bila profil praktik belum ada. */
export async function pengesahanTemplateConsent(): Promise<StatusTemplateConsent> {
  const p = await db.profilPraktik.findUnique({
    where: { id: 1 },
    select: { consentDisahkanOleh: true, consentDisahkanAt: true, consentDisahkanVersi: true },
  });
  return p ? statusTemplateConsent(p) : { status: "BELUM" };
}

/** Mencatat bahwa isi formulir consent versi saat ini telah ditinjau dan disahkan penanggung jawab klinik. */
export async function sahkanTemplateConsent(oleh: string, password: string) {
  await verifikasiPasswordDokter(password, "consent.template_autentikasi_gagal");
  await db.$transaction(async (tx) => {
    await resetGagal(tx);
    await tx.profilPraktik.update({
      where: { id: 1 },
      data: { consentDisahkanOleh: oleh, consentDisahkanAt: new Date(), consentDisahkanVersi: VERSI_TEMPLATE_CONSENT },
    });
    await tulisAudit(tx, {
      aksi: "consent.template_disahkan",
      entitas: "profil_praktik",
      entitasId: "1",
      ringkasan: { oleh, versi: VERSI_TEMPLATE_CONSENT },
    });
  });
}

/** Mencabut pengesahan, misalnya bila klinik mengubah SOP. Riwayatnya tetap ada di catatan audit. */
export async function cabutPengesahanTemplateConsent(password: string) {
  await verifikasiPasswordDokter(password, "consent.template_autentikasi_gagal");
  await db.$transaction(async (tx) => {
    await resetGagal(tx);
    const lama = await tx.profilPraktik.findUniqueOrThrow({
      where: { id: 1 },
      select: { consentDisahkanOleh: true, consentDisahkanVersi: true },
    });
    if (!lama.consentDisahkanOleh) throw new DomainError("VALIDASI", "Formulir consent belum disahkan.");
    await tx.profilPraktik.update({
      where: { id: 1 },
      data: { consentDisahkanOleh: null, consentDisahkanAt: null, consentDisahkanVersi: null },
    });
    await tulisAudit(tx, {
      aksi: "consent.template_dicabut",
      entitas: "profil_praktik",
      entitasId: "1",
      ringkasan: { oleh: lama.consentDisahkanOleh, versi: lama.consentDisahkanVersi },
    });
  });
}
