import "server-only";
import { addHari, awalHari, isZonaPraktik, ZONA_DEFAULT, type ZonaPraktik } from "@/lib/time";
import { db } from "./db";
import { dariTanggal, keTanggal } from "./pasien/service";
import { profilPraktik } from "./profil";
import { pemeriksaanHariIni, rentangHari } from "./statistik";

export const HARI_TREN = 14;
export const HARI_KONTROL = 30;

export async function ringkasanDashboard(sekarang = new Date()) {
  const z = (await profilPraktik())?.zonaWaktu;
  const zona: ZonaPraktik = isZonaPraktik(z) ? z : ZONA_DEFAULT;
  const { hari, awal, besok } = rentangHari(sekarang, zona);
  const awalTren = awalHari(addHari(hari, -(HARI_TREN - 1)), zona);

  const [[pasien], hariIni, draf, bayar, trenRows, terbaru, kontrol, bayarKemarin, kemarin] = await Promise.all([
    // Jumlah pasien aktif dan pasien baru 30 hari dalam satu kali baca tabel (PERFORMANCE_AUDIT P3).
    db.$queryRaw<{ aktif: number; baru: number }[]>`
      SELECT count(*) FILTER (WHERE aktif)::int AS aktif,
        count(*) FILTER (WHERE created_at >= ${awalHari(addHari(hari, -29), zona)})::int AS baru
      FROM pasien`,
    db.pemeriksaan.count({ where: pemeriksaanHariIni(awal, besok) }),
    db.pemeriksaan.count({ where: { status: "DRAF" } }),
    db.pembayaran.aggregate({
      where: { tanggalBayar: keTanggal(hari), pemeriksaan: { status: { not: "BATAL" } } },
      _sum: { nominal: true },
      _count: true,
    }),
    db.$queryRaw<{ hari: string; jumlah: number; final: number }[]>`
      SELECT to_char((waktu_kunjungan AT TIME ZONE ${zona})::date, 'YYYY-MM-DD') AS hari, count(*)::int AS jumlah,
        count(*) FILTER (WHERE status = 'FINAL')::int AS final
      FROM pemeriksaan
      WHERE status <> 'BATAL' AND waktu_kunjungan >= ${awalTren} AND waktu_kunjungan < ${besok}
      GROUP BY 1`,
    db.pemeriksaan.findMany({
      orderBy: [{ waktuKunjungan: "desc" }, { id: "desc" }],
      take: 8,
      select: {
        id: true,
        waktuKunjungan: true,
        status: true,
        pasien: { select: { id: true, nama: true, nomorRm: true } },
        versi: { where: { status: "DRAF", jenis: "KOREKSI" }, select: { id: true } },
      },
    }),
    db.tindakLanjut.findMany({
      where: {
        tanggalKontrol: { gte: keTanggal(hari), lte: keTanggal(addHari(hari, HARI_KONTROL)) },
        versi: { aktifUntuk: { status: { not: "BATAL" } } },
      },
      orderBy: [{ tanggalKontrol: "asc" }],
      take: 8,
      select: {
        tanggalKontrol: true,
        instruksi: true,
        versi: {
          select: {
            aktifUntuk: { select: { id: true, pasien: { select: { id: true, nama: true, nomorRm: true } } } },
          },
        },
      },
    }),
    db.pembayaran.aggregate({
      where: { tanggalBayar: keTanggal(addHari(hari, -1)), pemeriksaan: { status: { not: "BATAL" } } },
      _sum: { nominal: true },
    }),
    db.pemeriksaan.count({
      where: { status: { not: "BATAL" }, waktuKunjungan: { gte: awalHari(addHari(hari, -1), zona), lt: awal } },
    }),
  ]);

  const peta = new Map(trenRows.map((r) => [r.hari, r]));
  const tren = Array.from({ length: HARI_TREN }, (_, i) => {
    const h = addHari(hari, i - (HARI_TREN - 1));
    return { hari: h, jumlah: peta.get(h)?.jumlah ?? 0, final: peta.get(h)?.final ?? 0 };
  });

  return {
    zona,
    hari,
    totalPasien: pasien!.aktif,
    pemeriksaanHariIni: hariIni,
    draf,
    pembayaranHariIni: Number(bayar._sum.nominal ?? 0),
    jumlahPembayaranHariIni: bayar._count,
    pasienBaru30: pasien!.baru,
    pembayaranKemarin: Number(bayarKemarin._sum.nominal ?? 0),
    pemeriksaanKemarin: kemarin,
    tren,
    terbaru: terbaru.map((t) => ({
      id: t.id,
      waktuKunjungan: t.waktuKunjungan,
      status: t.status,
      koreksiDraf: t.versi.length > 0,
      pasien: t.pasien,
    })),
    kontrol: kontrol.flatMap((k) =>
      k.versi.aktifUntuk && k.tanggalKontrol
        ? [
            {
              tanggal: dariTanggal(k.tanggalKontrol),
              instruksi: k.instruksi,
              pemeriksaanId: k.versi.aktifUntuk.id,
              pasien: k.versi.aktifUntuk.pasien,
            },
          ]
        : [],
    ),
  };
}

export type RingkasanDashboard = Awaited<ReturnType<typeof ringkasanDashboard>>;
