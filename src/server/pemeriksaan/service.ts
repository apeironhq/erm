import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import type { DrafData, Periode, StatusPemeriksaan } from "@/lib/schemas/pemeriksaan";
import { tulisAudit } from "../audit";
import { db } from "../db";
import { dariTanggal, keTanggal } from "../pasien/service";
import { waktuPeriode } from "../riwayat";
import { versiKerja } from "./versi";
import { polaLiteral } from "@/lib/cari";

const UUID = /^[0-9a-f-]{36}$/i;

function unik(err: unknown) {
  return !!err && typeof err === "object" && (err as { code?: string }).code === "P2002";
}

export async function buatPemeriksaan(pasienId: string, clientRequestId: string) {
  if (!UUID.test(pasienId) || !/^[\w-]{8,64}$/.test(clientRequestId)) throw new DomainError("VALIDASI");
  const ada = await db.pemeriksaan.findUnique({ where: { clientRequestId }, select: { id: true } });
  if (ada) return { id: ada.id, baru: false };
  try {
    const id = await db.$transaction(async (tx) => {
      const [p] = await tx.$queryRaw<
        { id: string; aktif: boolean }[]
      >`SELECT id, aktif FROM pasien WHERE id = ${pasienId}::uuid FOR UPDATE`;
      if (!p) throw new DomainError("TIDAK_DITEMUKAN", "Pasien tidak ditemukan.");
      if (!p.aktif) throw new DomainError("VALIDASI", "Pasien nonaktif. Aktifkan kembali sebelum membuat pemeriksaan.");
      const agg = await tx.pemeriksaan.aggregate({ where: { pasienId }, _max: { nomorKunjungan: true } });
      const nomor = (agg._max.nomorKunjungan ?? 0) + 1;
      const pem = await tx.pemeriksaan.create({
        data: { pasienId, nomorKunjungan: nomor, clientRequestId },
        select: { id: true },
      });
      const versi = await tx.pemeriksaanVersi.create({
        data: { pemeriksaanId: pem.id, nomorVersi: 1 },
        select: { id: true },
      });
      await tx.pemeriksaan.update({ where: { id: pem.id }, data: { versiAktifId: versi.id } });
      await tulisAudit(tx, {
        aksi: "pemeriksaan.buat",
        entitas: "pemeriksaan",
        entitasId: pem.id,
        ringkasan: { pasienId, nomorKunjungan: nomor },
      });
      return pem.id;
    });
    return { id, baru: true };
  } catch (err) {
    if (unik(err)) {
      const lagi = await db.pemeriksaan.findUnique({ where: { clientRequestId }, select: { id: true } });
      if (lagi) return { id: lagi.id, baru: false };
    }
    throw err;
  }
}

export async function drafPasien(pasienId: string) {
  return db.pemeriksaan.findMany({
    where: { pasienId, status: "DRAF" },
    orderBy: { waktuKunjungan: "desc" },
    select: { id: true, waktuKunjungan: true, nomorKunjungan: true },
  });
}

export async function ambilWorkspace(id: string) {
  if (!UUID.test(id)) return null;
  const p = await db.pemeriksaan.findUnique({
    where: { id },
    include: {
      pasien: { include: { jenisPasien: { select: { nama: true } } } },
      versi: {
        orderBy: { nomorVersi: "asc" },
        select: {
          id: true,
          nomorVersi: true,
          jenis: true,
          status: true,
          disahkanAt: true,
          koreksiAlasan: true,
          koreksiDariVersiId: true,
          createdAt: true,
        },
      },
    },
  });
  if (!p || !p.versiAktifId) return null;
  const draf = p.status === "BATAL" ? undefined : p.versi.find((v) => v.status === "DRAF");
  const v = await db.pemeriksaanVersi.findUnique({
    where: { id: draf?.id ?? p.versiAktifId },
    include: {
      diagnosis: { orderBy: { urutan: "asc" } },
      tindakLanjut: true,
      tindakan: { orderBy: { urutan: "asc" } },
    },
  });
  if (!v) return null;
  const sebelumnya = await db.pemeriksaan.findMany({
    where: {
      pasienId: p.pasienId,
      id: { not: p.id },
      status: { not: "BATAL" },
      waktuKunjungan: { lte: p.waktuKunjungan },
    },
    orderBy: { waktuKunjungan: "desc" },
    take: 10,
    select: {
      id: true,
      waktuKunjungan: true,
      status: true,
      versiAktif: { select: { tindakLanjut: true } },
    },
  });
  return {
    ...p,
    pasien: { ...p.pasien, tanggalLahir: dariTanggal(p.pasien.tanggalLahir) },
    versiTampil: {
      ...v,
      tindakLanjut: v.tindakLanjut
        ? {
            ...v.tindakLanjut,
            tanggalKontrol: v.tindakLanjut.tanggalKontrol ? dariTanggal(v.tindakLanjut.tanggalKontrol) : null,
          }
        : null,
    },
    tindakLanjutSebelumnya: sebelumnya
      .filter((s) => s.versiAktif?.tindakLanjut)
      .map((s) => {
        const t = s.versiAktif!.tindakLanjut!;
        return {
          pemeriksaanId: s.id,
          waktuKunjungan: s.waktuKunjungan,
          status: s.status,
          tidakAda: t.tidakAda,
          instruksi: t.instruksi,
          tanggalKontrol: t.tanggalKontrol ? dariTanggal(t.tanggalKontrol) : null,
        };
      }),
  };
}

export async function catatBukaPemeriksaan(id: string) {
  await db.$transaction((tx) => tulisAudit(tx, { aksi: "pemeriksaan.buka", entitas: "pemeriksaan", entitasId: id }));
}

const UUID_KETAT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Kunci tetap tiap tindakan (B-01). Kunci dari workspace dipertahankan agar tautan consent tidak putus saat
 * autosave; kunci kosong, tidak valid, atau ganda diganti kunci baru.
 */
export function kunciTindakanStabil(masuk: (string | undefined)[]) {
  const dipakai = new Set<string>();
  return masuk.map((k) => {
    const n = k?.toLowerCase();
    const hasil = n && UUID_KETAT.test(n) && !dipakai.has(n) ? n : randomUUID();
    dipakai.add(hasil);
    return hasil;
  });
}

export async function simpanDraf(pemeriksaanId: string, revisi: number, data: DrafData) {
  const waktu = new Date(data.waktuKunjungan);
  if (waktu.getTime() > Date.now() + 5 * 60_000) {
    throw new DomainError("VALIDASI", "Waktu kunjungan tidak boleh di masa depan.", {
      waktuKunjungan: "Tidak boleh di masa depan",
    });
  }
  if (waktu.getFullYear() < 2000)
    throw new DomainError("VALIDASI", "Waktu kunjungan tidak valid.", { waktuKunjungan: "Tidak valid" });

  const idReferensi = data.diagnosis.flatMap((d) => (d.icdId === null ? [] : [d.icdId]));
  const icd = idReferensi.length
    ? await db.icd10.findMany({
        where: { id: { in: idReferensi } },
        select: { id: true, kode: true, nama: true, sumberId: true },
      })
    : [];
  if (icd.length !== idReferensi.length)
    throw new DomainError("VALIDASI", "Kode diagnosis tidak ditemukan pada referensi.", {
      diagnosis: "Kode tidak dikenal",
    });
  const peta = new Map(icd.map((i) => [i.id, i]));
  // Diagnosis manual ditulis dokter apa adanya; diagnosis dari daftar memakai kode dan nama referensi.
  const baris = data.diagnosis.map((d) => {
    if (d.icdId === null) return { icdKode: d.kode, icdNama: d.nama!, icdSumberId: null };
    const r = peta.get(d.icdId)!;
    return { icdKode: r.kode, icdNama: r.nama, icdSumberId: r.sumberId };
  });
  const kodeTerpakai = baris.flatMap((b) => (b.icdKode ? [b.icdKode] : []));
  if (new Set(kodeTerpakai).size !== kodeTerpakai.length)
    throw new DomainError("VALIDASI", "Kode diagnosis yang sama dipakai lebih dari sekali.", {
      diagnosis: "Kode diagnosis ganda",
    });
  const adaUtama = data.diagnosis.some((d) => d.peran === "UTAMA");

  const master = data.tindakan.some((t) => t.masterTindakanId)
    ? await db.masterTindakan.findMany({
        where: { id: { in: data.tindakan.flatMap((t) => (t.masterTindakanId ? [t.masterTindakanId] : [])) } },
        select: { id: true, nama: true, kodeIcd9cm: true, memerlukanConsent: true },
      })
    : [];
  const petaMaster = new Map(master.map((m) => [m.id, m]));
  if (data.tindakan.some((t) => t.masterTindakanId && !petaMaster.has(t.masterTindakanId)))
    throw new DomainError("VALIDASI", "Tindakan dari master tidak ditemukan.", { tindakan: "Master tidak dikenal" });

  return db.$transaction(async (tx) => {
    const { pemeriksaan: pem, versi } = await versiKerja(tx, pemeriksaanId);
    if (versi.revisi !== revisi) throw new DomainError("KONFLIK_REVISI");
    const koreksi = versi.jenis === "KOREKSI";
    if (koreksi && Math.abs(waktu.getTime() - pem.waktuKunjungan.getTime()) > 60_000) {
      throw new DomainError("VALIDASI", "Waktu kunjungan tidak dapat diubah melalui koreksi.", {
        waktuKunjungan: "Tidak dapat diubah melalui koreksi",
      });
    }

    await tx.diagnosis.deleteMany({ where: { versiId: versi.id } });
    if (data.diagnosis.length) {
      await tx.diagnosis.createMany({
        data: data.diagnosis.map((d, i) => ({
          versiId: versi.id,
          urutan: i,
          peran: adaUtama ? d.peran : i === 0 ? "UTAMA" : "SEKUNDER",
          ...baris[i],
        })),
      });
    }
    const tl = data.tindakLanjut;
    const tlData = {
      tidakAda: tl.tidakAda,
      instruksi: tl.instruksi,
      tanggalKontrol: tl.tanggalKontrol ? keTanggal(tl.tanggalKontrol) : null,
    };
    await tx.tindakLanjut.upsert({
      where: { versiId: versi.id },
      create: { versiId: versi.id, ...tlData },
      update: tlData,
    });
    const updated = await tx.pemeriksaanVersi.update({
      where: { id: versi.id },
      data: {
        subjektif: data.subjektif,
        objektif: data.objektif,
        rencanaPerawatan: data.rencanaPerawatan,
        riwayatDikonfirmasiAt: data.riwayatDikonfirmasi ? (versi.riwayatDikonfirmasiAt ?? new Date()) : null,
        revisi: { increment: 1 },
      },
      select: { revisi: true, updatedAt: true },
    });
    await tx.tindakan.deleteMany({ where: { versiId: versi.id } });
    if (data.tindakan.length) {
      const kunci = kunciTindakanStabil(data.tindakan.map((t) => t.kunci));
      await tx.tindakan.createMany({
        data: data.tindakan.map((t, i) => {
          const m = t.masterTindakanId ? petaMaster.get(t.masterTindakanId)! : null;
          return {
            versiId: versi.id,
            urutan: i,
            kunci: kunci[i],
            masterTindakanId: m?.id ?? null,
            nama: m?.nama ?? t.nama,
            kodeIcd9cm: m?.kodeIcd9cm ?? null,
            jumlah: t.jumlah,
            gigiFdi: t.gigiFdi,
            memerlukanConsent: m ? m.memerlukanConsent : t.memerlukanConsent,
          };
        }),
      });
    }
    if (!koreksi) await tx.pemeriksaan.update({ where: { id: pemeriksaanId }, data: { waktuKunjungan: waktu } });
    return { revisi: updated.revisi, disimpanAt: updated.updatedAt.toISOString() };
  });
}

export type FilterPemeriksaan = {
  q: string;
  status: StatusPemeriksaan | "semua";
  periode: Periode;
  dari?: string | null;
  sampai?: string | null;
  cursor: string | null;
};

export const UKURAN_HALAMAN = 25;

export async function cariPemeriksaan(f: FilterPemeriksaan) {
  const where: Prisma.PemeriksaanWhereInput = {};
  if (f.status !== "semua") where.status = f.status;
  const waktu = await waktuPeriode(f);
  if (waktu) where.waktuKunjungan = waktu;
  const q = f.q.trim();
  if (q) {
    const pola = polaLiteral(q);
    where.pasien = {
      OR: [{ nama: { contains: pola, mode: "insensitive" } }, { nomorRm: { startsWith: pola, mode: "insensitive" } }],
    };
  }
  const rows = await db.pemeriksaan.findMany({
    where,
    orderBy: [{ waktuKunjungan: "desc" }, { id: "desc" }],
    take: UKURAN_HALAMAN + 1,
    ...(f.cursor ? { cursor: { id: f.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      waktuKunjungan: true,
      status: true,
      nomorKunjungan: true,
      pasien: { select: { id: true, nama: true, nomorRm: true } },
      versiAktif: { select: { diagnosis: { where: { peran: "UTAMA" }, select: { icdKode: true, icdNama: true } } } },
      versi: { where: { status: "DRAF", jenis: "KOREKSI" }, select: { id: true } },
    },
  });
  const lebih = rows.length > UKURAN_HALAMAN;
  const data = lebih ? rows.slice(0, UKURAN_HALAMAN) : rows;
  return { data, berikutnya: lebih ? data[data.length - 1].id : null };
}

export async function sumberIcdAktif() {
  return db.icd10Sumber.findFirst({
    where: { aktif: true },
    orderBy: { id: "desc" },
    select: { id: true, nama: true, versi: true, sintetis: true, jumlahKode: true },
  });
}

export async function cariIcd10(q: string) {
  const s = polaLiteral(q.trim().slice(0, 60));
  const sumber = await sumberIcdAktif();
  if (!s || !sumber) return [];
  return db.$queryRaw<{ id: number; kode: string; nama: string }[]>`
    SELECT id, kode, nama FROM icd10
    WHERE sumber_id = ${sumber.id}
      AND (lower(kode) LIKE lower(${s}) || '%' OR lower(kode || ' ' || nama) LIKE '%' || lower(${s}) || '%')
    ORDER BY (lower(kode) LIKE lower(${s}) || '%') DESC, kode
    LIMIT 20`;
}
