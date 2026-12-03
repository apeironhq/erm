import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";
import { bukaDek, BdbakError, turunkanKek, type KdfInfo } from "./bdbak";
import { BackupError, type layananBackup } from "./backup";
import { applyMigrations } from "./migrations";

/**
 * Mulai Praktik Baru: database praktik lama diarsipkan sebagai `brinadental_arsip_<stempel>` dan tidak pernah dihapus
 * di sini. Backup arsip ditulis sebagai .bdbak di folder arsip-praktik (tanpa DPAPI). Database baru dibuat kosong
 * sehingga Setup Wizard muncul kembali.
 *
 * Penanda `peralihan.json` mencatat fase. Jika aplikasi berhenti di tengah, pemulihan dijalankan saat boot sebelum
 * database dibuka: database arsip dikembalikan sebagai `brinadental` dan database baru yang setengah jadi dibuang.
 */

export const DB_AKTIF = "brinadental";
const AWALAN_ARSIP = "brinadental_arsip_";
export const FOLDER_ARSIP = "arsip-praktik";

type Fase = "ARSIP" | "TUKAR" | "BARU";
type Penanda = { fase: Fase; arsip: string; mulai: string };

export type KontekPraktik = {
  dbAktif?: string;
  dataRoot: string;
  migrationsDir: string;
  urlDb: (nama: string) => string;
  backup: ReturnType<typeof layananBackup>;
  gantiInstalasi: () => void;
  log: (pesan: string) => void;
};

function dbAktif(k: KontekPraktik) {
  return k.dbAktif ?? DB_AKTIF;
}

function berkasPenanda(k: KontekPraktik) {
  return path.join(k.dataRoot, "config", "peralihan.json");
}

async function tulisPenanda(k: KontekPraktik, p: Penanda) {
  await mkdir(path.dirname(berkasPenanda(k)), { recursive: true });
  const tmp = `${berkasPenanda(k)}.tmp`;
  await writeFile(tmp, JSON.stringify(p));
  await rename(tmp, berkasPenanda(k));
}

async function bacaPenanda(k: KontekPraktik): Promise<Penanda | null> {
  if (!existsSync(berkasPenanda(k))) return null;
  return JSON.parse(await readFile(berkasPenanda(k), "utf8")) as Penanda;
}

async function denganAdmin<T>(k: KontekPraktik, fn: (c: Client) => Promise<T>) {
  const c = new Client({ connectionString: k.urlDb("postgres") });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

async function adaDb(k: KontekPraktik, nama: string) {
  return denganAdmin(k, async (c) => {
    const r = await c.query("SELECT 1 FROM pg_database WHERE datname = $1", [nama]);
    return (r.rowCount ?? 0) > 0;
  });
}

async function putusKoneksi(c: Client, nama: string) {
  await c.query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
    [nama],
  );
}

/** Mengembalikan keadaan database bila peralihan terhenti. Dipanggil saat boot sebelum database dibuka. */
export async function pulihkanPeralihan(k: KontekPraktik) {
  const p = await bacaPenanda(k);
  if (!p) return false;
  if (p.fase === "ARSIP") {
    await rm(berkasPenanda(k), { force: true });
    k.log(`peralihan dibatalkan sebelum database diubah (fase ${p.fase})`);
    return true;
  }
  if (await adaDb(k, p.arsip)) {
    await denganAdmin(k, async (c) => {
      await putusKoneksi(c, dbAktif(k));
      if (await adaDb(k, dbAktif(k))) await c.query(`DROP DATABASE "${dbAktif(k)}"`);
      await c.query(`ALTER DATABASE "${p.arsip}" RENAME TO "${dbAktif(k)}"`);
    });
    k.log(`peralihan dibatalkan; ${p.arsip} dikembalikan sebagai ${dbAktif(k)}`);
  }
  await rm(berkasPenanda(k), { force: true });
  return true;
}

export async function cekSandiBackup(k: KontekPraktik, sandi: string) {
  const c = new Client({ connectionString: k.urlDb(dbAktif(k)) });
  await c.connect();
  let baris: { dek_terbungkus: string; kdf: KdfInfo }[];
  try {
    baris = (await c.query(`SELECT dek_terbungkus, kdf FROM kunci_backup WHERE id = 1`)).rows;
  } finally {
    await c.end();
  }
  if (!baris[0]) throw new BdbakError("RUSAK", "Kunci backup praktik tidak ditemukan.");
  const kek = await turunkanKek(sandi, baris[0].kdf);
  try {
    bukaDek(kek, baris[0].dek_terbungkus);
  } catch (err) {
    if (err instanceof BdbakError) throw new BackupError("KUNCI_SALAH", "Kata sandi backup tidak sesuai.");
    throw err;
  } finally {
    kek.fill(0);
  }
}

export type HasilPeralihan = { arsip: string; berkasArsip: string };

/**
 * Menjalankan peralihan penuh. Server aplikasi harus sudah berhenti. Mengembalikan hasil bila berhasil; jika gagal,
 * database dikembalikan ke kondisi semula sebelum error dilempar.
 */
export async function mulaiPraktikBaru(k: KontekPraktik, sandiBackup: string): Promise<HasilPeralihan> {
  await cekSandiBackup(k, sandiBackup);
  const stempel = new Date()
    .toISOString()
    .replace(/[-:.TZ]/g, "")
    .slice(0, 15);
  const arsip = `${AWALAN_ARSIP}${stempel}_${randomBytes(2).toString("hex")}`;
  const mulai = new Date().toISOString();

  await tulisPenanda(k, { fase: "ARSIP", arsip, mulai });
  const folder = path.join(k.dataRoot, FOLDER_ARSIP);
  let berkasArsip = "";
  try {
    const hasil = await k.backup.buat("ARSIP_PRAKTIK", folder);
    berkasArsip = hasil.lokasi;
    await k.backup.verifikasiBerkas(berkasArsip);
  } catch (err) {
    if (berkasArsip) await rm(berkasArsip, { force: true });
    await rm(berkasPenanda(k), { force: true });
    throw err;
  }

  await tulisPenanda(k, { fase: "TUKAR", arsip, mulai });
  try {
    await denganAdmin(k, async (c) => {
      await putusKoneksi(c, dbAktif(k));
      await c.query(`ALTER DATABASE "${dbAktif(k)}" RENAME TO "${arsip}"`);
    });
    await tulisPenanda(k, { fase: "BARU", arsip, mulai });
    await denganAdmin(k, (c) => c.query(`CREATE DATABASE "${dbAktif(k)}" TEMPLATE template0 ENCODING 'UTF8'`));
    await applyMigrations(k.urlDb(dbAktif(k)), k.migrationsDir, k.log);
    k.gantiInstalasi();
  } catch (err) {
    k.log(`peralihan gagal, mengembalikan database: ${(err as Error).message}`);
    await pulihkanPeralihan(k);
    throw err;
  }
  await rm(berkasPenanda(k), { force: true });
  k.log(`praktik baru dimulai; arsip praktik lama: ${arsip}`);
  return { arsip, berkasArsip };
}
