import "server-only";
import { createHash } from "node:crypto";
import { DomainError } from "@/lib/errors";
import type { EntriIcd, KolomIcd } from "@/lib/icd-csv";
import { tulisAudit } from "../audit";
import { db } from "../db";

export { bacaIcdCsv, type EntriIcd, type KolomIcd, type PemetaanKolom } from "@/lib/icd-csv";

export const MAKS_BERKAS_ICD = 20 * 1024 * 1024;

export function checksumIcd(entri: EntriIcd[]) {
  return createHash("sha256")
    .update(entri.map((e) => `${e.kode}\t${e.nama}`).join("\n"))
    .digest("hex");
}

export function pratinjauIcd(entri: EntriIcd[], kolom: KolomIcd) {
  return {
    jumlah: entri.length,
    checksum: checksumIcd(entri),
    contoh: entri.slice(0, 5),
    kolom,
  };
}

export async function imporIcd(entri: EntriIcd[], sumber: { nama: string; versi: string }) {
  const checksum = checksumIcd(entri);
  const sama = await db.icd10Sumber.findFirst({ where: { checksum }, select: { id: true, aktif: true } });
  if (sama?.aktif) throw new DomainError("DUPLIKAT", "Berkas yang sama sudah menjadi referensi aktif.");
  return db.$transaction(
    async (tx) => {
      const s = await tx.icd10Sumber.create({
        data: {
          nama: sumber.nama,
          versi: sumber.versi,
          checksum,
          jumlahKode: entri.length,
          sintetis: false,
          aktif: true,
        },
        select: { id: true },
      });
      for (let i = 0; i < entri.length; i += 1000) {
        await tx.icd10.createMany({ data: entri.slice(i, i + 1000).map((e) => ({ ...e, sumberId: s.id })) });
      }
      await tx.icd10Sumber.updateMany({ where: { id: { not: s.id } }, data: { aktif: false } });
      await tulisAudit(tx, {
        aksi: "icd10.impor",
        entitas: "icd10_sumber",
        entitasId: String(s.id),
        ringkasan: { nama: sumber.nama, versi: sumber.versi, jumlah: entri.length, checksum },
      });
      return { sumberId: s.id, jumlah: entri.length, checksum };
    },
    { timeout: 120_000 },
  );
}

export async function daftarSumberIcd() {
  const rows = await db.icd10Sumber.findMany({ orderBy: { id: "desc" } });
  return rows.map((r) => ({
    id: r.id,
    nama: r.nama,
    versi: r.versi,
    jumlahKode: r.jumlahKode,
    checksum: r.checksum,
    sintetis: r.sintetis,
    aktif: r.aktif,
    diimporAt: r.tanggalImport.toISOString(),
  }));
}
