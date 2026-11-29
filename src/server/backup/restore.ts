import "server-only";
import { z } from "zod";
import { DomainError } from "@/lib/errors";
import { batalRestoreMain, keDomain, siapkanRestoreMain } from "../main-bridge";
import { periksaDatabaseRestore, ringkasanAktif } from "./service";

export type DampakRestore = {
  backup: { createdAt: string; appVersion: string; jenis: string; instalasiSama: boolean };
  isi: { pasien: number; pemeriksaan: number; consent: number; pembayaran: number };
  aktif: { pasien: number; pemeriksaan: number; consent: number; pembayaran: number } | null;
  audit: { utuh: boolean; jumlah: number };
  praktik: string | null;
};

export async function siapkanDampak(
  berkas: string,
  sandi: string | null,
  hitungAktif: boolean,
): Promise<DampakRestore> {
  const siap = await siapkanRestoreMain(z.string().min(3).parse(berkas), sandi || null).catch(keDomain);
  const isi = await periksaDatabaseRestore(siap.database);
  if (!isi.audit.utuh) {
    await batalRestoreMain().catch(() => false);
    throw new DomainError(
      "VALIDASI",
      `Catatan audit dalam backup tidak utuh (rusak di nomor ${isi.audit.rusakDiSeq}). Pemulihan dibatalkan.`,
    );
  }
  return {
    backup: {
      createdAt: siap.header.createdAt,
      appVersion: siap.header.appVersion,
      jenis: siap.header.jenis,
      instalasiSama: siap.header.instalasiSama,
    },
    isi: { pasien: isi.pasien, pemeriksaan: isi.pemeriksaan, consent: isi.consent, pembayaran: isi.pembayaran },
    aktif: hitungAktif ? await ringkasanAktif() : null,
    audit: { utuh: isi.audit.utuh, jumlah: isi.audit.jumlah },
    praktik: isi.profil ? `${isi.profil.namaPraktik} · ${isi.profil.namaDokter}` : null,
  };
}
