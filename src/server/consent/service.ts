import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import {
  kunciNamaTindakan,
  labelTindakan,
  periksaKeputusan,
  susunRantai,
  syaratLayarPasien,
  tautanSesuai,
  type IsiConsent,
  type JalurConsent,
  type KeputusanConsent,
  type MetodeBukti,
  type PemberiConsent,
  type TautanTindakan,
} from "@/lib/consent";
import { DomainError } from "@/lib/errors";
import type { DrafConsent } from "@/lib/schemas/consent";
import { tulisAudit } from "../audit";
import { db } from "../db";

type Tx = Prisma.TransactionClient;

/**
 * Isi kolom tindakan_terkait (ikut sidik isi). Item tertaut membawa kunci tindakan dan salinan gigi/jumlah;
 * item ketik bebas hanya nama. Consent lama hanya punya nama dengan tindakanId null.
 */
export type TindakanTerkait = {
  nama: string;
  tindakanId: string | null;
  gigiFdi?: number | null;
  jumlah?: number;
  masterTindakanId?: number | null;
};

export type DokterPenjelas = { nama: string; str: string | null; sip: string | null };

export type DataConsent = {
  id: string;
  pemeriksaanId: string;
  consentSebelumnyaId: string | null;
  isi: IsiConsent;
  keputusan: KeputusanConsent | null;
  alasan: string | null;
  dokterPenjelas: DokterPenjelas | null;
  diputuskanAt: string | null;
  dicatatMelalui: JalurConsent | null;
  adaTandaTangan: boolean;
  hashIsi: string | null;
  revisi: number;
  dibuatAt: string;
};

export type TandaTangan = { png: Buffer; strokes: number[][][]; lebar: number; tinggi: number };

const PILIH = {
  id: true,
  pemeriksaanId: true,
  consentSebelumnyaId: true,
  tindakanTerkait: true,
  indikasi: true,
  manfaat: true,
  risiko: true,
  alternatif: true,
  diagnosis: true,
  tataCara: true,
  risikoTidakDilakukan: true,
  prognosis: true,
  perkiraanBiaya: true,
  pemberiTglLahir: true,
  saksiNama: true,
  pemberiHubungan: true,
  pemberiNama: true,
  waliKeterangan: true,
  metodeBukti: true,
  buktiKeterangan: true,
  keputusan: true,
  alasan: true,
  dokterPenjelas: true,
  diputuskanAt: true,
  dicatatMelalui: true,
  hashIsi: true,
  revisi: true,
  dibuatAt: true,
  tindakan: {
    orderBy: { urutan: "asc" },
    select: { tindakanKunci: true, nama: true, gigiFdi: true, jumlah: true, sumber: true },
  },
} satisfies Prisma.ConsentSelect;

type Baris = Prisma.ConsentGetPayload<{ select: typeof PILIH }>;

function tindakanDari(json: Prisma.JsonValue): TindakanTerkait[] {
  return Array.isArray(json) ? (json as TindakanTerkait[]) : [];
}

function keData(b: Baris, adaTandaTangan: boolean): DataConsent {
  const terkait = tindakanDari(b.tindakanTerkait);
  const tautan: TautanTindakan[] = b.tindakan.map((t) => ({
    kunci: t.tindakanKunci,
    nama: t.nama,
    gigiFdi: t.gigiFdi,
    jumlah: t.jumlah,
  }));
  const namaTertaut = new Set(tautan.map((t) => kunciNamaTindakan(t.nama)));
  return {
    id: b.id,
    pemeriksaanId: b.pemeriksaanId,
    consentSebelumnyaId: b.consentSebelumnyaId,
    isi: {
      tindakan: terkait.map(labelTindakan),
      tautan,
      // Consent lama yang ditautkan saat migrasi masih menyimpan nama tanpa kunci; jangan dihitung dua kali.
      tindakanLepas: terkait
        .filter((t) => !t.tindakanId && !namaTertaut.has(kunciNamaTindakan(t.nama)))
        .map((t) => t.nama),
      indikasi: b.indikasi,
      manfaat: b.manfaat,
      risiko: b.risiko,
      alternatif: b.alternatif,
      diagnosis: b.diagnosis,
      tataCara: b.tataCara,
      risikoTidakDilakukan: b.risikoTidakDilakukan,
      prognosis: b.prognosis,
      perkiraanBiaya: b.perkiraanBiaya,
      pemberiTglLahir: b.pemberiTglLahir?.toISOString().slice(0, 10) ?? null,
      saksiNama: b.saksiNama,
      pemberiHubungan: b.pemberiHubungan as PemberiConsent | null,
      pemberiNama: b.pemberiNama,
      waliKeterangan: b.waliKeterangan,
      metodeBukti: b.metodeBukti as MetodeBukti | null,
      buktiKeterangan: b.buktiKeterangan,
    },
    keputusan: b.keputusan,
    alasan: b.alasan,
    dokterPenjelas: b.dokterPenjelas as DokterPenjelas | null,
    diputuskanAt: b.diputuskanAt?.toISOString() ?? null,
    dicatatMelalui: b.dicatatMelalui,
    adaTandaTangan,
    hashIsi: b.hashIsi,
    revisi: b.revisi,
    dibuatAt: b.dibuatAt.toISOString(),
  };
}

function kanonik(nilai: unknown): string {
  if (Array.isArray(nilai)) return `[${nilai.map(kanonik).join(",")}]`;
  if (nilai && typeof nilai === "object")
    return `{${Object.keys(nilai)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${kanonik((nilai as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(nilai ?? null);
}

export function hitungHashConsent(c: {
  id: string;
  pemeriksaanId: string;
  consentSebelumnyaId: string | null;
  tindakanTerkait: unknown;
  indikasi: string | null;
  manfaat: string | null;
  risiko: string | null;
  alternatif: string | null;
  diagnosis?: string | null;
  tataCara?: string | null;
  risikoTidakDilakukan?: string | null;
  prognosis?: string | null;
  perkiraanBiaya?: string | null;
  pemberiTglLahir?: Date | null;
  saksiNama?: string | null;
  pemberiHubungan: string | null;
  pemberiNama: string | null;
  waliKeterangan: string | null;
  metodeBukti: string | null;
  buktiKeterangan: string | null;
  keputusan: string;
  alasan: string | null;
  dokterPenjelas: unknown;
  diputuskanAt: Date;
  dicatatMelalui: string;
  tandaTanganPng: Uint8Array | null;
}) {
  const ttd = c.tandaTanganPng ? createHash("sha256").update(c.tandaTanganPng).digest("hex") : null;
  // Isian formulir yang ditambahkan belakangan hanya ikut dihitung bila ada yang terisi, sehingga sidik isi consent
  // yang diputuskan sebelum kolom ini ada tetap cocok saat diverifikasi.
  const formulir = {
    diagnosis: c.diagnosis ?? null,
    tataCara: c.tataCara ?? null,
    risikoTidakDilakukan: c.risikoTidakDilakukan ?? null,
    prognosis: c.prognosis ?? null,
    perkiraanBiaya: c.perkiraanBiaya ?? null,
    pemberiTglLahir: c.pemberiTglLahir ? c.pemberiTglLahir.toISOString().slice(0, 10) : null,
    saksiNama: c.saksiNama ?? null,
  };
  const adaFormulir = Object.values(formulir).some((v) => v !== null);
  return createHash("sha256")
    .update(
      kanonik({
        id: c.id,
        pemeriksaanId: c.pemeriksaanId,
        consentSebelumnyaId: c.consentSebelumnyaId,
        tindakanTerkait: c.tindakanTerkait,
        indikasi: c.indikasi,
        manfaat: c.manfaat,
        risiko: c.risiko,
        alternatif: c.alternatif,
        pemberiHubungan: c.pemberiHubungan,
        pemberiNama: c.pemberiNama,
        waliKeterangan: c.waliKeterangan,
        metodeBukti: c.metodeBukti,
        buktiKeterangan: c.buktiKeterangan,
        keputusan: c.keputusan,
        alasan: c.alasan,
        dokterPenjelas: c.dokterPenjelas,
        diputuskanAt: c.diputuskanAt.toISOString(),
        dicatatMelalui: c.dicatatMelalui,
        tandaTanganPng: ttd,
        ...(adaFormulir ? { formulir } : {}),
      }),
    )
    .digest("hex");
}

// Versi koreksi yang sedang terbuka. Selama koreksi, pemeriksaan tetap FINAL, tetapi
// tindakan baru yang memerlukan consent harus bisa dicatat persetujuannya.
const KOREKSI_TERBUKA = {
  versi: { where: { status: "DRAF", jenis: "KOREKSI" }, select: { id: true }, take: 1 },
} satisfies Prisma.PemeriksaanSelect;

type StatusConsentPemeriksaan = { status: string; versi: { id: string }[] };

/** Consent baru atau draf consent boleh diubah: pemeriksaan draf, atau pemeriksaan final dengan koreksi terbuka. */
function consentTerbuka(p: StatusConsentPemeriksaan) {
  return p.status === "DRAF" || (p.status === "FINAL" && p.versi.length > 0);
}

async function pemeriksaanUntuk(tx: Tx, pemeriksaanId: string) {
  // Kunci baris agar consent tidak dibuat bersamaan dengan pengesahan atau pembuangan koreksi.
  await tx.$queryRaw`SELECT id FROM pemeriksaan WHERE id = ${pemeriksaanId}::uuid FOR UPDATE`;
  const p = await tx.pemeriksaan.findUnique({
    where: { id: pemeriksaanId },
    select: { id: true, status: true, ...KOREKSI_TERBUKA },
  });
  if (!p) throw new DomainError("TIDAK_DITEMUKAN");
  return p;
}

async function kunciConsent(tx: Tx, id: string) {
  const [row] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM consent WHERE id = ${id}::uuid FOR UPDATE`;
  if (!row) throw new DomainError("TIDAK_DITEMUKAN");
  const c = await tx.consent.findUniqueOrThrow({
    where: { id },
    select: { ...PILIH, pemeriksaan: { select: { status: true, ...KOREKSI_TERBUKA } } },
  });
  return c;
}

function wajibDrafTerbuka(c: {
  keputusan: unknown;
  consentSebelumnyaId: string | null;
  pemeriksaan: StatusConsentPemeriksaan;
}) {
  if (c.keputusan) throw new DomainError("TIDAK_DIIZINKAN", "Consent ini sudah diputuskan dan tidak dapat diubah.");
  if (c.pemeriksaan.status === "BATAL") throw new DomainError("TIDAK_DIIZINKAN", "Pemeriksaan ini sudah dibatalkan.");
  if (!c.consentSebelumnyaId && !consentTerbuka(c.pemeriksaan))
    throw new DomainError("TIDAK_DIIZINKAN", "Pemeriksaan ini tidak lagi berstatus draf.");
}

/** Tindakan di versi yang sedang dikerjakan (draf awal atau koreksi terbuka), atau null bila tidak ada. */
async function tindakanKerja(tx: Tx, pemeriksaanId: string) {
  const v = await tx.pemeriksaanVersi.findFirst({
    where: { pemeriksaanId, status: "DRAF" },
    select: {
      tindakan: {
        orderBy: { urutan: "asc" },
        select: { kunci: true, nama: true, gigiFdi: true, jumlah: true, masterTindakanId: true },
      },
    },
  });
  return v?.tindakan ?? null;
}

/** Tautan yang tidak lagi sesuai dengan tindakan kunjungan saat ini (dihapus, atau nama/gigi/jumlah berubah). */
async function tautanUsang(tx: Tx, pemeriksaanId: string, tautan: TautanTindakan[]) {
  if (!tautan.length) return [];
  const kini = new Map(((await tindakanKerja(tx, pemeriksaanId)) ?? []).map((t) => [t.kunci, t]));
  return tautan.filter((t) => {
    const x = kini.get(t.kunci);
    return !x || !tautanSesuai(t, x);
  });
}

function wajibTautanTerkini(usang: TautanTindakan[]) {
  if (!usang.length) return;
  throw new DomainError(
    "VALIDASI",
    `Tindakan terkait berubah sejak consent disimpan: ${usang.map(labelTindakan).join(", ")}. Buka consent, periksa tindakannya, lalu simpan ulang.`,
    { tindakan: "Tindakan terkait berubah sejak consent disimpan" },
  );
}

async function adaTandaTanganSet(tx: Tx | typeof db, ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const rows = await tx.consent.findMany({
    where: { id: { in: ids }, tandaTanganPng: { not: null } },
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
}

export async function daftarConsent(pemeriksaanId: string): Promise<DataConsent[]> {
  const rows = await db.consent.findMany({
    where: { pemeriksaanId },
    orderBy: [{ dibuatAt: "asc" }, { id: "asc" }],
    select: PILIH,
  });
  const ttd = await adaTandaTanganSet(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => keData(r, ttd.has(r.id)));
}

export async function ambilConsent(id: string): Promise<DataConsent | null> {
  const r = await db.consent.findUnique({ where: { id }, select: PILIH });
  if (!r) return null;
  return keData(r, (await adaTandaTanganSet(db, [id])).has(id));
}

export async function ringkasanConsent(pemeriksaanId: string) {
  return susunRantai(await daftarConsent(pemeriksaanId));
}

export async function tandaTanganConsent(id: string) {
  const r = await db.consent.findUnique({ where: { id }, select: { tandaTanganPng: true } });
  return r?.tandaTanganPng ?? null;
}

export async function buatDrafConsent(pemeriksaanId: string) {
  return db.$transaction(async (tx) => {
    const p = await pemeriksaanUntuk(tx, pemeriksaanId);
    if (!consentTerbuka(p)) throw new DomainError("TIDAK_DIIZINKAN", "Pemeriksaan ini tidak lagi berstatus draf.");
    const c = await tx.consent.create({ data: { pemeriksaanId }, select: PILIH });
    if (p.status === "FINAL")
      await tulisAudit(tx, {
        aksi: "consent.buat_saat_koreksi",
        entitas: "consent",
        entitasId: c.id,
        ringkasan: { pemeriksaanId, versiKoreksiId: p.versi[0].id },
      });
    return keData(c, false);
  });
}

export async function simpanDrafConsent(id: string, revisi: number, d: DrafConsent) {
  return db.$transaction(async (tx) => {
    const c = await kunciConsent(tx, id);
    wajibDrafTerbuka(c);
    if (c.revisi !== revisi) throw new DomainError("KONFLIK_REVISI");
    // Penarikan mewarisi tindakan persetujuan yang ditarik; hanya consent baru yang memilih tindakannya.
    const terkait: TindakanTerkait[] = c.consentSebelumnyaId
      ? tindakanDari(c.tindakanTerkait)
      : await simpanTautan(tx, c.id, c.pemeriksaanId, d);
    const hasil = await tx.consent.update({
      where: { id },
      data: {
        tindakanTerkait: terkait,
        indikasi: d.indikasi,
        manfaat: d.manfaat,
        risiko: d.risiko,
        alternatif: d.alternatif,
        diagnosis: d.diagnosis,
        tataCara: d.tataCara,
        risikoTidakDilakukan: d.risikoTidakDilakukan,
        prognosis: d.prognosis,
        perkiraanBiaya: d.perkiraanBiaya,
        pemberiTglLahir: d.pemberiTglLahir ? new Date(`${d.pemberiTglLahir}T00:00:00Z`) : null,
        saksiNama: d.saksiNama,
        pemberiHubungan: d.pemberiHubungan,
        pemberiNama: d.pemberiNama,
        waliKeterangan: d.pemberiHubungan === "WALI" ? d.waliKeterangan : null,
        metodeBukti: d.metodeBukti,
        buktiKeterangan: d.buktiKeterangan,
        revisi: { increment: 1 },
      },
      select: PILIH,
    });
    return keData(hasil, false);
  });
}

/**
 * Ganti tautan consent draf dengan tindakan yang dipilih dari versi yang sedang dikerjakan. Setiap tautan
 * menyimpan salinan nama, gigi, dan jumlah saat itu. Mengembalikan isi kolom tindakan_terkait.
 */
async function simpanTautan(tx: Tx, consentId: string, pemeriksaanId: string, d: DrafConsent) {
  const kini = d.tautan.length ? ((await tindakanKerja(tx, pemeriksaanId)) ?? []) : [];
  const peta = new Map(kini.map((t) => [t.kunci, t]));
  const hilang = d.tautan.filter((k) => !peta.has(k));
  if (hilang.length)
    throw new DomainError(
      "VALIDASI",
      "Sebagian tindakan terkait tidak ada di daftar tindakan kunjungan. Tunggu tab Tindakan tersimpan, lalu coba lagi.",
      { tindakan: "Tindakan terkait tidak ditemukan" },
    );
  const dipilih = d.tautan.map((k) => peta.get(k)!);
  await tx.consentTindakan.deleteMany({ where: { consentId } });
  if (dipilih.length)
    await tx.consentTindakan.createMany({
      data: dipilih.map((t, i) => ({
        consentId,
        tindakanKunci: t.kunci,
        urutan: i,
        nama: t.nama,
        gigiFdi: t.gigiFdi,
        jumlah: t.jumlah,
        masterTindakanId: t.masterTindakanId,
        sumber: "DOKTER" as const,
      })),
    });
  const namaTertaut = new Set(dipilih.map((t) => kunciNamaTindakan(labelTindakan(t))));
  return [
    ...dipilih.map((t) => ({
      nama: t.nama,
      tindakanId: t.kunci,
      gigiFdi: t.gigiFdi,
      jumlah: t.jumlah,
      masterTindakanId: t.masterTindakanId,
    })),
    ...d.tindakan
      .filter((nama) => !namaTertaut.has(kunciNamaTindakan(nama)))
      .map((nama) => ({ nama, tindakanId: null })),
  ] satisfies TindakanTerkait[];
}

export async function hapusDrafConsent(id: string) {
  await db.$transaction(async (tx) => {
    const c = await kunciConsent(tx, id);
    if (c.keputusan) throw new DomainError("TIDAK_DIIZINKAN", "Consent yang sudah diputuskan tidak dapat dihapus.");
    await tx.sesi.updateMany({ where: { modePasienConsentId: id }, data: { modePasienConsentId: null } });
    await tx.consent.delete({ where: { id } });
  });
}

export async function buatPenarikan(consentId: string) {
  return db.$transaction(async (tx) => {
    const c = await kunciConsent(tx, consentId);
    if (c.keputusan !== "SETUJU") throw new DomainError("VALIDASI", "Penarikan hanya dapat dicatat untuk persetujuan.");
    if (c.pemeriksaan.status === "BATAL") throw new DomainError("TIDAK_DIIZINKAN", "Pemeriksaan ini sudah dibatalkan.");
    const ada = await tx.consent.findUnique({ where: { consentSebelumnyaId: consentId }, select: { id: true } });
    if (ada) throw new DomainError("DUPLIKAT", "Penarikan untuk persetujuan ini sudah dibuat.");
    const baru = await tx.consent.create({
      data: {
        pemeriksaanId: c.pemeriksaanId,
        consentSebelumnyaId: consentId,
        tindakanTerkait: c.tindakanTerkait ?? [],
        indikasi: c.indikasi,
        manfaat: c.manfaat,
        risiko: c.risiko,
        alternatif: c.alternatif,
        diagnosis: c.diagnosis,
        tataCara: c.tataCara,
        risikoTidakDilakukan: c.risikoTidakDilakukan,
        prognosis: c.prognosis,
        perkiraanBiaya: c.perkiraanBiaya,
        pemberiTglLahir: c.pemberiTglLahir,
        saksiNama: c.saksiNama,
        pemberiHubungan: c.pemberiHubungan,
        pemberiNama: c.pemberiNama,
        waliKeterangan: c.waliKeterangan,
        metodeBukti: c.metodeBukti,
        buktiKeterangan: c.buktiKeterangan,
        tindakan: {
          create: c.tindakan.map((t, i) => ({
            tindakanKunci: t.tindakanKunci,
            urutan: i,
            nama: t.nama,
            gigiFdi: t.gigiFdi,
            jumlah: t.jumlah,
            sumber: t.sumber,
          })),
        },
      },
      select: PILIH,
    });
    return keData(baru, false);
  });
}

export async function catatKeputusan(
  id: string,
  revisi: number,
  input: { keputusan: KeputusanConsent; alasan: string | null },
  jalur: JalurConsent,
  tandaTangan: TandaTangan | null,
) {
  return db.$transaction(async (tx) => {
    const c = await kunciConsent(tx, id);
    wajibDrafTerbuka(c);
    if (c.revisi !== revisi) throw new DomainError("KONFLIK_REVISI");
    const isi = keData(c, false).isi;
    const salah = periksaKeputusan(
      isi,
      { keputusan: input.keputusan, alasan: input.alasan, adaTandaTangan: !!tandaTangan },
      { penarikan: !!c.consentSebelumnyaId, jalur },
    );
    if (Object.keys(salah).length) throw new DomainError("VALIDASI", Object.values(salah)[0], salah);
    // Yang diputuskan pasien harus sama dengan tindakan kunjungan saat ini (B-01).
    if (!c.consentSebelumnyaId) wajibTautanTerkini(await tautanUsang(tx, c.pemeriksaanId, isi.tautan));
    if (tandaTangan) {
      const sig = tandaTangan.png.subarray(0, 8).toString("hex");
      if (sig !== "89504e470d0a1a0a") throw new DomainError("VALIDASI", "Format tanda tangan tidak valid.");
    }
    const profil = await tx.profilPraktik.findUnique({
      where: { id: 1 },
      select: { namaDokter: true, str: true, sip: true },
    });
    if (!profil) throw new DomainError("TIDAK_DIIZINKAN");
    const dokterPenjelas: DokterPenjelas = { nama: profil.namaDokter, str: profil.str, sip: profil.sip };
    const diputuskanAt = new Date();
    const png = tandaTangan ? new Uint8Array(tandaTangan.png) : null;
    const hashIsi = hitungHashConsent({
      id: c.id,
      pemeriksaanId: c.pemeriksaanId,
      consentSebelumnyaId: c.consentSebelumnyaId,
      tindakanTerkait: c.tindakanTerkait,
      indikasi: c.indikasi,
      manfaat: c.manfaat,
      risiko: c.risiko,
      alternatif: c.alternatif,
      diagnosis: c.diagnosis,
      tataCara: c.tataCara,
      risikoTidakDilakukan: c.risikoTidakDilakukan,
      prognosis: c.prognosis,
      perkiraanBiaya: c.perkiraanBiaya,
      pemberiTglLahir: c.pemberiTglLahir,
      saksiNama: c.saksiNama,
      pemberiHubungan: c.pemberiHubungan,
      pemberiNama: c.pemberiNama,
      waliKeterangan: c.waliKeterangan,
      metodeBukti: c.metodeBukti,
      buktiKeterangan: c.buktiKeterangan,
      keputusan: input.keputusan,
      alasan: input.alasan,
      dokterPenjelas,
      diputuskanAt,
      dicatatMelalui: jalur,
      tandaTanganPng: png,
    });
    const hasil = await tx.consent.update({
      where: { id },
      data: {
        keputusan: input.keputusan,
        alasan: input.alasan,
        dokterPenjelas,
        diputuskanAt,
        dicatatMelalui: jalur,
        tandaTanganPng: png,
        tandaTanganStrokes: tandaTangan
          ? { lebar: tandaTangan.lebar, tinggi: tandaTangan.tinggi, strokes: tandaTangan.strokes }
          : undefined,
        hashIsi,
        revisi: { increment: 1 },
      },
      select: PILIH,
    });
    await tulisAudit(tx, {
      aksi: "consent.keputusan",
      entitas: "consent",
      entitasId: id,
      ringkasan: {
        pemeriksaanId: c.pemeriksaanId,
        keputusan: input.keputusan,
        jalur,
        penarikanDari: c.consentSebelumnyaId,
        versiKoreksiId: c.pemeriksaan.status === "FINAL" ? (c.pemeriksaan.versi[0]?.id ?? null) : null,
        hashIsi,
      },
    });
    return keData(hasil, !!png);
  });
}

export async function verifikasiHashConsent(id: string) {
  const c = await db.consent.findUnique({
    where: { id },
    select: { ...PILIH, tandaTanganPng: true },
  });
  if (!c?.keputusan || !c.diputuskanAt || !c.dicatatMelalui || !c.hashIsi) return null;
  return (
    hitungHashConsent({
      ...c,
      keputusan: c.keputusan,
      diputuskanAt: c.diputuskanAt,
      dicatatMelalui: c.dicatatMelalui,
      tandaTanganPng: c.tandaTanganPng,
    }) === c.hashIsi
  );
}

export async function mulaiLayarPasien(sesiId: string, consentId: string) {
  await db.$transaction(async (tx) => {
    const c = await kunciConsent(tx, consentId);
    wajibDrafTerbuka(c);
    const salah = syaratLayarPasien(keData(c, false).isi, !!c.consentSebelumnyaId);
    if (Object.keys(salah).length)
      throw new DomainError("VALIDASI", "Lengkapi isian consent sebelum ditampilkan kepada pasien.", salah);
    if (!c.consentSebelumnyaId) wajibTautanTerkini(await tautanUsang(tx, c.pemeriksaanId, keData(c, false).isi.tautan));
    const r = await tx.sesi.updateMany({
      where: { id: sesiId, berakhirAt: null, dikunciAt: null },
      data: { modePasienConsentId: consentId },
    });
    if (!r.count) throw new DomainError("TIDAK_DIIZINKAN");
    await tulisAudit(tx, {
      aksi: "consent.layar_pasien_mulai",
      entitas: "consent",
      entitasId: consentId,
      ringkasan: { pemeriksaanId: c.pemeriksaanId },
    });
  });
}

export async function selesaiLayarPasien(sesiId: string) {
  return db.$transaction(async (tx) => {
    const s = await tx.sesi.findUnique({ where: { id: sesiId }, select: { modePasienConsentId: true } });
    const consentId = s?.modePasienConsentId ?? null;
    await tx.sesi.update({ where: { id: sesiId }, data: { modePasienConsentId: null } });
    if (consentId) {
      await tulisAudit(tx, { aksi: "consent.layar_pasien_selesai", entitas: "consent", entitasId: consentId });
    }
    const c = consentId
      ? await tx.consent.findUnique({ where: { id: consentId }, select: { pemeriksaanId: true } })
      : null;
    return c?.pemeriksaanId ?? null;
  });
}

export async function dataLayarPasien(consentId: string) {
  const c = await ambilConsent(consentId);
  if (!c) return null;
  const p = await db.pemeriksaan.findUnique({
    where: { id: c.pemeriksaanId },
    select: { pasien: { select: { nama: true } } },
  });
  const profil = await db.profilPraktik.findUnique({
    where: { id: 1 },
    select: { namaDokter: true, namaPraktik: true, zonaWaktu: true },
  });
  return {
    consent: c,
    namaPasien: p?.pasien.nama ?? "",
    namaDokter: profil?.namaDokter ?? "",
    namaPraktik: profil?.namaPraktik ?? "",
    zona: profil?.zonaWaktu ?? null,
  };
}
