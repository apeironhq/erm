import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { labelTindakan, susunRantai, type KeputusanConsent, type TautanTindakan } from "@/lib/consent";
import { DomainError } from "@/lib/errors";
import { lengkap, periksaKelengkapan, type ItemKelengkapan } from "@/lib/kelengkapan";
import { LABEL_STATUS_GIGI } from "@/lib/odontogram";
import { hitungUmur, isZonaPraktik, ZONA_DEFAULT } from "@/lib/time";
import { tulisAudit } from "../audit";
import { antreSatusehat } from "../satusehat/service";
import { db } from "../db";
import { dariTanggal } from "../pasien/service";
import { versiKerja } from "./versi";

type Tx = Prisma.TransactionClient;

const ISI_VERSI = {
  diagnosis: { orderBy: { urutan: "asc" } },
  tindakLanjut: true,
  tindakan: { orderBy: { urutan: "asc" } },
  odontogram: {
    include: {
      gigi: { orderBy: { gigiFdi: "asc" } },
      temuan: { orderBy: [{ gigiFdi: "asc" }, { permukaan: "asc" }, { kondisiKode: "asc" }] },
    },
  },
} satisfies Prisma.PemeriksaanVersiInclude;

type VersiLengkap = Prisma.PemeriksaanVersiGetPayload<{ include: typeof ISI_VERSI }>;

async function muatVersi(tx: Tx | typeof db, versiId: string): Promise<VersiLengkap> {
  return tx.pemeriksaanVersi.findUniqueOrThrow({ where: { id: versiId }, include: ISI_VERSI });
}

async function statusConsent(tx: Tx | typeof db, pemeriksaanId: string) {
  const rows = await tx.consent.findMany({
    where: { pemeriksaanId },
    orderBy: [{ dibuatAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      consentSebelumnyaId: true,
      keputusan: true,
      tindakanTerkait: true,
      tindakan: { select: { tindakanKunci: true, nama: true, gigiFdi: true, jumlah: true } },
    },
  });
  // Hanya tautan (kunci tindakan) yang dihitung; nama ketik bebas tidak lagi dianggap persetujuan (B-01).
  const disetujui: TautanTindakan[] = susunRantai(
    rows.map((r) => ({ ...r, keputusan: r.keputusan as KeputusanConsent | null })),
  )
    .filter((r) => r.efektif?.keputusan === "SETUJU")
    .flatMap((r) =>
      r.efektif!.tindakan.map((t) => ({ kunci: t.tindakanKunci, nama: t.nama, gigiFdi: t.gigiFdi, jumlah: t.jumlah })),
    );
  // Draf penarikan tidak menahan pengesahan: penarikan boleh dicatat kapan saja setelah final.
  const draf = rows
    .filter((r) => !r.keputusan && !r.consentSebelumnyaId)
    .map(
      (r) =>
        (Array.isArray(r.tindakanTerkait) ? (r.tindakanTerkait as { nama?: string }[]) : [])
          .map((t) => labelTindakan({ ...t, nama: String(t.nama ?? "") }))
          .filter(Boolean)
          .join(", ") || "Tanpa tindakan terkait",
    );
  return { disetujui, draf };
}

async function hitungKelengkapan(tx: Tx | typeof db, pemeriksaanId: string, v: VersiLengkap) {
  return periksaKelengkapan({
    subjektif: v.subjektif,
    objektif: v.objektif,
    riwayatDikonfirmasi: !!v.riwayatDikonfirmasiAt,
    jumlahDiagnosis: v.diagnosis.length,
    tindakLanjut: v.tindakLanjut
      ? {
          tidakAda: v.tindakLanjut.tidakAda,
          instruksi: v.tindakLanjut.instruksi,
          tanggalKontrol: v.tindakLanjut.tanggalKontrol ? dariTanggal(v.tindakLanjut.tanggalKontrol) : null,
        }
      : null,
    tindakan: v.tindakan.map((t) => ({
      kunci: t.kunci,
      nama: t.nama,
      gigiFdi: t.gigiFdi,
      jumlah: t.jumlah,
      memerlukanConsent: t.memerlukanConsent,
    })),
    ...(await statusConsent(tx, pemeriksaanId).then((s) => ({ tindakanDisetujui: s.disetujui, drafConsent: s.draf }))),
  });
}

export async function kelengkapanPemeriksaan(pemeriksaanId: string): Promise<ItemKelengkapan[] | null> {
  const v = await db.pemeriksaanVersi.findFirst({
    where: { pemeriksaanId, status: "DRAF", pemeriksaan: { status: { not: "BATAL" } } },
    include: ISI_VERSI,
  });
  return v ? hitungKelengkapan(db, pemeriksaanId, v) : null;
}

function tolakBilaBelumLengkap(items: ItemKelengkapan[]) {
  if (lengkap(items)) return;
  const kurang = items.filter((i) => !i.ok);
  throw new DomainError(
    "VALIDASI",
    `Belum dapat disahkan: ${kurang.map((i) => i.label.toLowerCase()).join("; ")}.`,
    Object.fromEntries(kurang.map((i) => [i.kode, i.detail ? `${i.label}: ${i.detail}` : i.label])),
  );
}

async function buatSnapshot(tx: Tx, pemeriksaanId: string) {
  const p = await tx.pemeriksaan.findUniqueOrThrow({
    where: { id: pemeriksaanId },
    select: {
      waktuKunjungan: true,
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
          jenisPasien: { select: { nama: true } },
          alergiStatus: true,
          alergi: true,
          riwayatPenyakitStatus: true,
          riwayatPenyakit: true,
          revisi: true,
        },
      },
    },
  });
  const profil = await tx.profilPraktik.findUnique({
    where: { id: 1 },
    select: { namaDokter: true, str: true, sip: true, namaPraktik: true, zonaWaktu: true },
  });
  if (!profil) throw new DomainError("TIDAK_DIIZINKAN", "Profil praktik belum tersedia.");
  const zona = isZonaPraktik(profil.zonaWaktu) ? profil.zonaWaktu : ZONA_DEFAULT;
  const tanggalLahir = dariTanggal(p.pasien.tanggalLahir);
  const { jenisPasien, ...pasien } = p.pasien;
  return {
    identitas: {
      ...pasien,
      tanggalLahir,
      jenisPasien: jenisPasien.nama,
      umurSaatKunjungan: hitungUmur(tanggalLahir, p.waktuKunjungan, zona),
      waktuKunjungan: p.waktuKunjungan.toISOString(),
    },
    dokter: {
      nama: profil.namaDokter,
      str: profil.str,
      sip: profil.sip,
      namaPraktik: profil.namaPraktik,
      zonaWaktu: zona,
    },
  };
}

export async function finalisasiPemeriksaan(pemeriksaanId: string, revisi: number) {
  return db.$transaction(async (tx) => {
    const { pemeriksaan, versi } = await versiKerja(tx, pemeriksaanId);
    if (pemeriksaan.status !== "DRAF" || versi.jenis !== "AWAL")
      throw new DomainError("TIDAK_DIIZINKAN", "Pemeriksaan ini tidak berstatus draf.");
    if (versi.revisi !== revisi) throw new DomainError("KONFLIK_REVISI");
    tolakBilaBelumLengkap(await hitungKelengkapan(tx, pemeriksaanId, await muatVersi(tx, versi.id)));
    const snap = await buatSnapshot(tx, pemeriksaanId);
    const disahkanAt = new Date();
    await tx.pemeriksaanVersi.update({
      where: { id: versi.id },
      data: {
        status: "DISAHKAN",
        disahkanAt,
        snapshotIdentitas: snap.identitas,
        snapshotDokter: snap.dokter,
        revisi: { increment: 1 },
      },
    });
    await tx.pemeriksaan.update({
      where: { id: pemeriksaanId },
      data: { status: "FINAL", versiAktifId: versi.id },
    });
    await tulisAudit(tx, {
      aksi: "pemeriksaan.finalisasi",
      entitas: "pemeriksaan",
      entitasId: pemeriksaanId,
      ringkasan: { versiId: versi.id, nomorVersi: versi.nomorVersi },
    });
    await antreSatusehat(tx, pemeriksaanId, versi.id);
    return { disahkanAt: disahkanAt.toISOString() };
  });
}

export async function buatKoreksi(pemeriksaanId: string, alasan: string) {
  return db.$transaction(async (tx) => {
    const [p] = await tx.$queryRaw<{ status: string; versi_aktif_id: string }[]>`
      SELECT status::text, versi_aktif_id FROM pemeriksaan WHERE id = ${pemeriksaanId}::uuid FOR UPDATE`;
    if (!p) throw new DomainError("TIDAK_DITEMUKAN");
    if (p.status !== "FINAL") throw new DomainError("TIDAK_DIIZINKAN", "Koreksi hanya untuk pemeriksaan final.");
    const ada = await tx.pemeriksaanVersi.findFirst({
      where: { pemeriksaanId, status: "DRAF" },
      select: { id: true },
    });
    if (ada) throw new DomainError("DUPLIKAT", "Koreksi untuk pemeriksaan ini sudah dibuat dan belum disahkan.");
    const asal = await muatVersi(tx, p.versi_aktif_id);
    const agg = await tx.pemeriksaanVersi.aggregate({ where: { pemeriksaanId }, _max: { nomorVersi: true } });
    const baru = await tx.pemeriksaanVersi.create({
      data: {
        pemeriksaanId,
        nomorVersi: (agg._max.nomorVersi ?? 0) + 1,
        jenis: "KOREKSI",
        status: "DRAF",
        subjektif: asal.subjektif,
        objektif: asal.objektif,
        rencanaPerawatan: asal.rencanaPerawatan,
        riwayatDikonfirmasiAt: asal.riwayatDikonfirmasiAt,
        koreksiDariVersiId: asal.id,
        koreksiAlasan: alasan,
      },
      select: { id: true, nomorVersi: true },
    });
    if (asal.diagnosis.length)
      await tx.diagnosis.createMany({
        data: asal.diagnosis.map((d) => ({
          versiId: baru.id,
          urutan: d.urutan,
          peran: d.peran,
          icdKode: d.icdKode,
          icdNama: d.icdNama,
          icdSumberId: d.icdSumberId,
        })),
      });
    if (asal.tindakLanjut) {
      const tl = asal.tindakLanjut;
      await tx.tindakLanjut.create({
        data: { versiId: baru.id, tidakAda: tl.tidakAda, instruksi: tl.instruksi, tanggalKontrol: tl.tanggalKontrol },
      });
    }
    if (asal.tindakan.length)
      await tx.tindakan.createMany({
        data: asal.tindakan.map((t) => ({
          versiId: baru.id,
          urutan: t.urutan,
          masterTindakanId: t.masterTindakanId,
          nama: t.nama,
          kodeIcd9cm: t.kodeIcd9cm,
          jumlah: t.jumlah,
          gigiFdi: t.gigiFdi,
          memerlukanConsent: t.memerlukanConsent,
          kunci: t.kunci,
        })),
      });
    if (asal.odontogram) {
      const o = await tx.odontogram.create({
        data: {
          versiId: baru.id,
          dentisi: asal.odontogram.dentisi,
          baselineDariVersiId: asal.odontogram.baselineDariVersiId,
          baselineDikonfirmasiAt: asal.odontogram.baselineDikonfirmasiAt,
        },
        select: { id: true },
      });
      if (asal.odontogram.gigi.length)
        await tx.odontogramGigi.createMany({
          data: asal.odontogram.gigi.map((g) => ({ odontogramId: o.id, gigiFdi: g.gigiFdi, status: g.status })),
        });
      if (asal.odontogram.temuan.length)
        await tx.odontogramTemuan.createMany({
          data: asal.odontogram.temuan.map((t) => ({
            odontogramId: o.id,
            gigiFdi: t.gigiFdi,
            permukaan: t.permukaan,
            kondisiId: t.kondisiId,
            kondisiKode: t.kondisiKode,
            kondisiNama: t.kondisiNama,
            catatan: t.catatan,
            dariBaseline: t.dariBaseline,
          })),
        });
    }
    await tulisAudit(tx, {
      aksi: "pemeriksaan.koreksi_buat",
      entitas: "pemeriksaan",
      entitasId: pemeriksaanId,
      ringkasan: { dariVersiId: asal.id, versiId: baru.id, nomorVersi: baru.nomorVersi, alasan },
    });
    return baru;
  });
}

export type PerubahanBagian = { bagian: string; sebelum: string; sesudah: string };

function ringkas(teks: string | null | undefined) {
  const t = (teks ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "—";
  return t.length > 140 ? `${t.slice(0, 139)}…` : t;
}

function uraian(v: VersiLengkap) {
  const tl = v.tindakLanjut;
  const o = v.odontogram;
  return {
    Subjektif: ringkas(v.subjektif),
    Objektif: ringkas(v.objektif),
    "Rencana perawatan": ringkas(v.rencanaPerawatan),
    Diagnosis: ringkas(
      v.diagnosis.map((d) => `${d.icdKode ?? d.icdNama}${d.peran === "UTAMA" ? " (utama)" : ""}`).join(", "),
    ),
    "Tindak lanjut": !tl
      ? "—"
      : tl.tidakAda
        ? "Tidak ada tindak lanjut"
        : ringkas(
            [tl.instruksi, tl.tanggalKontrol ? `kontrol ${dariTanggal(tl.tanggalKontrol)}` : null]
              .filter(Boolean)
              .join("; "),
          ),
    Tindakan: ringkas(
      v.tindakan.map((t) => `${t.nama} ×${t.jumlah}${t.gigiFdi ? ` (gigi ${t.gigiFdi})` : ""}`).join(", "),
    ),
    Odontogram: !o
      ? "—"
      : ringkas(
          [
            `${o.temuan.length} temuan`,
            ...o.gigi.map((g) => `${g.gigiFdi} ${LABEL_STATUS_GIGI[g.status].toLowerCase()}`),
            ...o.temuan.map((t) => `${t.gigiFdi}/${t.permukaan}/${t.kondisiKode}`),
          ].join(", "),
        ),
  };
}

export function bandingkan(lama: VersiLengkap, baru: VersiLengkap): PerubahanBagian[] {
  const a = uraian(lama);
  const b = uraian(baru);
  return (Object.keys(a) as (keyof typeof a)[])
    .filter((k) => a[k] !== b[k])
    .map((k) => ({ bagian: k, sebelum: a[k], sesudah: b[k] }));
}

export async function perbandinganKoreksi(pemeriksaanId: string) {
  const draf = await db.pemeriksaanVersi.findFirst({
    where: { pemeriksaanId, status: "DRAF", jenis: "KOREKSI" },
    select: { id: true, koreksiDariVersiId: true },
  });
  if (!draf?.koreksiDariVersiId) return null;
  return bandingkan(await muatVersi(db, draf.koreksiDariVersiId), await muatVersi(db, draf.id));
}

export async function sahkanKoreksi(pemeriksaanId: string, revisi: number) {
  return db.$transaction(async (tx) => {
    const { pemeriksaan, versi } = await versiKerja(tx, pemeriksaanId);
    if (versi.jenis !== "KOREKSI" || pemeriksaan.status !== "FINAL")
      throw new DomainError("TIDAK_DIIZINKAN", "Tidak ada koreksi yang menunggu pengesahan.");
    if (versi.revisi !== revisi) throw new DomainError("KONFLIK_REVISI");
    const baru = await muatVersi(tx, versi.id);
    tolakBilaBelumLengkap(await hitungKelengkapan(tx, pemeriksaanId, baru));
    const lama = await muatVersi(tx, pemeriksaan.versiAktifId!);
    const perubahan = bandingkan(lama, baru);
    const snap = await buatSnapshot(tx, pemeriksaanId);
    const disahkanAt = new Date();
    await tx.pemeriksaanVersi.update({
      where: { id: versi.id },
      data: {
        status: "DISAHKAN",
        disahkanAt,
        snapshotIdentitas: snap.identitas,
        snapshotDokter: snap.dokter,
        revisi: { increment: 1 },
      },
    });
    await tx.pemeriksaanVersi.update({ where: { id: lama.id }, data: { status: "DIGANTIKAN" } });
    await tx.pemeriksaan.update({ where: { id: pemeriksaanId }, data: { versiAktifId: versi.id } });
    await tulisAudit(tx, {
      aksi: "pemeriksaan.koreksi_sahkan",
      entitas: "pemeriksaan",
      entitasId: pemeriksaanId,
      ringkasan: {
        dariVersiId: lama.id,
        versiId: versi.id,
        nomorVersi: versi.nomorVersi,
        bagianBerubah: perubahan.map((p) => p.bagian),
      },
    });
    await antreSatusehat(tx, pemeriksaanId, versi.id);
    return { disahkanAt: disahkanAt.toISOString(), perubahan };
  });
}

export async function buangKoreksi(pemeriksaanId: string) {
  await db.$transaction(async (tx) => {
    const { versi } = await versiKerja(tx, pemeriksaanId);
    if (versi.jenis !== "KOREKSI") throw new DomainError("TIDAK_DIIZINKAN", "Tidak ada koreksi untuk dibuang.");
    const { createdAt } = await tx.pemeriksaanVersi.update({
      where: { id: versi.id },
      data: { status: "DIBUANG" },
      select: { createdAt: true },
    });
    // Draf consent yang dimulai selama koreksi ikut dibuang; keputusan yang sudah dicatat tetap tersimpan.
    const drafKoreksi = await tx.consent.findMany({
      where: { pemeriksaanId, keputusan: null, consentSebelumnyaId: null, dibuatAt: { gte: createdAt } },
      select: { id: true },
    });
    const idDraf = drafKoreksi.map((c) => c.id);
    if (idDraf.length) {
      await tx.sesi.updateMany({ where: { modePasienConsentId: { in: idDraf } }, data: { modePasienConsentId: null } });
      await tx.consent.deleteMany({ where: { id: { in: idDraf } } });
    }
    await tulisAudit(tx, {
      aksi: "pemeriksaan.koreksi_buang",
      entitas: "pemeriksaan",
      entitasId: pemeriksaanId,
      ringkasan: { versiId: versi.id, nomorVersi: versi.nomorVersi, drafConsentDibuang: idDraf },
    });
  });
}

export async function batalkanPemeriksaan(pemeriksaanId: string, alasan: string) {
  await db.$transaction(async (tx) => {
    const { pemeriksaan, versi } = await versiKerja(tx, pemeriksaanId);
    if (pemeriksaan.status !== "DRAF")
      throw new DomainError("TIDAK_DIIZINKAN", "Hanya pemeriksaan draf yang dapat dibatalkan.");
    await tx.sesi.updateMany({
      where: { modePasienConsent: { pemeriksaanId } },
      data: { modePasienConsentId: null },
    });
    await tx.pemeriksaanVersi.update({ where: { id: versi.id }, data: { status: "DIBUANG" } });
    await tx.pemeriksaan.update({
      where: { id: pemeriksaanId },
      data: { status: "BATAL", batalAlasan: alasan, batalAt: new Date() },
    });
    await tulisAudit(tx, {
      aksi: "pemeriksaan.batal",
      entitas: "pemeriksaan",
      entitasId: pemeriksaanId,
      ringkasan: { alasan },
    });
  });
}
