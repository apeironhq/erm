import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, open, readdir, rm, statfs } from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import { Client } from "pg";
import {
  bacaHeaderBdbak,
  BdbakError,
  bukaDek,
  dekripsiBdbak,
  tulisBdbak,
  turunkanKek,
  type HeaderBdbak,
  type JenisBackup,
  type KdfInfo,
} from "./bdbak";
import { pesanRuangKurang } from "../../src/lib/backup";
import { applyMigrations } from "./migrations";

export const DB_AKTIF = "brinadental";
export const DB_RESTORE = "brinadental_restore";
const MB = 1024 * 1024;

export type KodeBackup =
  | "BELUM_SETUP"
  | "RUANG"
  | "DUMP"
  | "RESTORE"
  | "PERLU_SANDI"
  | "KUNCI_SALAH"
  | "RUSAK"
  | "SKEMA_BARU"
  | "TIDAK_SIAP"
  | "DILINDUNGI";

export class BackupError extends Error {
  constructor(
    public kode: KodeBackup,
    message: string,
  ) {
    super(message);
    this.name = "BackupError";
  }
}

export type KonteksBackup = {
  pgBin: string;
  dataRoot: string;
  migrationsDir: string;
  appVersion: string;
  instalasiId: () => string;
  urlDb: (nama: string) => string;
  dpapiEnkripsi: (teks: string) => string;
  dpapiDekripsi: (data: string) => string;
  log: (m: string) => void;
  dbAktif?: string;
};

export type HasilBackup = {
  lokasi: string;
  ukuran: number;
  checksum: string;
  schemaVersion: string;
  dimulaiAt: string;
};

function pecahUrl(url: string) {
  const u = new URL(url);
  const sandi = decodeURIComponent(u.password);
  u.password = "";
  return { dbname: u.toString(), sandi };
}

function jalankan(exe: string, args: string[], sandi: string) {
  const child = spawn(exe, args, {
    windowsHide: true,
    env: { ...process.env, PGPASSWORD: sandi, PGCLIENTENCODING: "UTF8" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (d: Buffer) => {
    stderr = (stderr + d.toString("utf8")).slice(-4000);
  });
  const selesai = new Promise<number>((resolve) => {
    child.on("error", () => resolve(1));
    child.on("close", (code) => resolve(code ?? 1));
  });
  return { child, selesai, stderr: () => stderr };
}

async function denganKlien<T>(url: string, fn: (c: Client) => Promise<T>) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

function stempel(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export async function ruangKosong(folder: string) {
  let f = folder;
  while (!existsSync(f) && path.dirname(f) !== f) f = path.dirname(f);
  const s = await statfs(f);
  return Number(s.bavail) * Number(s.bsize);
}

/** Arsip praktik lama disimpan di folder `arsip-praktik` dan tidak boleh dihapus lewat jalur aplikasi (T4). */
export function dilindungiDariHapus(berkas: string, dataRoot: string) {
  const folder = path.resolve(dataRoot, "arsip-praktik") + path.sep;
  return path.resolve(berkas).toLowerCase().startsWith(folder.toLowerCase());
}

/** Penghapusan berkas backup atas permintaan pengguna. Arsip praktik ditolak: hanya boleh dihapus manual di luar aplikasi. */
export async function hapusBerkasBackup(berkas: string, dataRoot: string) {
  if (dilindungiDariHapus(berkas, dataRoot))
    throw new BackupError("DILINDUNGI", "Arsip praktik tidak dapat dihapus dari aplikasi.");
  await rm(berkas, { force: true });
}

export function satuDrive(a: string, b: string) {
  return path.parse(path.resolve(a)).root.toLowerCase() === path.parse(path.resolve(b)).root.toLowerCase();
}

export function layananBackup(k: KonteksBackup) {
  const folderBawaan = path.join(k.dataRoot, "backups");
  const dbAktif = k.dbAktif ?? DB_AKTIF;
  const dbRestore = `${dbAktif}_restore`;
  const awalanLama = `${dbAktif}_sebelum_`;
  let siap: { berkas: string; header: HeaderBdbak; dibuat: number } | null = null;

  async function adminSql(fn: (c: Client) => Promise<void>) {
    await denganKlien(k.urlDb("postgres"), fn);
  }

  async function putusKoneksi(c: Client, nama: string[]) {
    await c.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = ANY($1::text[]) AND pid <> pg_backend_pid()`,
      [nama],
    );
  }

  async function hapusDbRestore() {
    await adminSql(async (c) => {
      await putusKoneksi(c, [dbRestore]);
      await c.query(`DROP DATABASE IF EXISTS "${dbRestore}"`);
    });
  }

  async function migrasiLokal() {
    if (!existsSync(k.migrationsDir)) return [];
    return (await readdir(k.migrationsDir, { withFileTypes: true }))
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
  }

  async function buat(jenis: JenisBackup, folder = folderBawaan): Promise<HasilBackup> {
    const dimulaiAt = new Date().toISOString();
    const url = k.urlDb(dbAktif);
    const data = await denganKlien(url, async (c) => {
      const kunci = await c.query<{ dek_dpapi: string; dek_terbungkus: string; kdf: KdfInfo }>(
        `SELECT dek_dpapi, dek_terbungkus, kdf FROM kunci_backup WHERE id = 1`,
      );
      if (!kunci.rows[0]) throw new BackupError("BELUM_SETUP", "Setup awal belum selesai.");
      const skema = await c.query<{ migration_name: string }>(
        `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name DESC LIMIT 1`,
      );
      const besar = await c.query<{ n: string }>(`SELECT pg_database_size(current_database())::text AS n`);
      return { kunci: kunci.rows[0], skema: skema.rows[0]?.migration_name ?? "", besar: Number(besar.rows[0].n) };
    });
    await mkdir(folder, { recursive: true });
    const perlu = Math.ceil(data.besar * 0.6) + 50 * MB;
    const tersedia = await ruangKosong(folder);
    if (tersedia < perlu)
      throw new BackupError(
        "RUANG",
        pesanRuangKurang(
          "Ruang disk di lokasi backup tidak cukup. Kosongkan ruang atau pilih lokasi lain.",
          perlu,
          tersedia,
        ),
      );
    const dek = Buffer.from(k.dpapiDekripsi(data.kunci.dek_dpapi), "base64");
    const header: HeaderBdbak = {
      format: "bdbak",
      formatVersion: 1,
      appVersion: k.appVersion,
      schemaVersion: data.skema,
      createdAt: new Date().toISOString(),
      instalasiId: k.instalasiId(),
      jenis,
      dekTerbungkus: data.kunci.dek_terbungkus,
      // Arsip praktik tidak boleh bisa dibuka lewat DPAPI pada instalasi yang sama (T2): selalu minta sandi.
      dekDpapi: jenis === "ARSIP_PRAKTIK" ? "" : data.kunci.dek_dpapi,
      kdf: data.kunci.kdf,
    };
    const lokasi = path.join(folder, `BrinaDental-${jenis.toLowerCase().replace("_", "-")}-${stempel()}.bdbak`);
    const { dbname, sandi } = pecahUrl(url);
    const proses = jalankan(
      path.join(k.pgBin, "pg_dump.exe"),
      ["--format=custom", "--compress=6", "--no-owner", "--no-privileges", `--dbname=${dbname}`],
      sandi,
    );
    try {
      const [hasil, kode] = await Promise.all([
        tulisBdbak(lokasi, header, dek, proses.child.stdout as Readable),
        proses.selesai,
      ]);
      if (kode !== 0) throw new BackupError("DUMP", `pg_dump gagal: ${proses.stderr().slice(-300)}`);
      k.log(`backup ${jenis} selesai: ${path.basename(lokasi)} (${hasil.ukuran} byte)`);
      return { lokasi, ukuran: hasil.ukuran, checksum: hasil.checksum, schemaVersion: data.skema, dimulaiAt };
    } catch (err) {
      await rm(lokasi, { force: true });
      if (err instanceof BackupError) throw err;
      const pesan = err instanceof Error ? err.message : String(err);
      if (/ENOSPC/i.test(pesan)) throw new BackupError("RUANG", "Ruang disk habis saat menulis backup.");
      throw new BackupError("DUMP", `Backup gagal dibuat: ${pesan.slice(0, 200)}`);
    }
  }

  async function info(folder?: string) {
    const target = folder || folderBawaan;
    return {
      folderBawaan,
      folder: target,
      ruangKosong: await ruangKosong(target).catch(() => null),
      satuDriveDenganData: satuDrive(target, k.dataRoot),
    };
  }

  async function siapkanRestore(berkas: string, sandiBackup: string | null) {
    siap = null;
    let infoBerkas;
    try {
      infoBerkas = await bacaHeaderBdbak(berkas);
    } catch (err) {
      if (err instanceof BdbakError) throw new BackupError("RUSAK", err.message);
      throw new BackupError("RUSAK", "Berkas backup tidak dapat dibaca.");
    }
    const h = infoBerkas.header;
    if (!(await migrasiLokal()).includes(h.schemaVersion))
      throw new BackupError(
        "SKEMA_BARU",
        "Backup berasal dari versi aplikasi yang lebih baru. Perbarui aplikasi lebih dulu.",
      );
    let dek: Buffer | null = null;
    const instalasiSama = h.instalasiId === k.instalasiId();
    if (instalasiSama && h.dekDpapi) {
      try {
        dek = Buffer.from(k.dpapiDekripsi(h.dekDpapi), "base64");
      } catch {
        dek = null;
      }
    }
    if (!dek) {
      if (!sandiBackup) throw new BackupError("PERLU_SANDI", "Masukkan kata sandi backup untuk membuka berkas ini.");
      try {
        dek = bukaDek(await turunkanKek(sandiBackup, h.kdf), h.dekTerbungkus);
      } catch {
        throw new BackupError("KUNCI_SALAH", "Kata sandi backup tidak sesuai.");
      }
    }
    const tmp = path.join(k.dataRoot, "tmp");
    await mkdir(tmp, { recursive: true });
    const perluPulih = infoBerkas.ukuran * 6 + 100 * MB;
    const tersediaPulih = await ruangKosong(tmp);
    if (tersediaPulih < perluPulih)
      throw new BackupError(
        "RUANG",
        pesanRuangKurang(
          "Ruang disk tidak cukup untuk memulihkan backup ini. Data saat ini tidak diubah.",
          perluPulih,
          tersediaPulih,
        ),
      );
    const dump = path.join(tmp, `restore-${randomBytes(6).toString("hex")}.dump`);
    try {
      try {
        await dekripsiBdbak(berkas, infoBerkas, dek, dump);
      } catch (err) {
        if (err instanceof BdbakError)
          throw new BackupError(err.code === "KUNCI_SALAH" ? "KUNCI_SALAH" : "RUSAK", err.message);
        throw err;
      }
      await hapusDbRestore();
      await adminSql(async (c) => {
        await c.query(`CREATE DATABASE "${dbRestore}" TEMPLATE template0 ENCODING 'UTF8'`);
      });
      const url = k.urlDb(dbRestore);
      const { dbname, sandi } = pecahUrl(url);
      const proses = jalankan(
        path.join(k.pgBin, "pg_restore.exe"),
        ["--no-owner", "--no-privileges", "--exit-on-error", `--dbname=${dbname}`, dump],
        sandi,
      );
      proses.child.stdout.resume();
      if ((await proses.selesai) !== 0)
        throw new BackupError("RESTORE", `Isi backup tidak dapat dipulihkan: ${proses.stderr().slice(-300)}`);
      await applyMigrations(url, k.migrationsDir, k.log);
      await denganKlien(url, async (c) => {
        const r = await c.query(`UPDATE kunci_backup SET dek_dpapi = $1 WHERE id = 1`, [
          k.dpapiEnkripsi(dek.toString("base64")),
        ]);
        if (r.rowCount !== 1) throw new BackupError("RESTORE", "Backup tidak berisi kunci data.");
      });
      siap = { berkas, header: h, dibuat: Date.now() };
      k.log(`restore disiapkan dari ${path.basename(berkas)}`);
      return {
        database: dbRestore,
        header: {
          appVersion: h.appVersion,
          schemaVersion: h.schemaVersion,
          createdAt: h.createdAt,
          jenis: h.jenis,
          instalasiSama,
        },
      };
    } catch (err) {
      await hapusDbRestore().catch(() => {});
      if (err instanceof BackupError) throw err;
      throw new BackupError(
        "RESTORE",
        `Pemulihan gagal: ${err instanceof Error ? err.message.slice(0, 200) : String(err)}`,
      );
    } finally {
      await rm(dump, { force: true });
    }
  }

  function siapDipakai() {
    if (!siap || Date.now() - siap.dibuat > 30 * 60_000)
      throw new BackupError("TIDAK_SIAP", "Pemulihan belum disiapkan atau sudah kedaluwarsa. Periksa berkas lagi.");
    return siap;
  }

  async function batalRestore() {
    siap = null;
    await hapusDbRestore();
  }

  async function tukarDatabase() {
    const s = siapDipakai();
    const lama = `${awalanLama}${stempel().replace("-", "_")}`;
    await adminSql(async (c) => {
      await putusKoneksi(c, [dbAktif, dbRestore]);
      await c.query(`ALTER DATABASE "${dbAktif}" RENAME TO "${lama}"`);
      try {
        await c.query(`ALTER DATABASE "${dbRestore}" RENAME TO "${dbAktif}"`);
      } catch (err) {
        await c.query(`ALTER DATABASE "${lama}" RENAME TO "${dbAktif}"`);
        throw err;
      }
      // Database sebelum pemulihan tidak dihapus di sini: setiap database yang pernah aktif adalah data praktik
      // dan hanya boleh dihapus manual (lihat docs/rancangan/mulai-praktik-baru.md, T1).
    });
    siap = null;
    k.log(`database dipulihkan dari ${path.basename(s.berkas)}; data sebelumnya disimpan sebagai ${lama}`);
    return { header: s.header, databaseSebelumnya: lama };
  }

  async function verifikasiBerkas(berkas: string) {
    const infoBerkas = await bacaHeaderBdbak(berkas);
    const kunci = await denganKlien(k.urlDb(dbAktif), (c) =>
      c.query<{ dek_dpapi: string }>(`SELECT dek_dpapi FROM kunci_backup WHERE id = 1`),
    );
    if (!kunci.rows[0]) throw new BackupError("BELUM_SETUP", "Setup awal belum selesai.");
    const dek = Buffer.from(k.dpapiDekripsi(kunci.rows[0].dek_dpapi), "base64");
    const tmp = path.join(k.dataRoot, "tmp");
    await mkdir(tmp, { recursive: true });
    const dump = path.join(tmp, `verifikasi-${randomBytes(6).toString("hex")}.dump`);
    try {
      await dekripsiBdbak(berkas, infoBerkas, dek, dump);
      const fh = await open(dump, "r");
      const awal = Buffer.alloc(5);
      try {
        await fh.read(awal, 0, 5, 0);
      } finally {
        await fh.close();
      }
      if (awal.toString("latin1") !== "PGDMP") throw new BackupError("RUSAK", "Isi backup tidak dikenali.");
      return infoBerkas.header;
    } catch (err) {
      if (err instanceof BackupError) throw err;
      throw new BackupError("RUSAK", "Backup tidak dapat dibaca kembali.");
    } finally {
      await rm(dump, { force: true });
    }
  }

  async function cariPraUpdate(schemaVersion: string) {
    const folder = path.join(folderBawaan, "pre-update");
    if (!existsSync(folder)) return null;
    const daftar = (await readdir(folder))
      .filter((f) => f.endsWith(".bdbak"))
      .sort()
      .reverse();
    for (const nama of daftar) {
      try {
        const h = (await bacaHeaderBdbak(path.join(folder, nama))).header;
        if (h.schemaVersion === schemaVersion && h.instalasiId === k.instalasiId()) return path.join(folder, nama);
      } catch {
        continue;
      }
    }
    return null;
  }

  async function backupPraUpdate() {
    const hasil = await buat("PRE_UPDATE", path.join(folderBawaan, "pre-update"));
    try {
      await verifikasiBerkas(hasil.lokasi);
    } catch (err) {
      await rm(hasil.lokasi, { force: true });
      throw err;
    }
    return hasil;
  }

  return {
    folderBawaan,
    buat,
    info,
    siapkanRestore,
    batalRestore,
    tukarDatabase,
    siapDipakai,
    verifikasiBerkas,
    cariPraUpdate,
    backupPraUpdate,
  };
}
