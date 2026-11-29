import "server-only";
import { db } from "../db";

export type MasterTindakanItem = {
  id: number;
  nama: string;
  kodeIcd9cm: string | null;
  memerlukanConsent: boolean;
  sintetis: boolean;
};

export async function daftarMasterTindakan(): Promise<MasterTindakanItem[]> {
  return db.masterTindakan.findMany({
    where: { aktif: true },
    orderBy: [{ urutan: "asc" }, { nama: "asc" }],
    select: { id: true, nama: true, kodeIcd9cm: true, memerlukanConsent: true, sintetis: true },
  });
}
