import "server-only";
import { Client } from "pg";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import {
  BATAS_PERCOBAAN,
  identifierSistem,
  jedaUlang,
  petaCondition,
  petaEncounter,
  petaProcedure,
  ringkasStatus,
  type DataKunjungan,
  type Lingkungan,
  type StatusSatusehat,
} from "@/lib/satusehat";
import { tulisAudit } from "../audit";
import { db } from "../db";
import { dpapiDecrypt, dpapiEncrypt } from "../main-bridge";
import { cariDenganIdentifier, cariIhsPasien, fhir, GalatSatusehat, ujiKoneksi, type Kredensial } from "./klien";

type Tx = Prisma.TransactionClient;
type Baris = Awaited<ReturnType<typeof db.satusehatOutbox.findMany>>[number];

export type IsianKonfigurasi = {
  organizationId: string;
  lokasiId: string;
  practitionerIhs: string;
  clientId: string;
  clientSecret: string | null;
};

export async function konfigurasiSatusehat() {
  const c = await db.satusehatConfig.findUnique({ where: { id: 1 } });
  if (!c) return null;
  const { clientSecretTerenkripsi, ...rest } = c;
  return { ...rest, adaSecret: !!clientSecretTerenkripsi };
}

export async function simpanKonfigurasi(d: IsianKonfigurasi) {
  const lama = await db.satusehatConfig.findUnique({ where: { id: 1 } });
  if (!lama && !d.clientSecret)
    throw new DomainError("VALIDASI", "Client secret wajib diisi.", { clientSecret: "Wajib diisi" });
  const secret = d.clientSecret ? await dpapiEncrypt(d.clientSecret) : lama!.clientSecretTerenkripsi;
  const isi = {
    environment: "SANDBOX" as const,
    organizationId: d.organizationId,
    lokasiId: d.lokasiId,
    practitionerIhs: d.practitionerIhs,
    clientId: d.clientId,
    clientSecretTerenkripsi: secret,
    diujiAt: null,
    hasilUji: null,
  };
  await db.$transaction(async (tx) => {
    await tx.satusehatConfig.upsert({ where: { id: 1 }, create: { id: 1, ...isi }, update: isi });
    await tulisAudit(tx, {
      aksi: "satusehat.konfigurasi",
      entitas: "satusehat_config",
      entitasId: "1",
      ringkasan: {
        environment: "SANDBOX",
        organizationId: d.organizationId,
        lokasiId: d.lokasiId,
        practitionerIhs: d.practitionerIhs,
        clientId: d.clientId,
        secretDiganti: !!d.clientSecret,
      },
    });
  });
}

async function kredensial(): Promise<
  (Kredensial & { organizationId: string; lokasiId: string; practitionerIhs: string }) | null
> {
  const c = await db.satusehatConfig.findUnique({ where: { id: 1 } });
  if (!c || !c.aktif) return null;
  return {
    environment: c.environment as Lingkungan,
    clientId: c.clientId,
    clientSecret: await dpapiDecrypt(c.clientSecretTerenkripsi),
    organizationId: c.organizationId,
    lokasiId: c.lokasiId,
    practitionerIhs: c.practitionerIhs,
  };
}

export async function tesKoneksi() {
  const k = await kredensial();
  if (!k) throw new DomainError("VALIDASI", "Simpan konfigurasi SATUSEHAT terlebih dahulu.");
  let hasil: string;
  let ok = false;
  try {
    const nama = await ujiKoneksi(k, k.organizationId);
    await fhir(k, "GET", `Practitioner/${encodeURIComponent(k.practitionerIhs)}`);
    await fhir(k, "GET", `Location/${encodeURIComponent(k.lokasiId)}`);
    hasil = `Terhubung ke sandbox SATUSEHAT. Organisasi: ${nama}.`;
    ok = true;
  } catch (err) {
    hasil = err instanceof GalatSatusehat ? err.message : "Tes koneksi gagal.";
  }
  await db.$transaction(async (tx) => {
    await tx.satusehatConfig.update({ where: { id: 1 }, data: { diujiAt: new Date(), hasilUji: hasil } });
    await tulisAudit(tx, {
      aksi: "satusehat.tes",
      entitas: "satusehat_config",
      entitasId: "1",
      ringkasan: { berhasil: ok },
    });
  });
  return { ok, pesan: hasil };
}

const kunciCondition = (kode: string) => `dx:${kode}`;
const kunciProcedure = (t: { kodeIcd9cm: string | null; nama: string; gigiFdi: number | null }) =>
  `tx:${t.kodeIcd9cm ?? "-"}:${t.gigiFdi ?? "-"}:${t.nama.trim().toLowerCase()}`;

export async function antreSatusehat(tx: Tx, pemeriksaanId: string, versiId: string) {
  const v = await tx.pemeriksaanVersi.findUniqueOrThrow({
    where: { id: versiId },
    select: {
      diagnosis: { orderBy: { urutan: "asc" }, select: { icdKode: true, icdSumberId: true, urutan: true } },
      tindakan: { orderBy: { urutan: "asc" }, select: { kodeIcd9cm: true, nama: true, gigiFdi: true, urutan: true } },
    },
  });
  const target = [
    { resourceType: "Encounter", kunciLokal: "kunjungan", urutan: 0 },
    // Diagnosis manual tidak berasal dari daftar referensi, sehingga kodenya tidak dikirim ke SATUSEHAT.
    ...v.diagnosis.flatMap((d) =>
      d.icdSumberId !== null && d.icdKode !== null
        ? [{ resourceType: "Condition", kunciLokal: kunciCondition(d.icdKode), urutan: d.urutan }]
        : [],
    ),
    ...v.tindakan.map((t) => ({ resourceType: "Procedure", kunciLokal: kunciProcedure(t), urutan: t.urutan })),
  ];
  const lama = await tx.satusehatOutbox.findMany({ where: { pemeriksaanId } });
  const sekarang = new Date();
  for (const t of target) {
    await tx.satusehatOutbox.upsert({
      where: {
        pemeriksaanId_resourceType_kunciLokal: {
          pemeriksaanId,
          resourceType: t.resourceType,
          kunciLokal: t.kunciLokal,
        },
      },
      create: { pemeriksaanId, versiId, ...t },
      update: {
        versiId,
        urutan: t.urutan,
        status: "MENUNGGU",
        percobaan: 0,
        berikutnyaAt: sekarang,
        errorRingkas: null,
      },
    });
  }
  const dihapus = lama.filter(
    (l) => !target.some((t) => t.resourceType === l.resourceType && t.kunciLokal === l.kunciLokal),
  );
  for (const l of dihapus) {
    if (!l.resourceIdRemote) {
      await tx.satusehatOutbox.delete({ where: { id: l.id } });
      continue;
    }
    await tx.satusehatOutbox.update({
      where: { id: l.id },
      data: {
        versiId,
        status: "PERLU_TINJAUAN",
        errorRingkas: "Dihapus pada koreksi tetapi sudah terkirim. Tinjau data ini di SATUSEHAT.",
      },
    });
  }
}

async function tandai(id: string, data: Prisma.SatusehatOutboxUpdateInput) {
  await db.satusehatOutbox.update({ where: { id }, data });
}

async function tunda(b: Baris, err: GalatSatusehat) {
  const percobaan = b.percobaan + 1;
  if (err.jenis === "SEMENTARA" && percobaan < BATAS_PERCOBAAN) {
    const berikutnyaAt = new Date(Date.now() + jedaUlang(percobaan));
    await tandai(b.id, { percobaan, berikutnyaAt, errorRingkas: err.message });
    await db.satusehatOutbox.updateMany({
      where: { pemeriksaanId: b.pemeriksaanId, status: "MENUNGGU", berikutnyaAt: { lt: berikutnyaAt } },
      data: { berikutnyaAt },
    });
    return;
  }
  await tandai(b.id, { percobaan, status: "GAGAL", errorRingkas: err.message });
}

async function kirimSatu(
  k: Kredensial,
  b: Baris,
  sistem: string,
  identifier: string,
  susun: (id?: string) => Record<string, unknown>,
) {
  let remote = b.resourceIdRemote;
  if (!remote && b.payload !== null) remote = await cariDenganIdentifier(k, b.resourceType, sistem, identifier);
  const payload = susun(remote ?? undefined);
  await tandai(b.id, { payload: payload as Prisma.InputJsonValue, percobaan: b.percobaan + 1 });
  const hasil = remote
    ? await fhir<{ id?: string }>(k, "PUT", `${b.resourceType}/${remote}`, payload)
    : await fhir<{ id?: string }>(k, "POST", b.resourceType, payload);
  const id = remote ?? hasil.id;
  if (!id) throw new GalatSatusehat("DITOLAK", "SATUSEHAT tidak mengembalikan ID resource.");
  return id;
}

async function prosesPemeriksaan(
  k: NonNullable<Awaited<ReturnType<typeof kredensial>>>,
  pemeriksaanId: string,
): Promise<"selesai" | "tertunda"> {
  const p = await db.pemeriksaan.findUniqueOrThrow({
    where: { id: pemeriksaanId },
    select: {
      waktuKunjungan: true,
      versiAktif: {
        select: {
          disahkanAt: true,
          diagnosis: { orderBy: { urutan: "asc" } },
          tindakan: { orderBy: { urutan: "asc" } },
        },
      },
      pasien: { select: { id: true, nama: true, nik: true, ihsNumber: true } },
    },
  });
  const semua = await db.satusehatOutbox.findMany({ where: { pemeriksaanId }, orderBy: { urutan: "asc" } });
  const aktif = semua.filter((b) => b.status === "MENUNGGU");
  const tinjau = async (pesan: string) => {
    await db.satusehatOutbox.updateMany({
      where: { pemeriksaanId, status: "MENUNGGU" },
      data: { status: "PERLU_TINJAUAN", errorRingkas: pesan },
    });
    return "selesai" as const;
  };
  const v = p.versiAktif;
  if (!v?.disahkanAt) return tinjau("Pemeriksaan belum disahkan.");
  const awal = await db.pemeriksaanVersi.findFirst({
    where: { pemeriksaanId, jenis: "AWAL", disahkanAt: { not: null } },
    select: { disahkanAt: true },
  });
  let ihs = p.pasien.ihsNumber;
  if (!ihs) {
    if (!p.pasien.nik) return tinjau("Pasien tidak memiliki NIK sehingga IHS number tidak dapat dicari.");
    const hasil = await cariIhsPasien(k, p.pasien.nik);
    if (!hasil) return tinjau("NIK pasien tidak ditemukan di SATUSEHAT.");
    if (hasil === "GANDA") return tinjau("NIK pasien cocok dengan lebih dari satu data di SATUSEHAT.");
    ihs = hasil;
    await db.$transaction(async (tx) => {
      await tx.pasien.update({ where: { id: p.pasien.id }, data: { ihsNumber: hasil } });
      await tulisAudit(tx, {
        aksi: "satusehat.ihs_pasien",
        entitas: "pasien",
        entitasId: p.pasien.id,
        ringkasan: { ditemukan: true },
      });
    });
  }
  const profil = await db.profilPraktik.findUniqueOrThrow({ where: { id: 1 }, select: { namaDokter: true } });
  const data: DataKunjungan = {
    pemeriksaanId,
    organizationId: k.organizationId,
    lokasiId: k.lokasiId,
    mulai: p.waktuKunjungan,
    selesai: awal?.disahkanAt ?? v.disahkanAt,
    pasien: { ihs, nama: p.pasien.nama },
    dokter: { ihs: k.practitionerIhs, nama: profil.namaDokter },
  };
  const sumberSintetis = new Set(
    (await db.icd10Sumber.findMany({ where: { sintetis: true }, select: { id: true } })).map((s) => s.id),
  );

  const enc = semua.find((b) => b.resourceType === "Encounter")!;
  let encId = enc.resourceIdRemote;
  if (!encId) {
    if (enc.status !== "MENUNGGU") return "selesai";
    try {
      encId = await kirimSatu(k, enc, identifierSistem("encounter", k.organizationId), pemeriksaanId, (id) =>
        petaEncounter(data, { id, status: "in-progress", diagnosis: [] }),
      );
      await tandai(enc.id, { resourceIdRemote: encId, errorRingkas: null });
      enc.resourceIdRemote = encId;
    } catch (err) {
      if (!(err instanceof GalatSatusehat)) throw err;
      await tunda(enc, err);
      return "tertunda";
    }
  }

  let tertunda = false;
  for (const b of aktif.filter((x) => x.resourceType !== "Encounter")) {
    try {
      if (b.resourceType === "Condition") {
        const d = v.diagnosis.find((x) => x.icdKode !== null && kunciCondition(x.icdKode) === b.kunciLokal);
        if (!d || d.icdSumberId === null || d.icdKode === null) continue;
        const kodeDx = d.icdKode;
        if (sumberSintetis.has(d.icdSumberId)) {
          await tandai(b.id, {
            status: "PERLU_TINJAUAN",
            errorRingkas: "Kode diagnosis berasal dari kamus data uji; impor daftar diagnosis resmi sebelum dikirim.",
          });
          continue;
        }
        const id = await kirimSatu(k, b, identifierSistem("condition", k.organizationId), b.id, (rid) =>
          petaCondition(data, { id: rid, identifier: b.id, encounterId: encId, kode: kodeDx, nama: d.icdNama }),
        );
        await tandai(b.id, { status: "TERKIRIM", resourceIdRemote: id, dikirimAt: new Date(), errorRingkas: null });
      } else {
        const t = v.tindakan.find((x) => kunciProcedure(x) === b.kunciLokal);
        if (!t) continue;
        if (!t.kodeIcd9cm) {
          await tandai(b.id, {
            status: "PERLU_TINJAUAN",
            errorRingkas: "Tindakan belum memiliki kode tindakan di Master Tindakan.",
          });
          continue;
        }
        const kode = t.kodeIcd9cm;
        const id = await kirimSatu(k, b, identifierSistem("procedure", k.organizationId), b.id, (rid) =>
          petaProcedure(data, { id: rid, identifier: b.id, encounterId: encId, kode, nama: t.nama }),
        );
        await tandai(b.id, { status: "TERKIRIM", resourceIdRemote: id, dikirimAt: new Date(), errorRingkas: null });
      }
    } catch (err) {
      if (!(err instanceof GalatSatusehat)) throw err;
      await tunda(b, err);
      if (err.jenis !== "DITOLAK") tertunda = true;
    }
  }
  if (tertunda) return "tertunda";

  const terbaru = await db.satusehatOutbox.findUniqueOrThrow({ where: { id: enc.id } });
  if (terbaru.status !== "MENUNGGU") return "selesai";
  const kondisi = await db.satusehatOutbox.findMany({
    where: { pemeriksaanId, resourceType: "Condition", status: "TERKIRIM" },
    orderBy: { urutan: "asc" },
  });
  const diagnosis = kondisi
    .map((c) => {
      const d = v.diagnosis.find((x) => x.icdKode !== null && kunciCondition(x.icdKode) === c.kunciLokal);
      return d ? { conditionId: c.resourceIdRemote!, nama: d.icdNama, peran: d.peran } : null;
    })
    .filter((x) => x !== null)
    .sort((a, b) => (a.peran === b.peran ? 0 : a.peran === "UTAMA" ? -1 : 1));
  try {
    const payload = petaEncounter(data, { id: encId, status: "finished", diagnosis });
    await tandai(enc.id, { payload: payload as Prisma.InputJsonValue, percobaan: terbaru.percobaan + 1 });
    await fhir(k, "PUT", `Encounter/${encId}`, payload);
    await tandai(enc.id, { status: "TERKIRIM", dikirimAt: new Date(), errorRingkas: null });
  } catch (err) {
    if (!(err instanceof GalatSatusehat)) throw err;
    await tunda(terbaru, err);
    return "tertunda";
  }
  return "selesai";
}

let berjalan: Promise<{ diproses: number }> | null = null;

// Kunci advisory PostgreSQL agar hanya satu pengiriman berjalan di seluruh server. Penjaga `berjalan` di memori tidak
// cukup: tombol "Kirim sekarang" (server action) dan jadwal proses utama (route handler) dapat memuat modul ini
// sebagai instance terpisah, dan dua pengiriman bersamaan menggandakan resource di SATUSEHAT.
const KUNCI_OUTBOX = 7_120_301;
const BATAS_TUNGGU_KUNCI = "120s";

async function denganKunciOutbox(fn: () => Promise<{ diproses: number }>) {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  c.on("error", () => {});
  await c.connect();
  try {
    try {
      await c.query(`SET lock_timeout = '${BATAS_TUNGGU_KUNCI}'`);
      // Menunggu pengiriman lain selesai, lalu memproses sisa antrean (biasanya sudah kosong).
      await c.query("SELECT pg_advisory_lock($1)", [KUNCI_OUTBOX]);
    } catch (err) {
      if ((err as { code?: string }).code === "55P03") return { diproses: 0 };
      throw err;
    }
    try {
      return await fn();
    } finally {
      await c.query("SELECT pg_advisory_unlock($1)", [KUNCI_OUTBOX]).catch(() => {});
    }
  } finally {
    await c.end().catch(() => {});
  }
}

export function prosesOutbox(): Promise<{ diproses: number }> {
  berjalan ??= denganKunciOutbox(jalankan).finally(() => {
    berjalan = null;
  });
  return berjalan;
}

async function jalankan() {
  const k = await kredensial();
  if (!k) return { diproses: 0 };
  const antre = await db.satusehatOutbox.findMany({
    where: { status: "MENUNGGU", berikutnyaAt: { lte: new Date() } },
    select: { pemeriksaanId: true },
    distinct: ["pemeriksaanId"],
    take: 20,
  });
  let diproses = 0;
  for (const { pemeriksaanId } of antre) {
    try {
      await prosesPemeriksaan(k, pemeriksaanId);
    } catch (err) {
      if (err instanceof GalatSatusehat && err.jenis === "KREDENSIAL") {
        await db.satusehatOutbox.updateMany({
          where: { pemeriksaanId, status: "MENUNGGU" },
          data: { berikutnyaAt: new Date(Date.now() + jedaUlang(4)), errorRingkas: err.message },
        });
        break;
      }
      if (err instanceof GalatSatusehat) {
        await db.satusehatOutbox.updateMany({
          where: { pemeriksaanId, status: "MENUNGGU" },
          data: { berikutnyaAt: new Date(Date.now() + jedaUlang(1)), errorRingkas: err.message },
        });
        continue;
      }
      throw err;
    }
    diproses++;
    const st = await statusPemeriksaan(pemeriksaanId);
    if (st.status === "BERHASIL" || st.status === "GAGAL" || st.status === "PERLU_TINJAUAN")
      await db.$transaction((tx) =>
        tulisAudit(tx, {
          aksi: st.status === "BERHASIL" ? "satusehat.terkirim" : "satusehat.bermasalah",
          entitas: "pemeriksaan",
          entitasId: pemeriksaanId,
          ringkasan: { status: st.status },
        }),
      );
  }
  return { diproses };
}

export async function kirimUlang(pemeriksaanId: string) {
  const n = await db.$transaction(async (tx) => {
    const r = await tx.satusehatOutbox.updateMany({
      where: {
        pemeriksaanId,
        status: { in: ["GAGAL", "PERLU_TINJAUAN"] },
        NOT: { errorRingkas: { startsWith: "Dihapus pada koreksi" } },
      },
      data: { status: "MENUNGGU", percobaan: 0, berikutnyaAt: new Date(), errorRingkas: null },
    });
    await tx.satusehatOutbox.updateMany({
      where: { pemeriksaanId, status: "MENUNGGU" },
      data: { berikutnyaAt: new Date() },
    });
    if (r.count)
      await tulisAudit(tx, {
        aksi: "satusehat.kirim_ulang",
        entitas: "pemeriksaan",
        entitasId: pemeriksaanId,
        ringkasan: { jumlah: r.count },
      });
    return r.count;
  });
  return n;
}

export async function statusPemeriksaan(pemeriksaanId: string): Promise<{
  status: StatusSatusehat;
  rincian: { resourceType: string; status: string; error: string | null; dikirimAt: Date | null }[];
}> {
  const [c, rows] = await Promise.all([
    db.satusehatConfig.findUnique({ where: { id: 1 }, select: { aktif: true } }),
    db.satusehatOutbox.findMany({ where: { pemeriksaanId }, orderBy: [{ resourceType: "desc" }, { urutan: "asc" }] }),
  ]);
  return {
    status: ringkasStatus(
      !!c?.aktif,
      rows.map((r) => r.status),
    ),
    rincian: rows.map((r) => ({
      resourceType: r.resourceType,
      status: r.status,
      error: r.errorRingkas,
      dikirimAt: r.dikirimAt,
    })),
  };
}

export async function ringkasanOutbox() {
  const kelompok = await db.satusehatOutbox.groupBy({ by: ["status"], _count: { _all: true } });
  const jumlah = Object.fromEntries(kelompok.map((k) => [k.status, k._count._all])) as Record<string, number>;
  const bermasalah = await db.satusehatOutbox.findMany({
    where: { status: { in: ["GAGAL", "PERLU_TINJAUAN"] } },
    distinct: ["pemeriksaanId"],
    orderBy: { updatedAt: "desc" },
    take: 20,
    select: {
      pemeriksaanId: true,
      status: true,
      errorRingkas: true,
      pemeriksaan: { select: { waktuKunjungan: true, pasien: { select: { nama: true, nomorRm: true } } } },
    },
  });
  return { jumlah, bermasalah };
}
