import "server-only";
import { susunRantai } from "@/lib/consent";
import { JENIS_DOKUMEN, namaBerkasDokumen, type JenisDokumen } from "@/lib/dokumen";
import { daftarDokumenPemeriksaan } from "@/lib/menu-dokumen";
import { tanggalKey } from "@/lib/time";
import { tulisAudit } from "./audit";
import { catatLaporan, infoLaporan } from "./ekspor/laporan";
import { zonaPraktik } from "./ekspor/service";
import { tandaTanganConsent } from "./consent/service";
import { db } from "./db";
import { dariTanggal } from "./pasien/service";
import { kamusKondisi } from "./pemeriksaan/odontogram";
import { logoPraktik, profilPraktik } from "./profil";
import { detailRiwayat, type DetailRiwayat } from "./riwayat";

export type StatusDokumen = "DRAF" | "FINAL" | "BATAL" | "DIGANTIKAN";

export type KopDokumen = {
  namaPraktik: string;
  alamatPraktik: string;
  teleponPraktik: string | null;
  logo: string | null;
  namaDokter: string;
  str: string | null;
  sip: string | null;
  zona: string;
};

export async function kop(): Promise<KopDokumen | null> {
  const [p, l] = await Promise.all([profilPraktik(), logoPraktik()]);
  if (!p) return null;
  return {
    namaPraktik: p.namaPraktik,
    alamatPraktik: p.alamatPraktik,
    teleponPraktik: p.teleponPraktik,
    logo: l?.logo && l.logoMime ? `data:${l.logoMime};base64,${Buffer.from(l.logo).toString("base64")}` : null,
    namaDokter: p.namaDokter,
    str: p.str,
    sip: p.sip,
    zona: p.zonaWaktu,
  };
}

export function statusDokumen(d: DetailRiwayat): StatusDokumen {
  if (d.pemeriksaan.status === "DRAF") return "DRAF";
  if (d.pemeriksaan.status === "BATAL") return "BATAL";
  if (d.versi.status === "DIGANTIKAN") return "DIGANTIKAN";
  return "FINAL";
}

async function tandaTangan(ids: string[]) {
  const hasil = new Map<string, string>();
  await Promise.all(
    ids.map(async (id) => {
      const png = await tandaTanganConsent(id);
      if (png) hasil.set(id, `data:image/png;base64,${Buffer.from(png).toString("base64")}`);
    }),
  );
  return hasil;
}

export async function muatDokumenPemeriksaan(id: string, versi: number | null) {
  const [d, k, kamus] = await Promise.all([detailRiwayat(id, versi, { draf: true }), kop(), kamusKondisi()]);
  if (!d || !k) return null;
  return { d, kop: k, kamus, status: statusDokumen(d) };
}

export async function muatDokumenConsent(consentId: string) {
  const c = await db.consent.findUnique({ where: { id: consentId }, select: { pemeriksaanId: true } });
  if (!c) return null;
  const dasar = await muatDokumenPemeriksaan(c.pemeriksaanId, null);
  if (!dasar) return null;
  const rantai = susunRantai(dasar.d.consent).find((r) => r.urutan.some((x) => x.id === consentId));
  if (!rantai) return null;
  const ttd = await tandaTangan(rantai.urutan.filter((x) => x.adaTandaTangan).map((x) => x.id));
  return { ...dasar, rantai, ttd };
}

export async function muatDokumenPasien(pasienId: string) {
  const [p, k] = await Promise.all([
    db.pasien.findUnique({
      where: { id: pasienId },
      select: {
        id: true,
        nomorRm: true,
        nama: true,
        nik: true,
        tempatLahir: true,
        tanggalLahir: true,
        jenisKelamin: true,
        alamat: true,
        agama: true,
        pekerjaan: true,
        statusPernikahan: true,
        kontak: true,
        alergiStatus: true,
        alergi: true,
        riwayatPenyakitStatus: true,
        riwayatPenyakit: true,
        aktif: true,
        dinonaktifkanAlasan: true,
        createdAt: true,
        updatedAt: true,
        jenisPasien: { select: { nama: true } },
        pemeriksaan: {
          orderBy: { waktuKunjungan: "asc" },
          select: {
            id: true,
            nomorKunjungan: true,
            waktuKunjungan: true,
            status: true,
            versiAktif: {
              select: {
                nomorVersi: true,
                jenis: true,
                disahkanAt: true,
                snapshotDokter: true,
                diagnosis: { orderBy: { urutan: "asc" }, select: { icdKode: true, icdNama: true, peran: true } },
                tindakan: { orderBy: { urutan: "asc" }, select: { nama: true, jumlah: true, gigiFdi: true } },
                tindakLanjut: { select: { tidakAda: true, tanggalKontrol: true } },
              },
            },
          },
        },
      },
    }),
    kop(),
  ]);
  if (!p || !k) return null;
  return {
    kop: k,
    pasien: {
      ...p,
      tanggalLahir: dariTanggal(p.tanggalLahir),
      jenisPasien: p.jenisPasien.nama,
      pemeriksaan: p.pemeriksaan.map((x) => ({
        ...x,
        versiAktif: x.versiAktif
          ? {
              ...x.versiAktif,
              snapshotDokter: x.versiAktif.snapshotDokter as { nama: string } | null,
              tindakLanjut: x.versiAktif.tindakLanjut
                ? {
                    tidakAda: x.versiAktif.tindakLanjut.tidakAda,
                    tanggalKontrol: x.versiAktif.tindakLanjut.tanggalKontrol
                      ? dariTanggal(x.versiAktif.tindakLanjut.tanggalKontrol)
                      : null,
                  }
                : null,
            }
          : null,
      })),
    },
  };
}

/** Batas kunjungan dalam satu salinan agar PDF tetap dapat dibuat dalam batas waktu. */
export const BATAS_SALINAN = 300;

/**
 * Salinan rekam medis lengkap (EXPORT_AUDIT.md E7): identitas pasien lalu isi setiap kunjungan final dari
 * versi berlaku, berurutan dari yang terlama. Draf dan kunjungan batal tidak termasuk, hanya disebut jumlahnya.
 */
export async function muatSalinanRekamMedis(pasienId: string) {
  const [pasien, kamus, kunjungan] = await Promise.all([
    muatDokumenPasien(pasienId),
    kamusKondisi(),
    db.pemeriksaan.findMany({
      where: { pasienId, status: "FINAL" },
      orderBy: [{ waktuKunjungan: "asc" }, { id: "asc" }],
      take: BATAS_SALINAN + 1,
      select: { id: true },
    }),
  ]);
  if (!pasien) return null;
  const terpotong = kunjungan.length > BATAS_SALINAN;
  const isi: DetailRiwayat[] = [];
  for (const k of kunjungan.slice(0, BATAS_SALINAN)) {
    const d = await detailRiwayat(k.id, null);
    if (d) isi.push(d);
  }
  const batal = pasien.pasien.pemeriksaan.filter((x) => x.status === "BATAL").length;
  const draf = pasien.pasien.pemeriksaan.filter((x) => x.status === "DRAF").length;
  return { ...pasien, kamus, kunjungan: isi, batal, draf, terpotong };
}

export type DataSalinanRekamMedis = NonNullable<Awaited<ReturnType<typeof muatSalinanRekamMedis>>>;

export type DataDokumenPasien = NonNullable<Awaited<ReturnType<typeof muatDokumenPasien>>>;
export type DataDokumenPemeriksaan = NonNullable<Awaited<ReturnType<typeof muatDokumenPemeriksaan>>>;
export type DataDokumenConsent = NonNullable<Awaited<ReturnType<typeof muatDokumenConsent>>>;

export type AksiDokumen = "pratinjau" | "cetak" | "pdf";

export async function catatDokumen(jenis: JenisDokumen, id: string, aksi: AksiDokumen, versi: number | null) {
  const cakupan = JENIS_DOKUMEN[jenis].cakupan;
  if (cakupan === "laporan") {
    await catatLaporan(id, aksi);
    return;
  }
  await db.$transaction((tx) =>
    tulisAudit(tx, {
      aksi: `dokumen.${aksi}`,
      entitas: cakupan,
      entitasId: id,
      ringkasan: { jenis, judul: JENIS_DOKUMEN[jenis].judul, ...(versi ? { versi } : {}) },
    }),
  );
}

export type InfoPratinjau = {
  judul: string;
  keterangan: string;
  namaBerkas: string;
  kembali: string;
  tersedia: boolean;
  alasanTidakTersedia: string | null;
};

export async function infoPratinjau(
  jenis: JenisDokumen,
  id: string,
  versi: number | null,
): Promise<InfoPratinjau | null> {
  const judul = JENIS_DOKUMEN[jenis].judul;
  const cakupan = JENIS_DOKUMEN[jenis].cakupan;
  if (cakupan === "laporan") return infoLaporan(id);
  // Tanggal di nama berkas mengikuti zona praktik, bukan UTC, agar dokumen pagi hari tidak bertanggal kemarin.
  const zona = await zonaPraktik();
  const hariIni = tanggalKey(new Date(), zona);
  if (cakupan === "pasien") {
    const p = await db.pasien.findUnique({ where: { id }, select: { nama: true, nomorRm: true } });
    if (!p) return null;
    return {
      judul,
      keterangan: `${p.nama} · ${p.nomorRm}`,
      namaBerkas: namaBerkasDokumen(jenis, p.nomorRm, hariIni),
      kembali: `/pasien/${id}`,
      tersedia: true,
      alasanTidakTersedia: null,
    };
  }
  const pemeriksaanId =
    cakupan === "consent"
      ? (await db.consent.findUnique({ where: { id }, select: { pemeriksaanId: true } }))?.pemeriksaanId
      : id;
  if (!pemeriksaanId) return null;
  const p = await db.pemeriksaan.findUnique({
    where: { id: pemeriksaanId },
    select: {
      status: true,
      nomorKunjungan: true,
      waktuKunjungan: true,
      pasien: { select: { nama: true, nomorRm: true } },
      pembayaran: { select: { nominal: true } },
    },
  });
  if (!p) return null;
  const tanggal = tanggalKey(p.waktuKunjungan, zona);
  const kosongBayar = jenis === "pembayaran" && !p.pembayaran;
  const batalTertutup = p.status === "BATAL" && jenis !== "rekam-medis" && jenis !== "consent";
  return {
    judul,
    keterangan: `${p.pasien.nama} · ${p.pasien.nomorRm} · kunjungan ke-${p.nomorKunjungan}${versi ? ` · versi ${versi}` : ""}`,
    namaBerkas: namaBerkasDokumen(jenis, p.pasien.nomorRm, tanggal),
    kembali:
      p.status === "DRAF"
        ? `/rekam-medis/${pemeriksaanId}`
        : `/riwayat/${pemeriksaanId}${versi ? `?versi=${versi}` : ""}`,
    tersedia: !kosongBayar && !batalTertutup,
    alasanTidakTersedia: batalTertutup
      ? "Kunjungan ini dibatalkan. Hanya rekam medis yang dapat dibuka."
      : kosongBayar
        ? "Pembayaran untuk kunjungan ini belum diisi."
        : null,
  };
}

export type { ItemMenuDokumen } from "@/lib/menu-dokumen";

export function menuDokumenPemeriksaan(d: DetailRiwayat, versiDipilih: number | null) {
  return daftarDokumenPemeriksaan(
    {
      id: d.pemeriksaan.id,
      adaOdontogram: !!d.odontogram.dentisi,
      adaTindakan: d.isi.tindakan.length > 0,
      adaPembayaran: !!d.pembayaran,
      consent: d.consent,
      drafConsentAktif: false,
      batal: d.pemeriksaan.status === "BATAL",
    },
    versiDipilih,
  );
}

export async function muatDokumenKuitansi(pemeriksaanId: string) {
  const dasar = await muatDokumenPemeriksaan(pemeriksaanId, null);
  if (!dasar?.d.pembayaran || dasar.d.pemeriksaan.status === "BATAL") return null;
  const [{ n }] = await db.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM audit_log
    WHERE aksi = 'dokumen.cetak' AND entitas_id = ${pemeriksaanId} AND ringkasan->>'jenis' = 'pembayaran'`;
  return { ...dasar, pembayaran: dasar.d.pembayaran, sudahDicetak: n };
}

export type DataDokumenKuitansi = NonNullable<Awaited<ReturnType<typeof muatDokumenKuitansi>>>;
