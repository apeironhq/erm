import "server-only";
import { addHari, awalHari, isZonaPraktik, tanggalKey, ZONA_DEFAULT, type ZonaPraktik } from "@/lib/time";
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
