import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { DATA_EKSPOR, jenisKolom, namaBerkasEkspor, type PermintaanEkspor } from "@/lib/ekspor";
import { DomainError } from "@/lib/errors";
import { labelPeriode, rentangTanggal } from "@/lib/periode";
import { LABEL_METODE, type MetodeBayar } from "@/lib/tagihan";
import { tanggalKey } from "@/lib/time";
import { catatAudit } from "../audit";
import { db } from "../db";
import { whereRiwayat, type StatusRiwayat } from "../riwayat";
import {
  bacaBaris,
  cekBatasBaris,
  keteranganFilter,
  kolomDipilih,
  OPSI_BACA,
  ringkasanAuditEkspor,
  wherePemeriksaan,
  zonaPraktik,
  type Baris,
} from "./service";

/*
 * Laporan periode (EXPORT_AUDIT.md E4): rekap praktik, bukan laporan akuntansi. Permintaan yang sudah
 * disetujui disimpan dengan token; halaman dokumen /dokumen/laporan/<token> menyusunnya menjadi PDF
 * lewat jalur pratinjau dokumen yang sudah ada (buat, simpan, cetak).
 */

type Laporan = { p: PermintaanEkspor; dibuat: number; jumlah?: number };
const UMUR_LAPORAN_MS = 60 * 60_000;

function simpanan(): Map<string, Laporan> {
  const g = globalThis as { __bdLaporan?: Map<string, Laporan> };
  g.__bdLaporan ??= new Map();
  for (const [k, v] of g.__bdLaporan) if (Date.now() - v.dibuat > UMUR_LAPORAN_MS) g.__bdLaporan.delete(k);
  return g.__bdLaporan;
}

export function siapkanLaporan(p: PermintaanEkspor) {
  if (p.format !== "pdf" || p.data === "pasien") throw new DomainError("VALIDASI", "Permintaan laporan tidak valid.");
  const token = randomUUID();
  simpanan().set(token, { p, dibuat: Date.now() });
  return { token };
}

export function permintaanLaporan(token: string) {
  return simpanan().get(token)?.p ?? null;
}

const n = (v: bigint | number | null | undefined) => (v === null || v === undefined ? 0 : Number(v));

/** Ringkasan hanya dari kunjungan final; kunjungan batal dihitung terpisah dan tidak masuk total. */
async function ringkasan(tx: Prisma.TransactionClient, p: PermintaanEkspor) {
  const final = await wherePemeriksaan({ ...p, data: "tindakan" });
  const status = (p.status || "histori") as StatusRiwayat;
  const lewatVersi = { versi: { aktifUntuk: { is: final } } };
  // Berurutan: satu koneksi transaksi tidak boleh menjalankan dua kueri sekaligus.
  const kunjungan = await tx.pemeriksaan.count({ where: final });
  const pasien = await tx.pemeriksaan.findMany({ where: final, distinct: ["pasienId"], select: { pasienId: true } });
  const batal =
    status === "FINAL"
      ? 0
      : await tx.pemeriksaan.count({
          where: p.ids
            ? { id: { in: p.ids }, status: "BATAL" }
            : await whereRiwayat({ ...p, status: "BATAL", pasienId: p.pasienId ?? undefined }),
        });
  const tindakan = await tx.tindakan.aggregate({ where: lewatVersi, _sum: { jumlah: true } });
  const tindakanTop = await tx.tindakan.groupBy({
    by: ["nama"],
    where: lewatVersi,
    _sum: { jumlah: true },
    orderBy: [{ _sum: { jumlah: "desc" } }, { nama: "asc" }],
    take: 5,
  });
  const diagnosisTop = await tx.diagnosis.groupBy({
    by: ["icdKode", "icdNama"],
    where: lewatVersi,
    _count: { _all: true },
    orderBy: [{ _count: { icdKode: "desc" } }, { icdKode: "asc" }],
    take: 5,
  });
  const bayar = await tx.pembayaran.groupBy({
    by: ["metode"],
    where: { pemeriksaan: final },
    _sum: { nominal: true },
    _count: { _all: true },
    orderBy: { metode: "asc" },
  });
  const metode = bayar
    .map((b) => ({
      label: b.metode ? LABEL_METODE[b.metode as MetodeBayar] : "Belum dipilih",
      jumlah: b._count._all,
      total: n(b._sum.nominal),
    }))
    .sort((a, b) => b.total - a.total);
  return {
    kunjungan,
    pasien: pasien.length,
    batal,
    tindakan: n(tindakan._sum.jumlah),
    tindakanTop: tindakanTop.map((t) => ({ nama: t.nama, jumlah: n(t._sum.jumlah) })),
    diagnosisTop: diagnosisTop.map((d) => ({ kode: d.icdKode, nama: d.icdNama, jumlah: d._count._all })),
    metode,
    dibayar: metode.reduce((s, m) => s + m.total, 0),
  };
}

export type RingkasanLaporan = Awaited<ReturnType<typeof ringkasan>>;

export type KolomLaporan = { kode: string; label: string; jenis: ReturnType<typeof jenisKolom> };

const JUDUL: Record<Exclude<PermintaanEkspor["data"], "pasien">, string> = {
  kunjungan: "Laporan Kunjungan",
  diagnosis: "Laporan Diagnosis",
  tindakan: "Laporan Tindakan",
  pembayaran: "Laporan Pembayaran",
};

export function judulLaporan(p: PermintaanEkspor) {
  return p.data === "pasien" ? "Laporan" : JUDUL[p.data];
}

/** Data halaman laporan: ringkasan dan baris rinci dari satu titik waktu. */
export async function muatLaporan(token: string) {
  const p = permintaanLaporan(token);
  if (!p) return null;
  const zona = await zonaPraktik();
  const { baris, rekap } = await db.$transaction(async (tx) => {
    const baris = await bacaBaris(tx, p, zona);
    return { baris, rekap: await ringkasan(tx, p) };
  }, OPSI_BACA);
  cekBatasBaris(baris.length);
  const entri = simpanan().get(token);
  if (entri) entri.jumlah = baris.length;
  const hariIni = tanggalKey(new Date(), zona);
  const kolom: KolomLaporan[] = kolomDipilih(p).map((k) => ({
    kode: k.kode,
    label: k.label,
    jenis: jenisKolom(k.kode),
  }));
  return {
    p,
    judul: judulLaporan(p),
    satuan: DATA_EKSPOR[p.data].satuan,
    periode: labelPeriode(p, hariIni, "panjang"),
    rentang: rentangTanggal(p, hariIni),
    filter: await keteranganFilter(p),
    kolom,
    baris: baris as Baris[],
    ringkasan: rekap,
  };
}

export type DataLaporan = NonNullable<Awaited<ReturnType<typeof muatLaporan>>>;

/** Judul, keterangan, dan nama berkas untuk halaman pratinjau. */
export async function infoLaporan(token: string) {
  const p = permintaanLaporan(token);
  if (!p) return null;
  const zona = await zonaPraktik();
  const hariIni = tanggalKey(new Date(), zona);
  const rm = p.pasienId
    ? (await db.pasien.findUnique({ where: { id: p.pasienId }, select: { nomorRm: true } }))?.nomorRm
    : null;
  return {
    judul: judulLaporan(p),
    keterangan: await keteranganFilter(p),
    namaBerkas: namaBerkasEkspor(p, hariIni, rm),
    kembali: p.pasienId ? `/pasien/${p.pasienId}` : "/riwayat",
    tersedia: true,
    alasanTidakTersedia: null,
  };
}

export type AksiLaporan = "pratinjau" | "cetak" | "pdf";

const AKSI_AUDIT: Record<AksiLaporan, string> = {
  pratinjau: "ekspor.pratinjau",
  cetak: "ekspor.cetak",
  pdf: "ekspor.pdf",
};

/** Audit laporan: filter, periode, kolom, dan jumlah baris tanpa isi data pasien. */
export async function catatLaporan(token: string, aksi: AksiLaporan) {
  const entri = simpanan().get(token);
  if (!entri) return false;
  const p = entri.p;
  const zona = await zonaPraktik();
  const r = rentangTanggal(p, tanggalKey(new Date(), zona));
  await catatAudit({
    aksi: AKSI_AUDIT[aksi],
    entitas: p.pasienId ? "pasien" : "ekspor",
    entitasId: p.pasienId ?? undefined,
    ringkasan: { ...ringkasanAuditEkspor(p), rentang: r, baris: entri.jumlah ?? null },
  });
  return true;
}
