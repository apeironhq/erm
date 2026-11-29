import "server-only";
import { createHash } from "node:crypto";
import { DomainError } from "@/lib/errors";
import { tulisAudit } from "../audit";
import { db } from "../db";

export type EntriIcd = { kode: string; nama: string };

export const MAKS_BERKAS_ICD = 20 * 1024 * 1024;

function bersihkan(nilai: string) {
  const t = nilai.trim();
  return t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1).replace(/""/g, '"').trim() : t;
}

export function parseIcdCsv(teks: string): EntriIcd[] {
  const entri: EntriIcd[] = [];
  const isi = teks.replace(/^﻿/, "");
  for (const [i, baris] of isi.split(/\r?\n/).entries()) {
    const b = baris.trim();
    if (!b) continue;
    const pemisah = b.includes(";") ? ";" : b.includes("\t") ? "\t" : ",";
    const idx = b.indexOf(pemisah);
    if (idx < 1) throw new DomainError("VALIDASI", `Baris ${i + 1} tidak memiliki pemisah antara kode dan nama.`);
    const kode = bersihkan(b.slice(0, idx));
    const nama = bersihkan(b.slice(idx + 1));
    if (entri.length === 0 && /^(kode|code)$/i.test(kode)) continue;
    if (!/^[A-Z0-9][A-Z0-9.-]{1,9}$/i.test(kode) || !nama || nama.length > 500)
      throw new DomainError("VALIDASI", `Baris ${i + 1} tidak valid: ${b.slice(0, 60)}`);
    entri.push({ kode: kode.toUpperCase(), nama });
  }
  if (entri.length === 0) throw new DomainError("VALIDASI", "Berkas tidak berisi kode.");
  const lihat = new Set<string>();
  for (const e of entri) {
    if (lihat.has(e.kode)) throw new DomainError("VALIDASI", `Kode ${e.kode} muncul lebih dari sekali.`);
    lihat.add(e.kode);
  }
  return entri;
}

export function checksumIcd(entri: EntriIcd[]) {
  return createHash("sha256")
    .update(entri.map((e) => `${e.kode}\t${e.nama}`).join("\n"))
    .digest("hex");
}

export function pratinjauIcd(entri: EntriIcd[]) {
  return {
    jumlah: entri.length,
    checksum: checksumIcd(entri),
    contoh: entri.slice(0, 5),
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
