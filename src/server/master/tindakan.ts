import "server-only";
import { db } from "../db";

export type MasterTindakanItem = {
  id: number;
  nama: string;
  kodeIcd9cm: string | null;
  memerlukanConsent: boolean;
  /** Tarif Data Master saat ini; null bila praktik belum mengisi tarif untuk tindakan ini. */
  tarif: number | null;
  sintetis: boolean;
};

export async function daftarMasterTindakan(): Promise<MasterTindakanItem[]> {
  const rows = await db.masterTindakan.findMany({
    where: { aktif: true },
    orderBy: [{ urutan: "asc" }, { nama: "asc" }],
    select: { id: true, nama: true, kodeIcd9cm: true, memerlukanConsent: true, tarif: true, sintetis: true },
  });
  return rows.map((r) => ({ ...r, tarif: r.tarif === null ? null : Number(r.tarif) }));
}
