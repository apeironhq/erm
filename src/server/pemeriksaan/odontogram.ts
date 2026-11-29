import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import { gigiValid, type Dentisi, type KodePermukaanTemuan, type StatusGigi } from "@/lib/odontogram";
import { tulisAudit } from "../audit";
import { db } from "../db";

type Tx = Prisma.TransactionClient;

export type TemuanGigi = {
  id: string;
  fdi: number;
  permukaan: KodePermukaanTemuan;
  kondisiId: number;
  kondisiKode: string;
  kondisiNama: string;
  catatan: string | null;
  dariBaseline: boolean;
};

export type DataOdontogram = {
  dentisi: Dentisi | null;
  baselineDariVersiId: string | null;
  gigi: { fdi: number; status: StatusGigi }[];
  temuan: TemuanGigi[];
};

export type KondisiGigi = {
  id: number;
  kode: string;
  nama: string;
  cakupan: "GIGI" | "PERMUKAAN";
  simbol: string;
  warna: string;
  singkatan: string;
  sintetis: boolean;
};

export async function kamusKondisi(): Promise<KondisiGigi[]> {
  return db.masterKondisiGigi.findMany({
    where: { aktif: true },
    orderBy: [{ urutan: "asc" }, { nama: "asc" }],
    select: {
      id: true,
      kode: true,
      nama: true,
      cakupan: true,
      simbol: true,
      warna: true,
      singkatan: true,
      sintetis: true,
    },
  });
}

async function muat(client: Tx | typeof db, versiId: string): Promise<DataOdontogram> {
  const o = await client.odontogram.findUnique({
    where: { versiId },
    include: { gigi: { orderBy: { gigiFdi: "asc" } }, temuan: { orderBy: [{ gigiFdi: "asc" }, { createdAt: "asc" }] } },
  });
  if (!o) return { dentisi: null, baselineDariVersiId: null, gigi: [], temuan: [] };
  return {
    dentisi: o.dentisi,
    baselineDariVersiId: o.baselineDariVersiId,
    gigi: o.gigi.map((g) => ({ fdi: g.gigiFdi, status: g.status })),
    temuan: o.temuan.map((t) => ({
      id: t.id,
      fdi: t.gigiFdi,
      permukaan: t.permukaan,
      kondisiId: t.kondisiId,
      kondisiKode: t.kondisiKode,
      kondisiNama: t.kondisiNama,
      catatan: t.catatan,
      dariBaseline: t.dariBaseline,
    })),
  };
}

export function ambilOdontogram(versiId: string) {
  return muat(db, versiId);
}

async function konteksDraf(tx: Tx, pemeriksaanId: string) {
  const p = await tx.pemeriksaan.findUnique({
    where: { id: pemeriksaanId },
    select: {
      status: true,
      pasienId: true,
      versiAktif: { select: { id: true, status: true, odontogram: { select: { id: true, dentisi: true } } } },
    },
  });
  if (!p || !p.versiAktif) throw new DomainError("TIDAK_DITEMUKAN");
  if (p.status !== "DRAF" || p.versiAktif.status !== "DRAF")
    throw new DomainError("TIDAK_DIIZINKAN", "Pemeriksaan ini tidak lagi berstatus draf.");
  return { pasienId: p.pasienId, versiId: p.versiAktif.id, odontogram: p.versiAktif.odontogram };
}

async function wajibOdontogram(tx: Tx, pemeriksaanId: string) {
  const k = await konteksDraf(tx, pemeriksaanId);
  if (!k.odontogram) throw new DomainError("VALIDASI", "Pilih jenis dentisi terlebih dahulu.");
  return { ...k, odontogram: k.odontogram };
}

function wajibGigi(fdi: number, dentisi: Dentisi) {
  if (!gigiValid(fdi, dentisi)) throw new DomainError("VALIDASI", `Gigi ${fdi} tidak termasuk dentisi yang dipilih.`);
}

export async function pilihDentisi(pemeriksaanId: string, dentisi: Dentisi) {
  return db.$transaction(async (tx) => {
    const k = await konteksDraf(tx, pemeriksaanId);
    if (!k.odontogram) {
      await tx.odontogram.create({ data: { versiId: k.versiId, dentisi } });
    } else if (k.odontogram.dentisi !== dentisi) {
      const isi = await muat(tx, k.versiId);
      const tidakMuat = [...new Set([...isi.gigi.map((g) => g.fdi), ...isi.temuan.map((t) => t.fdi)])].filter(
        (f) => !gigiValid(f, dentisi),
      );
      if (tidakMuat.length) {
        throw new DomainError(
          "VALIDASI",
          `Gigi ${tidakMuat.join(", ")} sudah dicatat dan tidak termasuk dentisi ${dentisi.toLowerCase()}.`,
        );
      }
      await tx.odontogram.update({ where: { id: k.odontogram.id }, data: { dentisi } });
    }
    return muat(tx, k.versiId);
  });
}

export async function aturStatusGigi(pemeriksaanId: string, fdi: number, status: StatusGigi) {
  return db.$transaction(async (tx) => {
    const k = await wajibOdontogram(tx, pemeriksaanId);
    wajibGigi(fdi, k.odontogram.dentisi);
    const jumlahTemuan = await tx.odontogramTemuan.count({ where: { odontogramId: k.odontogram.id, gigiFdi: fdi } });
    if (status === "NORMAL" && jumlahTemuan > 0)
      throw new DomainError("VALIDASI", "Hapus temuan pada gigi ini sebelum menandainya normal.");
    if (status === "ADA_TEMUAN" && jumlahTemuan === 0)
      throw new DomainError("VALIDASI", "Tambahkan temuan untuk menandai gigi ini.");
    if (status === "BELUM_DIPERIKSA") {
      await tx.odontogramGigi.deleteMany({ where: { odontogramId: k.odontogram.id, gigiFdi: fdi } });
    } else {
      await tx.odontogramGigi.upsert({
        where: { odontogramId_gigiFdi: { odontogramId: k.odontogram.id, gigiFdi: fdi } },
        create: { odontogramId: k.odontogram.id, gigiFdi: fdi, status },
        update: { status },
      });
    }
    return muat(tx, k.versiId);
  });
}

export async function tambahTemuan(
  pemeriksaanId: string,
  input: { fdi: number; permukaan: KodePermukaanTemuan; kondisiId: number; catatan: string | null },
) {
  return db.$transaction(async (tx) => {
    const k = await wajibOdontogram(tx, pemeriksaanId);
    wajibGigi(input.fdi, k.odontogram.dentisi);
    const kondisi = await tx.masterKondisiGigi.findUnique({ where: { id: input.kondisiId } });
    if (!kondisi || !kondisi.aktif) throw new DomainError("VALIDASI", "Kondisi tidak tersedia di kamus.");
    if (kondisi.cakupan === "GIGI" && input.permukaan !== "UTUH")
      throw new DomainError("VALIDASI", "Kondisi ini dicatat untuk seluruh gigi, bukan per permukaan.");
    if (kondisi.cakupan === "PERMUKAAN" && input.permukaan === "UTUH")
      throw new DomainError("VALIDASI", "Pilih permukaan gigi untuk kondisi ini.");
    const ada = await tx.odontogramTemuan.findFirst({
      where: { odontogramId: k.odontogram.id, gigiFdi: input.fdi, permukaan: input.permukaan, kondisiId: kondisi.id },
      select: { id: true },
    });
    if (ada) throw new DomainError("DUPLIKAT", "Temuan yang sama sudah dicatat pada permukaan ini.");
    await tx.odontogramTemuan.create({
      data: {
        odontogramId: k.odontogram.id,
        gigiFdi: input.fdi,
        permukaan: input.permukaan,
        kondisiId: kondisi.id,
        kondisiKode: kondisi.kode,
        kondisiNama: kondisi.nama,
        catatan: input.catatan,
      },
    });
    await tx.odontogramGigi.upsert({
      where: { odontogramId_gigiFdi: { odontogramId: k.odontogram.id, gigiFdi: input.fdi } },
      create: { odontogramId: k.odontogram.id, gigiFdi: input.fdi, status: "ADA_TEMUAN" },
      update: { status: "ADA_TEMUAN" },
    });
    return muat(tx, k.versiId);
  });
}

export async function ubahCatatanTemuan(pemeriksaanId: string, temuanId: string, catatan: string | null) {
  return db.$transaction(async (tx) => {
    const k = await wajibOdontogram(tx, pemeriksaanId);
    const r = await tx.odontogramTemuan.updateMany({
      where: { id: temuanId, odontogramId: k.odontogram.id },
      data: { catatan },
    });
    if (!r.count) throw new DomainError("TIDAK_DITEMUKAN");
    return muat(tx, k.versiId);
  });
}

export async function hapusTemuan(pemeriksaanId: string, temuanId: string) {
  return db.$transaction(async (tx) => {
    const k = await wajibOdontogram(tx, pemeriksaanId);
    const t = await tx.odontogramTemuan.findFirst({
      where: { id: temuanId, odontogramId: k.odontogram.id },
      select: { gigiFdi: true },
    });
    if (!t) throw new DomainError("TIDAK_DITEMUKAN");
    await tx.odontogramTemuan.delete({ where: { id: temuanId } });
    const sisa = await tx.odontogramTemuan.count({ where: { odontogramId: k.odontogram.id, gigiFdi: t.gigiFdi } });
    if (sisa === 0) {
      await tx.odontogramGigi.deleteMany({
        where: { odontogramId: k.odontogram.id, gigiFdi: t.gigiFdi, status: "ADA_TEMUAN" },
      });
    }
    return muat(tx, k.versiId);
  });
}

export async function salinBaseline(pemeriksaanId: string, dariVersiId: string) {
  return db.$transaction(async (tx) => {
    const k = await konteksDraf(tx, pemeriksaanId);
    const sumber = await tx.pemeriksaanVersi.findUnique({
      where: { id: dariVersiId },
      select: { pemeriksaan: { select: { pasienId: true, id: true } }, odontogram: { include: { temuan: true } } },
    });
    if (
      !sumber ||
      sumber.pemeriksaan.pasienId !== k.pasienId ||
      sumber.pemeriksaan.id === pemeriksaanId ||
      !sumber.odontogram
    ) {
      throw new DomainError("VALIDASI", "Odontogram sumber tidak valid untuk pasien ini.");
    }
    const kini = await muat(tx, k.versiId);
    if (kini.gigi.length || kini.temuan.length)
      throw new DomainError(
        "VALIDASI",
        "Odontogram kunjungan ini sudah berisi. Titik awal hanya dapat dipakai pada odontogram kosong.",
      );
    const dentisi = sumber.odontogram.dentisi;
    let id = k.odontogram?.id;
    if (!id) id = (await tx.odontogram.create({ data: { versiId: k.versiId, dentisi }, select: { id: true } })).id;
    await tx.odontogram.update({
      where: { id },
      data: { dentisi, baselineDariVersiId: dariVersiId, baselineDikonfirmasiAt: new Date() },
    });
    if (sumber.odontogram.temuan.length) {
      await tx.odontogramTemuan.createMany({
        data: sumber.odontogram.temuan.map((t) => ({
          odontogramId: id!,
          gigiFdi: t.gigiFdi,
          permukaan: t.permukaan,
          kondisiId: t.kondisiId,
          kondisiKode: t.kondisiKode,
          kondisiNama: t.kondisiNama,
          catatan: t.catatan,
          dariBaseline: true,
        })),
      });
    }
    await tulisAudit(tx, {
      aksi: "odontogram.baseline",
      entitas: "pemeriksaan",
      entitasId: pemeriksaanId,
      ringkasan: { dariVersiId, jumlahTemuan: sumber.odontogram.temuan.length },
    });
    return muat(tx, k.versiId);
  });
}

export type OdontogramLalu = {
  pemeriksaanId: string;
  versiId: string;
  waktuKunjungan: string;
  status: string;
  data: DataOdontogram;
};

export async function riwayatOdontogram(pasienId: string, kecualiPemeriksaanId: string): Promise<OdontogramLalu[]> {
  const rows = await db.pemeriksaan.findMany({
    where: {
      pasienId,
      id: { not: kecualiPemeriksaanId },
      status: { not: "BATAL" },
      versiAktif: { odontogram: { isNot: null } },
    },
    orderBy: { waktuKunjungan: "desc" },
    take: 5,
    select: { id: true, waktuKunjungan: true, status: true, versiAktifId: true },
  });
  return Promise.all(
    rows.map(async (r) => ({
      pemeriksaanId: r.id,
      versiId: r.versiAktifId!,
      waktuKunjungan: r.waktuKunjungan.toISOString(),
      status: r.status,
      data: await muat(db, r.versiAktifId!),
    })),
  );
}
