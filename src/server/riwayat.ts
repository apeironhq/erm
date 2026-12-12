import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { rentangTanggal, type FilterPeriode, type Periode } from "@/lib/periode";
import { addHari, awalHari, isZonaPraktik, tanggalKey, ZONA_DEFAULT, type ZonaPraktik } from "@/lib/time";
import { daftarConsent } from "./consent/service";
import { db } from "./db";
import { dariTanggal } from "./pasien/service";
import { ambilPembayaran } from "./pembayaran/service";
import { ambilOdontogram } from "./pemeriksaan/odontogram";
import { profilPraktik } from "./profil";
import { polaLiteral } from "@/lib/cari";

export type StatusRiwayat = "FINAL" | "BATAL" | "DRAF" | "histori" | "semua";

export type FilterRiwayat = {
  q?: string;
  status: StatusRiwayat;
  periode: Periode;
  dari?: string | null;
  sampai?: string | null;
  pasienId?: string;
  cursor?: string | null;
  ukuran?: number;
};

export const UKURAN_RIWAYAT = 25;

async function zonaPraktik(): Promise<ZonaPraktik> {
  const z = (await profilPraktik())?.zonaWaktu;
  return isZonaPraktik(z) ? z : ZONA_DEFAULT;
}

/** Batas waktu [gte, lt) untuk periode di zona praktik; null bila tidak dibatasi. */
export async function waktuPeriode(
  f: Pick<FilterPeriode, "periode"> & Partial<FilterPeriode>,
): Promise<{ gte?: Date; lt?: Date } | null> {
  if (f.periode === "semua") return null;
  const zona = await zonaPraktik();
  const r = rentangTanggal(
    { periode: f.periode, dari: f.dari ?? null, sampai: f.sampai ?? null },
    tanggalKey(new Date(), zona),
  );
  const batas: { gte?: Date; lt?: Date } = {};
  if (r.dari) batas.gte = awalHari(r.dari, zona);
  if (r.sampai) batas.lt = awalHari(addHari(r.sampai, 1), zona);
  return batas.gte || batas.lt ? batas : null;
}

/** Filter daftar Riwayat; dipakai juga oleh ekspor agar isi berkas sama dengan yang terlihat. */
export async function whereRiwayat(
  f: Pick<FilterRiwayat, "q" | "status" | "periode" | "dari" | "sampai" | "pasienId">,
) {
  const where: Prisma.PemeriksaanWhereInput = {};
  if (f.status === "histori") where.status = { in: ["FINAL", "BATAL"] };
  else if (f.status !== "semua") where.status = f.status;
  if (f.pasienId) where.pasienId = f.pasienId;
  const waktu = await waktuPeriode(f);
  if (waktu) where.waktuKunjungan = waktu;
  const q = f.q?.trim();
  if (q) {
    const pola = polaLiteral(q);
    where.pasien = {
      OR: [{ nama: { contains: pola, mode: "insensitive" } }, { nomorRm: { startsWith: pola, mode: "insensitive" } }],
    };
  }
  return where;
}

export async function daftarRiwayat(f: FilterRiwayat) {
  const ukuran = f.ukuran ?? UKURAN_RIWAYAT;
  const where = await whereRiwayat(f);
  const rows = await db.pemeriksaan.findMany({
    where,
    orderBy: [{ waktuKunjungan: "desc" }, { id: "desc" }],
    take: ukuran + 1,
    ...(f.cursor ? { cursor: { id: f.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      waktuKunjungan: true,
      status: true,
      nomorKunjungan: true,
      batalAlasan: true,
      pasien: { select: { id: true, nama: true, nomorRm: true } },
      versiAktif: {
        select: {
          nomorVersi: true,
          jenis: true,
          disahkanAt: true,
          diagnosis: { where: { peran: "UTAMA" }, select: { icdKode: true, icdNama: true } },
          tindakan: { orderBy: { urutan: "asc" }, select: { nama: true, jumlah: true } },
          tindakLanjut: { select: { tanggalKontrol: true, tidakAda: true } },
        },
      },
      versi: { where: { status: "DRAF", jenis: "KOREKSI" }, select: { id: true } },
    },
  });
  const lebih = rows.length > ukuran;
  const data = (lebih ? rows.slice(0, ukuran) : rows).map((r) => ({
    id: r.id,
    waktuKunjungan: r.waktuKunjungan,
    status: r.status,
    nomorKunjungan: r.nomorKunjungan,
    batalAlasan: r.batalAlasan,
    pasien: r.pasien,
    nomorVersi: r.versiAktif?.nomorVersi ?? 1,
    dikoreksi: r.versiAktif?.jenis === "KOREKSI",
    disahkanAt: r.versiAktif?.disahkanAt ?? null,
    koreksiDraf: r.versi.length > 0,
    diagnosisUtama: r.versiAktif?.diagnosis[0] ?? null,
    tindakan: r.versiAktif?.tindakan ?? [],
    tanggalKontrol: r.versiAktif?.tindakLanjut?.tanggalKontrol
      ? dariTanggal(r.versiAktif.tindakLanjut.tanggalKontrol)
      : null,
  }));
  return { data, berikutnya: lebih ? data[data.length - 1].id : null };
}

export type BarisRiwayat = Awaited<ReturnType<typeof daftarRiwayat>>["data"][number];

export type SnapshotIdentitas = {
  nama: string;
  nomorRm: string;
  nik: string | null;
  tempatLahir: string | null;
  tanggalLahir: string;
  jenisKelamin: string | null;
  alamat: string | null;
  kontak: string | null;
  statusPernikahan: string | null;
  jenisPasien: string;
  alergiStatus: string;
  alergi: string | null;
  riwayatPenyakitStatus: string;
  riwayatPenyakit: string | null;
  umurSaatKunjungan: { tahun: number; bulan: number } | null;
};

export type SnapshotDokter = { nama: string; str: string | null; sip: string | null; namaPraktik: string };

export async function detailRiwayat(pemeriksaanId: string, nomorVersi: number | null, opsi?: { draf?: boolean }) {
  const p = await db.pemeriksaan.findUnique({
    where: { id: pemeriksaanId },
    select: {
      id: true,
      status: true,
      nomorKunjungan: true,
      waktuKunjungan: true,
      batalAlasan: true,
      batalAt: true,
      versiAktifId: true,
      pasien: {
        select: {
          id: true,
          nama: true,
          nomorRm: true,
          nik: true,
          tempatLahir: true,
          tanggalLahir: true,
          jenisKelamin: true,
          alamat: true,
          kontak: true,
          statusPernikahan: true,
          alergiStatus: true,
          alergi: true,
          riwayatPenyakitStatus: true,
          riwayatPenyakit: true,
          jenisPasien: { select: { nama: true } },
        },
      },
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
        },
      },
    },
  });
  if (!p) return null;
  const draf = p.status === "DRAF";
  if (draf ? !opsi?.draf : !p.versiAktifId) return null;
  const sah = draf
    ? p.versi.filter((v) => v.status === "DRAF").slice(-1)
    : p.versi.filter(
        (v) =>
          v.status === "DISAHKAN" || v.status === "DIGANTIKAN" || (p.status === "BATAL" && v.id === p.versiAktifId),
      );
  const dipilih =
    (nomorVersi !== null ? sah.find((v) => v.nomorVersi === nomorVersi) : undefined) ??
    sah.find((v) => v.id === p.versiAktifId) ??
    sah[sah.length - 1];
  if (!dipilih) return null;
  const isi = await db.pemeriksaanVersi.findUniqueOrThrow({
    where: { id: dipilih.id },
    select: {
      subjektif: true,
      objektif: true,
      rencanaPerawatan: true,
      riwayatDikonfirmasiAt: true,
      snapshotIdentitas: true,
      snapshotDokter: true,
      diagnosis: {
        orderBy: { urutan: "asc" },
        select: { icdKode: true, icdNama: true, peran: true, icdSumberId: true },
      },
      tindakLanjut: { select: { tidakAda: true, instruksi: true, tanggalKontrol: true } },
      tindakan: {
        orderBy: { urutan: "asc" },
        select: { nama: true, jumlah: true, gigiFdi: true, memerlukanConsent: true, kodeIcd9cm: true },
      },
    },
  });
  const [odontogram, consent, bayar] = await Promise.all([
    ambilOdontogram(dipilih.id),
    daftarConsent(p.id),
    ambilPembayaran(p.id),
  ]);
  const pengganti = p.versi.find((v) => v.koreksiDariVersiId === dipilih.id && v.status !== "DIBUANG");
  return {
    pemeriksaan: {
      id: p.id,
      status: p.status,
      nomorKunjungan: p.nomorKunjungan,
      waktuKunjungan: p.waktuKunjungan.toISOString(),
      batalAlasan: p.batalAlasan,
      batalAt: p.batalAt?.toISOString() ?? null,
    },
    pasienTerkini: {
      ...p.pasien,
      tanggalLahir: dariTanggal(p.pasien.tanggalLahir),
      jenisPasien: p.pasien.jenisPasien.nama,
    },
    versiDaftar: sah.map((v) => ({
      nomor: v.nomorVersi,
      jenis: v.jenis,
      status: v.status,
      disahkanAt: v.disahkanAt?.toISOString() ?? null,
      koreksiAlasan: v.koreksiAlasan,
    })),
    versi: {
      nomor: dipilih.nomorVersi,
      jenis: dipilih.jenis,
      status: dipilih.status,
      disahkanAt: dipilih.disahkanAt?.toISOString() ?? null,
      koreksiAlasan: dipilih.koreksiAlasan,
      digantikanOleh: pengganti
        ? { nomor: pengganti.nomorVersi, disahkanAt: pengganti.disahkanAt?.toISOString() ?? null }
        : null,
    },
    snapshotIdentitas: isi.snapshotIdentitas as SnapshotIdentitas | null,
    snapshotDokter: isi.snapshotDokter as SnapshotDokter | null,
    isi: {
      subjektif: isi.subjektif,
      objektif: isi.objektif,
      rencanaPerawatan: isi.rencanaPerawatan,
      riwayatDikonfirmasi: !!isi.riwayatDikonfirmasiAt,
      diagnosis: isi.diagnosis,
      tindakLanjut: isi.tindakLanjut
        ? {
            ...isi.tindakLanjut,
            tanggalKontrol: isi.tindakLanjut.tanggalKontrol ? dariTanggal(isi.tindakLanjut.tanggalKontrol) : null,
          }
        : null,
      tindakan: isi.tindakan,
    },
    odontogram,
    consent,
    pembayaran: bayar.pembayaran,
    riwayatPembayaran: bayar.riwayat,
  };
}

export type DetailRiwayat = NonNullable<Awaited<ReturnType<typeof detailRiwayat>>>;
