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

/**
 * Importer sebelum v0.0.4 menggabungkan kolom ketiga ke nama ("Gingivitis,ICD10_2010"). Baris referensi
 * tidak dapat diubah, jadi daftar seperti itu hanya dapat diperbaiki dengan mengimpor ulang berkasnya.
 * Mengembalikan ekor yang terbawa (mis. "ICD10_2010") bila sebagian besar nama berakhiran sama.
 */
async function ekorTerbawa(sumberId: number, jumlah: number): Promise<string | null> {
  if (jumlah === 0) return null;
  const [r] = await db.$queryRaw<{ ekor: string | null; n: number }[]>`
    SELECT ekor, count(*)::int AS n
    FROM (SELECT substring(nama from ',([^[:space:],"]+)$') AS ekor FROM icd10 WHERE sumber_id = ${sumberId}) x
    WHERE ekor IS NOT NULL GROUP BY ekor ORDER BY n DESC LIMIT 1`;
  return r && r.n * 2 >= jumlah ? r.ekor : null;
}

export async function daftarSumberIcd() {
  const rows = await db.icd10Sumber.findMany({ orderBy: { id: "desc" } });
  const aktif = rows.find((r) => r.aktif);
  const ekor = aktif ? await ekorTerbawa(aktif.id, aktif.jumlahKode) : null;
  return rows.map((r) => ({
    /** Ekor kolom tambahan yang terbawa ke nama pada sumber aktif; null bila nama bersih. */
    kolomTerbawa: r === aktif ? ekor : null,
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
