import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import type { SetupData } from "@/lib/schemas/auth";
import { tulisAudit } from "../audit";
import { db } from "../db";
import { dpapiEncrypt } from "../main-bridge";
import { bungkus, cocokRahasia, hashRahasia, turunkanKek } from "./crypto";
import { buatSesi } from "./session";

const BATAS_GAGAL = 5;
const JEDA_DASAR_MS = 30_000;
const JEDA_MAKS_MS = 15 * 60_000;

export type Logo = { data: Buffer; mime: string };

export async function sudahSetup() {
  return (await db.akunDokter.count()) > 0;
}

export async function selesaikanSetup(input: SetupData, logo: Logo | null) {
  if (await sudahSetup()) throw new DomainError("TIDAK_DIIZINKAN", "Aplikasi sudah memiliki akun dokter.");

  const [passwordHash, recoveryHash] = await Promise.all([
    hashRahasia(input.akun.password),
    hashRahasia(input.kodePemulihan),
  ]);
  const dek = randomBytes(32);
  const { kek, kdf } = await turunkanKek(input.backup.password);
  const dekTerbungkus = bungkus(kek, dek);
  const dekDpapi = await dpapiEncrypt(dek.toString("base64"));
  dek.fill(0);
  kek.fill(0);

  return db.$transaction(async (tx) => {
    await tx.profilPraktik.create({
      data: {
        namaDokter: input.profil.namaDokter,
        str: input.profil.str,
        sip: input.profil.sip,
        namaPraktik: input.praktik.namaPraktik,
        alamatPraktik: input.praktik.alamatPraktik,
        teleponPraktik: input.praktik.teleponPraktik,
        zonaWaktu: input.praktik.zonaWaktu,
        logo: logo ? new Uint8Array(logo.data) : null,
        logoMime: logo?.mime ?? null,
      },
    });
    await tx.akunDokter.create({ data: { username: input.akun.username, passwordHash, recoveryHash } });
    await tx.formatRm.create({
      data: {
        prefix: input.formatRm.prefix,
        panjangAngka: input.formatRm.panjangAngka,
        nomorBerikutnya: input.formatRm.nomorAwal,
      },
    });
    await tx.kunciBackup.create({ data: { dekDpapi, dekTerbungkus, kdf: kdf as unknown as Prisma.InputJsonValue } });
    await tulisAudit(tx, {
      aksi: "setup.selesai",
      entitas: "profil_praktik",
      entitasId: "1",
      ringkasan: { username: input.akun.username, zonaWaktu: input.praktik.zonaWaktu, logo: !!logo },
    });
    const sesi = await buatSesi(tx);
    await tulisAudit(tx, { aksi: "sesi.mulai", entitas: "sesi", entitasId: sesi.id, ringkasan: { cara: "setup" } });
    return sesi;
  });
}

async function akun() {
  const a = await db.akunDokter.findUnique({ where: { id: 1 } });
  if (!a) throw new DomainError("TIDAK_DIIZINKAN", "Aplikasi belum disiapkan.");
  return a;
}

function pesanJeda(ms: number) {
  const detik = Math.ceil(ms / 1000);
  const waktu = detik >= 60 ? `${Math.ceil(detik / 60)} menit` : `${detik} detik`;
  return `Terlalu banyak percobaan yang gagal. Coba lagi dalam ${waktu}.`;
}

async function pastikanTidakDibatasi() {
  const a = await akun();
  const sisa = a.terkunciSampai ? a.terkunciSampai.getTime() - Date.now() : 0;
  if (sisa > 0) throw new DomainError("PERCOBAAN_DIBATASI", pesanJeda(sisa));
  return a;
}

async function catatGagal(aksi: string) {
  await db.$transaction(async (tx) => {
    const a = await tx.akunDokter.update({ where: { id: 1 }, data: { gagalLogin: { increment: 1 } } });
    let terkunciSampai: Date | null = null;
    if (a.gagalLogin >= BATAS_GAGAL) {
      const jeda = Math.min(JEDA_DASAR_MS * 2 ** (a.gagalLogin - BATAS_GAGAL), JEDA_MAKS_MS);
      terkunciSampai = new Date(Date.now() + jeda);
      await tx.akunDokter.update({ where: { id: 1 }, data: { terkunciSampai } });
    }
    await tulisAudit(tx, {
      aksi,
      entitas: "akun_dokter",
      entitasId: "1",
      ringkasan: { percobaan: a.gagalLogin, dibatasi: !!terkunciSampai },
    });
  });
}

export async function resetGagal(tx: Prisma.TransactionClient) {
  await tx.akunDokter.update({ where: { id: 1 }, data: { gagalLogin: 0, terkunciSampai: null } });
}

export async function masuk(username: string, password: string) {
  const a = await pastikanTidakDibatasi();
  const cocok = await cocokRahasia(a.passwordHash, password);
  if (!cocok || username.trim().toLowerCase() !== a.username) {
    await catatGagal("login.gagal");
    throw new DomainError("KREDENSIAL");
  }
  return db.$transaction(async (tx) => {
    await resetGagal(tx);
    const sesi = await buatSesi(tx);
    await tulisAudit(tx, { aksi: "sesi.mulai", entitas: "sesi", entitasId: sesi.id, ringkasan: { cara: "login" } });
    return sesi;
  });
}

export async function kunciSesi(id: string, alasan: "manual" | "idle" | "windows") {
  await db.$transaction(async (tx) => {
    const r = await tx.sesi.updateMany({
      where: { id, berakhirAt: null, dikunciAt: null },
      data: { dikunciAt: new Date() },
    });
    if (r.count) await tulisAudit(tx, { aksi: "sesi.kunci", entitas: "sesi", entitasId: id, ringkasan: { alasan } });
  });
}

export async function kunciSemuaSesi(alasan: "windows") {
  await db.$transaction(async (tx) => {
    const aktif = await tx.sesi.findMany({ where: { berakhirAt: null, dikunciAt: null }, select: { id: true } });
    if (aktif.length === 0) return;
    await tx.sesi.updateMany({ where: { id: { in: aktif.map((s) => s.id) } }, data: { dikunciAt: new Date() } });
    for (const s of aktif)
      await tulisAudit(tx, { aksi: "sesi.kunci", entitas: "sesi", entitasId: s.id, ringkasan: { alasan } });
  });
}

export async function verifikasiPasswordDokter(password: string, aksiGagal: string) {
  const a = await pastikanTidakDibatasi();
  if (!(await cocokRahasia(a.passwordHash, password))) {
    await catatGagal(aksiGagal);
    throw new DomainError("KREDENSIAL", "Kata sandi tidak sesuai.", { password: "Kata sandi tidak sesuai" });
  }
}

export async function bukaKunci(id: string, password: string) {
  await verifikasiPasswordDokter(password, "sesi.buka_gagal");
  await db.$transaction(async (tx) => {
    await resetGagal(tx);
    const r = await tx.sesi.updateMany({
      where: { id, berakhirAt: null },
      data: { dikunciAt: null, aktivitasTerakhirAt: new Date(), modePasienConsentId: null },
    });
    if (!r.count) throw new DomainError("TIDAK_DIIZINKAN");
    await tulisAudit(tx, { aksi: "sesi.buka", entitas: "sesi", entitasId: id });
  });
}

export async function akhiriSesi(id: string, alasan: "logout") {
  await db.$transaction(async (tx) => {
    const r = await tx.sesi.updateMany({
      where: { id, berakhirAt: null },
      data: { berakhirAt: new Date(), alasanBerakhir: alasan },
    });
    if (r.count) await tulisAudit(tx, { aksi: "sesi.akhir", entitas: "sesi", entitasId: id, ringkasan: { alasan } });
  });
}

export async function akhiriSemuaSesiSaatMulai() {
  if (!(await sudahSetup())) return;
  await db.$transaction(async (tx) => {
    const r = await tx.sesi.updateMany({
      where: { berakhirAt: null },
      data: { berakhirAt: new Date(), alasanBerakhir: "aplikasi_dimulai" },
    });
    if (r.count)
      await tulisAudit(tx, { aksi: "sesi.akhir_massal", ringkasan: { alasan: "aplikasi_dimulai", jumlah: r.count } });
  });
}

export async function pulihkanAkses(username: string, kode: string, passwordBaru: string, kodeBaru: string) {
  const a = await pastikanTidakDibatasi();
  const cocok = await cocokRahasia(a.recoveryHash, kode);
  if (!cocok || username.trim().toLowerCase() !== a.username) {
    await catatGagal("pemulihan.gagal");
    throw new DomainError("KREDENSIAL", "Username atau kode pemulihan tidak sesuai.");
  }
  const [passwordHash, recoveryHash] = await Promise.all([hashRahasia(passwordBaru), hashRahasia(kodeBaru)]);
  await db.$transaction(async (tx) => {
    await tx.akunDokter.update({
      where: { id: 1 },
      data: { passwordHash, recoveryHash, passwordDiubahAt: new Date(), gagalLogin: 0, terkunciSampai: null },
    });
    await tx.sesi.updateMany({
      where: { berakhirAt: null },
      data: { berakhirAt: new Date(), alasanBerakhir: "pemulihan" },
    });
    await tulisAudit(tx, {
      aksi: "pemulihan.berhasil",
      entitas: "akun_dokter",
      entitasId: "1",
      ringkasan: { kodeDiganti: true },
    });
  });
}

async function verifikasiPasswordAktif(password: string) {
  const a = await pastikanTidakDibatasi();
  if (!(await cocokRahasia(a.passwordHash, password))) {
    await catatGagal("verifikasi.gagal");
    throw new DomainError("KREDENSIAL", "Kata sandi saat ini tidak sesuai.", {
      passwordLama: "Kata sandi saat ini tidak sesuai",
    });
  }
  await db.akunDokter.update({ where: { id: 1 }, data: { gagalLogin: 0, terkunciSampai: null } });
}

export async function gantiPassword(sesiId: string, lama: string, baru: string) {
  await verifikasiPasswordAktif(lama);
  if (lama === baru)
    throw new DomainError("VALIDASI", "Kata sandi baru harus berbeda.", {
      passwordBaru: "Harus berbeda dari kata sandi saat ini",
    });
  const passwordHash = await hashRahasia(baru);
  await db.$transaction(async (tx) => {
    await tx.akunDokter.update({ where: { id: 1 }, data: { passwordHash, passwordDiubahAt: new Date() } });
    await tx.sesi.updateMany({
      where: { berakhirAt: null, id: { not: sesiId } },
      data: { berakhirAt: new Date(), alasanBerakhir: "ganti_password" },
    });
    await tulisAudit(tx, { aksi: "akun.ganti_password", entitas: "akun_dokter", entitasId: "1" });
  });
}

export async function gantiKodePemulihan(password: string, kodeBaru: string) {
  await verifikasiPasswordAktif(password);
  const recoveryHash = await hashRahasia(kodeBaru);
  await db.$transaction(async (tx) => {
    await tx.akunDokter.update({ where: { id: 1 }, data: { recoveryHash } });
    await tulisAudit(tx, { aksi: "akun.ganti_kode_pemulihan", entitas: "akun_dokter", entitasId: "1" });
  });
}

export async function ubahIdle(menit: number) {
  await db.$transaction(async (tx) => {
    const lama = await tx.profilPraktik.findUnique({ where: { id: 1 }, select: { idleMenit: true } });
    await tx.profilPraktik.update({ where: { id: 1 }, data: { idleMenit: menit } });
    await tulisAudit(tx, {
      aksi: "keamanan.ubah_idle",
      entitas: "profil_praktik",
      entitasId: "1",
      ringkasan: { dari: lama?.idleMenit, ke: menit },
    });
  });
}
