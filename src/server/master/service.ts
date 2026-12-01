import "server-only";
import type { z } from "zod";
import { DomainError } from "@/lib/errors";
import type {
  jenisPasienSchema,
  kondisiBaruSchema,
  kondisiUbahSchema,
  masterTindakanSchema,
} from "@/lib/schemas/master";
import { tulisAudit } from "../audit";
import { db } from "../db";

function unik(err: unknown) {
  return !!err && typeof err === "object" && (err as { code?: string }).code === "P2002";
}

function duplikat(field: string, pesan: string): never {
  throw new DomainError("DUPLIKAT", pesan, { [field]: pesan });
}

async function denganUnik<T>(fn: () => Promise<T>, field: string, pesan: string) {
  try {
    return await fn();
  } catch (err) {
    if (unik(err) || (err instanceof Error && /master_tindakan_nama_unik|23505/.test(err.message)))
      duplikat(field, pesan);
    throw err;
  }
}

export async function daftarSemuaTindakan() {
  const rows = await db.masterTindakan.findMany({
    orderBy: [{ aktif: "desc" }, { urutan: "asc" }, { nama: "asc" }],
    select: {
      id: true,
      nama: true,
      kodeIcd9cm: true,
      memerlukanConsent: true,
      tarif: true,
      aktif: true,
      sintetis: true,
      _count: { select: { tindakan: true } },
    },
  });
  return rows.map(({ _count, tarif, ...r }) => ({
    ...r,
    tarif: tarif === null ? null : Number(tarif),
    dipakai: _count.tindakan,
  }));
}

export async function simpanMasterTindakan(id: number | null, d: z.output<typeof masterTindakanSchema>) {
  return denganUnik(
    () =>
      db.$transaction(async (tx) => {
        const sebelum = id ? await tx.masterTindakan.findUnique({ where: { id } }) : null;
        if (id && !sebelum) throw new DomainError("TIDAK_DITEMUKAN");
        const hasil = id
          ? await tx.masterTindakan.update({ where: { id }, data: d })
          : await tx.masterTindakan.create({
              data: {
                ...d,
                urutan: ((await tx.masterTindakan.aggregate({ _max: { urutan: true } }))._max.urutan ?? 0) + 1,
              },
            });
        await tulisAudit(tx, {
          aksi: id ? "master.tindakan_ubah" : "master.tindakan_buat",
          entitas: "master_tindakan",
          entitasId: String(hasil.id),
          ringkasan: {
            sebelum: sebelum
              ? {
                  nama: sebelum.nama,
                  kodeIcd9cm: sebelum.kodeIcd9cm,
                  memerlukanConsent: sebelum.memerlukanConsent,
                  tarif: sebelum.tarif === null ? null : Number(sebelum.tarif),
                  aktif: sebelum.aktif,
                }
              : null,
            sesudah: { ...d, tarif: d.tarif === null ? null : Number(d.tarif) },
          },
        });
        return hasil.id;
      }),
    "nama",
    "Nama tindakan sudah ada di master",
  );
}

export async function daftarSemuaKondisi() {
  const rows = await db.masterKondisiGigi.findMany({
    orderBy: [{ aktif: "desc" }, { urutan: "asc" }, { nama: "asc" }],
    select: {
      id: true,
      kode: true,
      nama: true,
      cakupan: true,
      simbol: true,
      warna: true,
      singkatan: true,
      aktif: true,
      sintetis: true,
      _count: { select: { temuan: true } },
    },
  });
  return rows.map(({ _count, ...r }) => ({ ...r, dipakai: _count.temuan }));
}

export async function buatKondisi(d: z.output<typeof kondisiBaruSchema>) {
  return denganUnik(
    () =>
      db.$transaction(async (tx) => {
        const urutan = ((await tx.masterKondisiGigi.aggregate({ _max: { urutan: true } }))._max.urutan ?? 0) + 1;
        const k = await tx.masterKondisiGigi.create({
          data: { ...d, urutan, aktif: true, sintetis: false, kamusVersi: "praktik" },
        });
        await tulisAudit(tx, {
          aksi: "master.kondisi_buat",
          entitas: "master_kondisi_gigi",
          entitasId: String(k.id),
          ringkasan: d,
        });
        return k.id;
      }),
    "kode",
    "Kode kondisi sudah dipakai",
  );
}

export async function ubahKondisi(id: number, d: z.output<typeof kondisiUbahSchema>) {
  await db.$transaction(async (tx) => {
    const sebelum = await tx.masterKondisiGigi.findUnique({ where: { id }, select: { nama: true, aktif: true } });
    if (!sebelum) throw new DomainError("TIDAK_DITEMUKAN");
    await tx.masterKondisiGigi.update({ where: { id }, data: d });
    await tulisAudit(tx, {
      aksi: "master.kondisi_ubah",
      entitas: "master_kondisi_gigi",
      entitasId: String(id),
      ringkasan: { sebelum, sesudah: d },
    });
  });
}

export async function daftarJenisPasien() {
  const rows = await db.masterJenisPasien.findMany({
    orderBy: [{ aktif: "desc" }, { urutan: "asc" }, { nama: "asc" }],
    select: { id: true, nama: true, aktif: true, _count: { select: { pasien: true } } },
  });
  return rows.map(({ _count, ...r }) => ({ ...r, dipakai: _count.pasien }));
}

export async function simpanJenisPasien(id: number | null, d: z.output<typeof jenisPasienSchema>) {
  return denganUnik(
    () =>
      db.$transaction(async (tx) => {
        const sebelum = id ? await tx.masterJenisPasien.findUnique({ where: { id } }) : null;
        if (id && !sebelum) throw new DomainError("TIDAK_DITEMUKAN");
        if (sebelum?.aktif && !d.aktif) {
          const aktifLain = await tx.masterJenisPasien.count({ where: { aktif: true, id: { not: id! } } });
          if (aktifLain === 0)
            throw new DomainError("VALIDASI", "Minimal satu jenis pasien harus tetap aktif.", {
              aktif: "Minimal satu jenis pasien aktif",
            });
        }
        const hasil = id
          ? await tx.masterJenisPasien.update({ where: { id }, data: d })
          : await tx.masterJenisPasien.create({
              data: {
                ...d,
                urutan: ((await tx.masterJenisPasien.aggregate({ _max: { urutan: true } }))._max.urutan ?? 0) + 1,
              },
            });
        await tulisAudit(tx, {
          aksi: id ? "master.jenis_pasien_ubah" : "master.jenis_pasien_buat",
          entitas: "master_jenis_pasien",
          entitasId: String(hasil.id),
          ringkasan: { sebelum: sebelum ? { nama: sebelum.nama, aktif: sebelum.aktif } : null, sesudah: d },
        });
        return hasil.id;
      }),
    "nama",
    "Nama jenis pasien sudah ada",
  );
}
