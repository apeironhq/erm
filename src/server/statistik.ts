import "server-only";
import { addHari, awalHari, isZonaPraktik, tanggalKey, ZONA_DEFAULT, type ZonaPraktik } from "@/lib/time";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { profilPraktik } from "./profil";

export const HARI_SERI = 14;

async function zonaPraktik(): Promise<ZonaPraktik> {
  const z = (await profilPraktik())?.zonaWaktu;
  return isZonaPraktik(z) ? z : ZONA_DEFAULT;
}

function isi(rows: { hari: string; n: number }[], hari: string) {
  const peta = new Map(rows.map((r) => [r.hari, Number(r.n)]));
  return Array.from({ length: HARI_SERI }, (_, i) => peta.get(addHari(hari, i - (HARI_SERI - 1))) ?? 0);
}

/** Batas hari praktik (zona praktik, bukan zona Windows): [awal, besok). */
export function rentangHari(sekarang: Date, zona: ZonaPraktik) {
  const hari = tanggalKey(sekarang, zona);
  return { hari, awal: awalHari(hari, zona), besok: awalHari(addHari(hari, 1), zona) };
}

/**
 * Definisi bersama untuk angka pemeriksaan di Dashboard, Rekam Medis, dan grafik 14 hari:
 * pemeriksaan batal tidak dihitung sebagai kunjungan; jumlahnya ditampilkan terpisah.
 */
export function pemeriksaanHariIni(awal: Date, besok: Date) {
  return { status: { not: "BATAL" }, waktuKunjungan: { gte: awal, lt: besok } } satisfies Prisma.PemeriksaanWhereInput;
}

export async function ringkasanPemeriksaan(sekarang = new Date()) {
  const { awal, besok } = rentangHari(sekarang, await zonaPraktik());
  const [kelompok, hariIni] = await Promise.all([
    db.pemeriksaan.groupBy({ by: ["status"], _count: { _all: true } }),
    db.pemeriksaan.count({ where: pemeriksaanHariIni(awal, besok) }),
  ]);
  const n = (s: string) => kelompok.find((k) => k.status === s)?._count._all ?? 0;
  const draf = n("DRAF");
  const final = n("FINAL");
  return { total: draf + final, draf, final, batal: n("BATAL"), hariIni };
}

export async function seriPasienBaru() {
  const zona = await zonaPraktik();
  const hari = tanggalKey(new Date(), zona);
  const awal = awalHari(addHari(hari, -(HARI_SERI - 1)), zona);
  const rows = await db.$queryRaw<{ hari: string; n: number }[]>`
    SELECT to_char((created_at AT TIME ZONE ${zona})::date, 'YYYY-MM-DD') AS hari, count(*)::int AS n
    FROM pasien WHERE created_at >= ${awal} GROUP BY 1`;
  return isi(rows, hari);
}

export async function seriPemeriksaan(status?: "DRAF" | "FINAL") {
  const zona = await zonaPraktik();
  const hari = tanggalKey(new Date(), zona);
  const awal = awalHari(addHari(hari, -(HARI_SERI - 1)), zona);
  const rows = status
    ? await db.$queryRaw<{ hari: string; n: number }[]>`
        SELECT to_char((waktu_kunjungan AT TIME ZONE ${zona})::date, 'YYYY-MM-DD') AS hari, count(*)::int AS n
        FROM pemeriksaan WHERE waktu_kunjungan >= ${awal} AND status::text = ${status} GROUP BY 1`
    : await db.$queryRaw<{ hari: string; n: number }[]>`
        SELECT to_char((waktu_kunjungan AT TIME ZONE ${zona})::date, 'YYYY-MM-DD') AS hari, count(*)::int AS n
        FROM pemeriksaan WHERE waktu_kunjungan >= ${awal} AND status <> 'BATAL' GROUP BY 1`;
  return isi(rows, hari);
}

export async function seriPembayaran() {
  const zona = await zonaPraktik();
  const hari = tanggalKey(new Date(), zona);
  const rows = await db.$queryRaw<{ hari: string; n: number }[]>`
    SELECT to_char(b.tanggal_bayar, 'YYYY-MM-DD') AS hari, coalesce(sum(b.nominal), 0)::float8 AS n
    FROM pembayaran b JOIN pemeriksaan p ON p.id = b.pemeriksaan_id
    WHERE p.status <> 'BATAL' AND b.tanggal_bayar >= ${addHari(hari, -(HARI_SERI - 1))}::date
    GROUP BY 1`;
  return isi(rows, hari);
}
