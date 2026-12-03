import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { angkaSebagaiTeks, tulisCsv, type NilaiCsv } from "@/lib/csv";
import {
  adaSensitif,
  BATAS_BARIS_EKSPOR,
  KOLOM_EKSPOR,
  namaBerkasEkspor,
  type DataEkspor,
  type PermintaanEkspor,
} from "@/lib/ekspor";
import { DomainError } from "@/lib/errors";
import { JENIS_KELAMIN, LABEL_STATUS_INFO, samarkanNik } from "@/lib/schemas/pasien";
import { STATUS_PEMERIKSAAN } from "@/lib/schemas/pemeriksaan";
import { LABEL_METODE, LABEL_STATUS_BAYAR, statusPembayaran, type MetodeBayar } from "@/lib/tagihan";
import { hitungUmur, isZonaPraktik, pecahZona, tanggalKey, ZONA_DEFAULT, type ZonaPraktik } from "@/lib/time";
import { catatAudit } from "../audit";
import { db } from "../db";
import { dariTanggal, wherePasien } from "../pasien/service";
import { profilPraktik } from "../profil";
import { whereRiwayat, type StatusRiwayat } from "../riwayat";

type Tx = Prisma.TransactionClient;
type Baris = Record<string, NilaiCsv>;

async function zonaPraktik(): Promise<ZonaPraktik> {
  const z = (await profilPraktik())?.zonaWaktu;
  return isZonaPraktik(z) ? z : ZONA_DEFAULT;
}

function statusPasien(p: PermintaanEkspor) {
  return (p.status || "aktif") as "aktif" | "nonaktif" | "semua";
}

/** Diagnosis, tindakan, dan pembayaran hanya dari kunjungan final; kunjungan batal tidak punya isi yang sah. */
async function wherePemeriksaan(p: PermintaanEkspor) {
  const status = (p.status || "histori") as StatusRiwayat;
  const hanyaFinal = p.data !== "kunjungan";
  const where = await whereRiwayat({
    q: p.q,
    status: hanyaFinal ? (status === "BATAL" ? "BATAL" : "FINAL") : status,
    periode: p.periode,
    pasienId: p.pasienId ?? undefined,
  });
  if (hanyaFinal && status === "BATAL") return { ...where, id: { in: [] } } satisfies Prisma.PemeriksaanWhereInput;
  return where;
}

function nik(n: string | null, lengkap: boolean): NilaiCsv {
  if (!n) return null;
  return lengkap ? angkaSebagaiTeks(n) : samarkanNik(n);
}

function info(status: keyof typeof LABEL_STATUS_INFO, isi: string | null) {
  return status === "ADA" ? (isi ?? LABEL_STATUS_INFO.ADA) : LABEL_STATUS_INFO[status];
}

const n = (v: bigint | null | undefined) => (v === null || v === undefined ? null : Number(v));

async function barisPasien(tx: Tx, p: PermintaanEkspor, zona: ZonaPraktik): Promise<Baris[]> {
  const { where } = wherePasien({ q: p.q, status: statusPasien(p) });
  if (p.pasienId) where.id = p.pasienId;
  const rows = await tx.pasien.findMany({
    where,
    orderBy: [{ nomorRm: "asc" }],
    take: BATAS_BARIS_EKSPOR + 1,
    select: {
      nomorRm: true,
      nama: true,
      nik: true,
      tempatLahir: true,
      tanggalLahir: true,
      jenisKelamin: true,
      alamat: true,
      pekerjaan: true,
      kontak: true,
      alergiStatus: true,
      alergi: true,
      riwayatPenyakitStatus: true,
      riwayatPenyakit: true,
      aktif: true,
      createdAt: true,
      jenisPasien: { select: { nama: true } },
      _count: { select: { pemeriksaan: { where: { status: { not: "BATAL" } } } } },
      pemeriksaan: {
        where: { status: { not: "BATAL" } },
        orderBy: { waktuKunjungan: "desc" },
        take: 1,
        select: { waktuKunjungan: true },
      },
    },
  });
  const sekarang = new Date();
  return rows.map((r) => {
    const lahir = dariTanggal(r.tanggalLahir);
    return {
      nomorRm: r.nomorRm,
      nama: r.nama,
      jenisKelamin: r.jenisKelamin ? JENIS_KELAMIN[r.jenisKelamin as keyof typeof JENIS_KELAMIN] : null,
      tanggalLahir: lahir,
      umur: hitungUmur(lahir, sekarang, zona)?.tahun ?? null,
      jenisPasien: r.jenisPasien.nama,
      status: r.aktif ? "Aktif" : "Nonaktif",
      terdaftar: tanggalKey(r.createdAt, zona),
      kunjunganTerakhir: r.pemeriksaan[0] ? tanggalKey(r.pemeriksaan[0].waktuKunjungan, zona) : null,
      jumlahKunjungan: r._count.pemeriksaan,
      tempatLahir: r.tempatLahir,
      pekerjaan: r.pekerjaan,
      nik: nik(r.nik, p.nikLengkap),
      kontak: r.kontak,
      alamat: r.alamat,
      alergi: info(r.alergiStatus, r.alergi),
      riwayatPenyakit: info(r.riwayatPenyakitStatus, r.riwayatPenyakit),
    };
  });
}

const PASIEN_KUNJUNGAN = { select: { nomorRm: true, nama: true, nik: true } } as const;

async function barisKunjungan(tx: Tx, p: PermintaanEkspor, zona: ZonaPraktik): Promise<Baris[]> {
  const rows = await tx.pemeriksaan.findMany({
    where: await wherePemeriksaan(p),
    orderBy: [{ waktuKunjungan: "asc" }, { id: "asc" }],
    take: BATAS_BARIS_EKSPOR + 1,
    select: {
      waktuKunjungan: true,
      status: true,
      nomorKunjungan: true,
      batalAlasan: true,
      pasien: PASIEN_KUNJUNGAN,
      pembayaran: { select: { nominal: true, total: true } },
      versiAktif: {
        select: {
          nomorVersi: true,
          jenis: true,
          disahkanAt: true,
          subjektif: true,
          objektif: true,
          rencanaPerawatan: true,
          diagnosis: { where: { peran: "UTAMA" }, select: { icdKode: true, icdNama: true } },
          tindakan: { select: { jumlah: true } },
        },
      },
    },
  });
  return rows.map((r) => {
    const w = pecahZona(r.waktuKunjungan, zona);
    const final = r.status === "FINAL";
    const v = final ? r.versiAktif : null;
    const bayar =
      final && r.pembayaran ? { total: n(r.pembayaran.total), nominal: Number(r.pembayaran.nominal) } : null;
    return {
      tanggal: w.tanggal,
      jam: w.jam,
      nomorRm: r.pasien.nomorRm,
      nama: r.pasien.nama,
      kunjunganKe: r.nomorKunjungan,
      status: STATUS_PEMERIKSAAN[r.status],
      versi: v?.nomorVersi ?? null,
      dikoreksi: v ? v.jenis === "KOREKSI" : null,
      diagnosisKode: v?.diagnosis[0]?.icdKode ?? null,
      diagnosisNama: v?.diagnosis[0]?.icdNama ?? null,
      jumlahTindakan: v ? v.tindakan.reduce((s, t) => s + t.jumlah, 0) : null,
      totalTagihan: bayar ? (bayar.total ?? bayar.nominal) : null,
      statusBayar: final ? (bayar ? LABEL_STATUS_BAYAR[statusPembayaran(bayar)] : "Belum diisi") : null,
      disahkan: v?.disahkanAt ? `${tanggalKey(v.disahkanAt, zona)} ${pecahZona(v.disahkanAt, zona).jam}` : null,
      alasanBatal: r.batalAlasan,
      nik: nik(r.pasien.nik, p.nikLengkap),
      subjektif: v?.subjektif ?? null,
      objektif: v?.objektif ?? null,
      rencana: v?.rencanaPerawatan ?? null,
    };
  });
}

async function barisDiagnosisAtauTindakan(
  tx: Tx,
  p: PermintaanEkspor,
  zona: ZonaPraktik,
  jenis: "diagnosis" | "tindakan",
): Promise<Baris[]> {
  const rows = await tx.pemeriksaan.findMany({
    where: await wherePemeriksaan(p),
    orderBy: [{ waktuKunjungan: "asc" }, { id: "asc" }],
    take: BATAS_BARIS_EKSPOR + 1,
    select: {
      waktuKunjungan: true,
      nomorKunjungan: true,
      pasien: PASIEN_KUNJUNGAN,
      versiAktif: {
        select: {
          nomorVersi: true,
          diagnosis:
            jenis === "diagnosis"
              ? { orderBy: { urutan: "asc" }, select: { peran: true, icdKode: true, icdNama: true } }
              : false,
          tindakan:
            jenis === "tindakan"
              ? { orderBy: { urutan: "asc" }, select: { nama: true, kodeIcd9cm: true, gigiFdi: true, jumlah: true } }
              : false,
        },
      },
    },
  });
  const hasil: Baris[] = [];
  for (const r of rows) {
    const v = r.versiAktif;
    if (!v) continue;
    const dasar = {
      tanggal: tanggalKey(r.waktuKunjungan, zona),
      nomorRm: r.pasien.nomorRm,
      nama: r.pasien.nama,
      kunjunganKe: r.nomorKunjungan,
      versi: v.nomorVersi,
      nik: nik(r.pasien.nik, p.nikLengkap),
    };
    if (jenis === "diagnosis")
      for (const d of v.diagnosis ?? [])
        hasil.push({
          ...dasar,
          peran: d.peran === "UTAMA" ? "Utama" : "Sekunder",
          kode: d.icdKode,
          namaDiagnosis: d.icdNama,
        });
    else
      for (const t of v.tindakan ?? [])
        hasil.push({ ...dasar, tindakan: t.nama, kodeIcd9cm: t.kodeIcd9cm, gigi: t.gigiFdi, jumlah: t.jumlah });
    if (hasil.length > BATAS_BARIS_EKSPOR) break;
  }
  return hasil;
}

async function barisPembayaran(tx: Tx, p: PermintaanEkspor, zona: ZonaPraktik): Promise<Baris[]> {
  const rows = await tx.pembayaran.findMany({
    where: { pemeriksaan: await wherePemeriksaan(p) },
    orderBy: [{ tanggalBayar: "asc" }, { nomorTransaksi: "asc" }],
    take: BATAS_BARIS_EKSPOR + 1,
    select: {
      nomorTransaksi: true,
      tanggalBayar: true,
      nominal: true,
      subtotal: true,
      potongan: true,
      potonganAlasan: true,
      total: true,
      uangDiterima: true,
      metode: true,
      metodeKeterangan: true,
      catatan: true,
      pemeriksaan: {
        select: {
          nomorKunjungan: true,
          waktuKunjungan: true,
          pasien: PASIEN_KUNJUNGAN,
          _count: { select: { pembayaranRevisi: true } },
        },
      },
    },
  });
  return rows.map((r) => {
    const total = n(r.total);
    const nominal = Number(r.nominal);
    const metode = r.metode ? LABEL_METODE[r.metode as MetodeBayar] : null;
    return {
      tanggalBayar: dariTanggal(r.tanggalBayar),
      nomorTransaksi: r.nomorTransaksi,
      nomorRm: r.pemeriksaan.pasien.nomorRm,
      nama: r.pemeriksaan.pasien.nama,
      kunjunganKe: r.pemeriksaan.nomorKunjungan,
      tanggalKunjungan: tanggalKey(r.pemeriksaan.waktuKunjungan, zona),
      subtotal: n(r.subtotal),
      potongan: n(r.potongan),
      total: total ?? nominal,
      dibayar: nominal,
      diterima: n(r.uangDiterima),
      metode: metode && r.metodeKeterangan ? `${metode} (${r.metodeKeterangan})` : metode,
      statusBayar: LABEL_STATUS_BAYAR[statusPembayaran({ total, nominal })],
      diubahSetelahFinal: r.pemeriksaan._count.pembayaranRevisi > 0,
      alasanPotongan: r.potonganAlasan,
      catatan: r.catatan,
      nik: nik(r.pemeriksaan.pasien.nik, p.nikLengkap),
    };
  });
}

/** Semua baris dibaca dalam satu transaksi REPEATABLE READ: satu titik waktu walau autosave berjalan. */
async function ambilBaris(p: PermintaanEkspor) {
  const zona = await zonaPraktik();
  const baris = await db.$transaction(
    (tx) => {
      switch (p.data) {
        case "pasien":
          return barisPasien(tx, p, zona);
        case "kunjungan":
          return barisKunjungan(tx, p, zona);
        case "diagnosis":
        case "tindakan":
          return barisDiagnosisAtauTindakan(tx, p, zona, p.data);
        case "pembayaran":
          return barisPembayaran(tx, p, zona);
      }
    },
    { isolationLevel: "RepeatableRead", timeout: 120_000, maxWait: 10_000 },
  );
  if (baris.length > BATAS_BARIS_EKSPOR)
    throw new DomainError(
      "VALIDASI",
      `Lebih dari ${BATAS_BARIS_EKSPOR.toLocaleString("id-ID")} baris. Persempit periode atau filter.`,
    );
  return { baris, zona };
}

export async function buatCsv(p: PermintaanEkspor) {
  const { baris, zona } = await ambilBaris(p);
  const kolom = KOLOM_EKSPOR[p.data].filter((x) => p.kolom.includes(x.kode));
  const isi = tulisCsv(
    kolom.map((x) => x.label),
    baris.map((b) => kolom.map((x) => b[x.kode])),
    p.pemisah,
  );
  return { isi, jumlah: baris.length, zona };
}

/** Jumlah baris dan pasien untuk pratinjau di dialog, dengan filter yang sama seperti berkas. */
export async function hitungEkspor(p: PermintaanEkspor) {
  if (p.data === "pasien") {
    const { where } = wherePasien({ q: p.q, status: statusPasien(p) });
    if (p.pasienId) where.id = p.pasienId;
    const jumlah = await db.pasien.count({ where });
    return { baris: jumlah, pasien: jumlah };
  }
  const where = await wherePemeriksaan(p);
  const [pasien, baris] = await Promise.all([
    db.pemeriksaan.findMany({ where, distinct: ["pasienId"], select: { pasienId: true } }).then((r) => r.length),
    p.data === "kunjungan"
      ? db.pemeriksaan.count({ where })
      : p.data === "diagnosis"
        ? db.diagnosis.count({ where: { versi: { aktifUntuk: { is: where } } } })
        : p.data === "tindakan"
          ? db.tindakan.count({ where: { versi: { aktifUntuk: { is: where } } } })
          : db.pembayaran.count({ where: { pemeriksaan: where } }),
  ]);
  return { baris, pasien };
}

/* Permintaan yang sudah disetujui (sesi, validasi, kata sandi) menunggu proses utama menulis berkas. */

type Antrean = { p: PermintaanEkspor; nama: string; dibuat: number; jumlah?: number };
const UMUR_ANTREAN_MS = 10 * 60_000;

function antrean(): Map<string, Antrean> {
  const g = globalThis as { __bdEkspor?: Map<string, Antrean> };
  g.__bdEkspor ??= new Map();
  for (const [k, v] of g.__bdEkspor) if (Date.now() - v.dibuat > UMUR_ANTREAN_MS) g.__bdEkspor.delete(k);
  return g.__bdEkspor;
}

export async function siapkanEkspor(p: PermintaanEkspor) {
  const zona = await zonaPraktik();
  const rm = p.pasienId
    ? (await db.pasien.findUnique({ where: { id: p.pasienId }, select: { nomorRm: true } }))?.nomorRm
    : null;
  if (p.pasienId && !rm) throw new DomainError("TIDAK_DITEMUKAN", "Pasien tidak ditemukan.");
  const token = randomUUID();
  const nama = namaBerkasEkspor(p, tanggalKey(new Date(), zona), rm);
  antrean().set(token, { p, nama, dibuat: Date.now() });
  return { token, nama };
}

/** Dipanggil proses utama setelah pengguna memilih lokasi: isi berkas dibuat saat itu. */
export async function isiEkspor(token: string) {
  const a = antrean().get(token);
  if (!a) throw new DomainError("TIDAK_DITEMUKAN", "Permintaan ekspor kedaluwarsa. Ulangi ekspor.");
  const { isi, jumlah } = await buatCsv(a.p);
  a.jumlah = jumlah;
  return isi;
}

export function batalkanEkspor(token: string) {
  antrean().delete(token);
}

export function ringkasanAuditEkspor(p: PermintaanEkspor) {
  return {
    data: p.data,
    format: "csv",
    kolom: p.kolom,
    sensitif: adaSensitif(p.data, p.kolom),
    nikLengkap: p.kolom.includes("nik") && p.nikLengkap,
    filter: {
      status: p.status || (p.data === "pasien" ? "aktif" : "histori"),
      periode: p.periode,
      pencarian: p.q ? true : false,
      satuPasien: !!p.pasienId,
    },
  };
}

/** Audit setelah berkas tertulis: tanpa isi data pasien, dengan hash untuk memeriksa keaslian salinan. */
export async function selesaikanEkspor(token: string, berkas: { nama: string; ukuran: number; sha256: string }) {
  const a = antrean().get(token);
  if (!a) throw new DomainError("TIDAK_DITEMUKAN", "Permintaan ekspor kedaluwarsa.");
  antrean().delete(token);
  await catatAudit({
    aksi: "ekspor.csv",
    entitas: a.p.pasienId ? "pasien" : "ekspor",
    entitasId: a.p.pasienId ?? undefined,
    ringkasan: {
      ...ringkasanAuditEkspor(a.p),
      baris: a.jumlah ?? null,
      berkas: berkas.nama,
      ukuran: berkas.ukuran,
      sha256: berkas.sha256,
    },
  });
}

export function sha256(isi: string | Buffer) {
  return createHash("sha256").update(isi).digest("hex");
}

export type { DataEkspor };
