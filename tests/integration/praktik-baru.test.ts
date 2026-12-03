import { createCipheriv, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm, writeFile, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { layananBackup, type KonteksBackup } from "../../electron/services/backup";
import { bacaHeaderBdbak, turunkanKek, type KdfInfo } from "../../electron/services/bdbak";
import {
  cekSandiBackup,
  mulaiPraktikBaru,
  pulihkanPeralihan,
  type KontekPraktik,
} from "../../electron/services/praktik-baru";
import { siapkanDatabase } from "../support/db";

const root = path.resolve(import.meta.dirname, "..", "..");
const SANDI = "Sandi-Praktik-Uji-2026";
const NAMA = "praktik_uji_baru";
const palsuDpapi = {
  dpapiEnkripsi: (t: string) => Buffer.from(`dpapi:${t}`).toString("base64"),
  dpapiDekripsi: (d: string) => {
    const s = Buffer.from(d, "base64").toString("utf8");
    if (!s.startsWith("dpapi:")) throw new Error("DPAPI gagal");
    return s.slice(6);
  },
};

let server: string;
let dir: string;
let kdf: KdfInfo;
let dek: Buffer;
let ganti = 0;
let berkasArsip = "";
const buatDb: string[] = [];

function urlDb(nama: string) {
  return server.replace(/\/[^/]+$/, `/${nama}`);
}

async function sql<T extends Record<string, unknown>>(db: string, text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: urlDb(db) });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

async function admin(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: urlDb("postgres") });
  await c.connect();
  try {
    return (await c.query(text, params)).rows;
  } finally {
    await c.end();
  }
}

async function ada(nama: string) {
  return (await admin(`SELECT 1 FROM pg_database WHERE datname = $1`, [nama])).length > 0;
}

async function tanamKunci(db: string) {
  const kek = await turunkanKek(SANDI, kdf);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", kek, iv);
  const ct = Buffer.concat([c.update(dek), c.final()]);
  const terbungkus = Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
  await sql(
    db,
    `INSERT INTO kunci_backup (id, dek_dpapi, dek_terbungkus, kdf, diubah_at) VALUES (1, $1, $2, $3, now())`,
    [palsuDpapi.dpapiEnkripsi(dek.toString("base64")), terbungkus, JSON.stringify(kdf)],
  );
}

function kontek(dbAktif: string) {
  const backup = layananBackup({
    pgBin: path.join(root, "vendor", "pgsql", "bin"),
    dataRoot: dir,
    migrationsDir: path.join(root, "prisma", "migrations"),
    appVersion: "0.0.1-uji",
    instalasiId: () => "instalasi-praktik-uji",
    urlDb,
    dbAktif,
    ...palsuDpapi,
    log: () => {},
  } as KonteksBackup);
  const k: KontekPraktik = {
    dbAktif,
    dataRoot: dir,
    migrationsDir: path.join(root, "prisma", "migrations"),
    urlDb,
    backup,
    gantiInstalasi: () => {
      ganti++;
    },
    log: () => {},
  };
  return k;
}

beforeAll(async () => {
  server = inject("databaseUrl");
  dir = await mkdtemp(path.join(os.tmpdir(), "bd-praktik-"));
  dek = randomBytes(32);
  kdf = { alg: "scrypt", salt: randomBytes(16).toString("base64url"), ln: 14, r: 8, p: 1 };
});

afterAll(async () => {
  for (const nama of [NAMA, ...buatDb]) {
    await admin(`DROP DATABASE IF EXISTS "${nama}"`).catch(() => {});
  }
  await rm(dir, { recursive: true, force: true });
});

describe("Mulai Praktik Baru", () => {
  it("sandi backup yang salah ditolak tanpa mengubah apa pun", async () => {
    await siapkanDatabase(NAMA);
    await tanamKunci(NAMA);
    await expect(cekSandiBackup(kontek(NAMA), "sandi-salah")).rejects.toMatchObject({ kode: "KUNCI_SALAH" });
    expect(await ada(NAMA)).toBe(true);
  });

  it("peralihan sukses: arsip utuh dan terverifikasi, database baru kosong, konfigurasi diganti", async () => {
    const k = kontek(NAMA);
    const hasil = await mulaiPraktikBaru(k, SANDI);
    buatDb.push(hasil.arsip);
    expect(hasil.arsip).toMatch(/^brinadental_arsip_/);
    expect(await ada(hasil.arsip)).toBe(true);
    expect(await sql(hasil.arsip, `SELECT count(*)::int AS n FROM kunci_backup`)).toEqual([{ n: 1 }]);
    expect(await sql(NAMA, `SELECT count(*)::int AS n FROM akun_dokter`)).toEqual([{ n: 0 }]);
    expect(await sql(NAMA, `SELECT count(*)::int AS n FROM "_prisma_migrations"`)).not.toEqual([{ n: 0 }]);
    expect(ganti).toBe(1);
    expect(existsSync(path.join(dir, "config", "peralihan.json"))).toBe(false);

    const berkas = (await readdir(path.join(dir, "arsip-praktik"), { recursive: true }))
      .map((f) => String(f))
      .filter((f) => f.endsWith(".bdbak"));
    expect(berkas.length).toBe(1);
    const h = await bacaHeaderBdbak(path.join(dir, "arsip-praktik", berkas[0]));
    expect(h.header.dekDpapi).toBe("");
    expect(h.header.jenis).toBe("ARSIP_PRAKTIK");
    berkasArsip = path.join(dir, "arsip-praktik", berkas[0]);
  });

  it("berkas arsip praktik selalu meminta sandi backup, walaupun dari instalasi yang sama", async () => {
    const k = kontek(NAMA);
    await expect(k.backup.siapkanRestore(berkasArsip, null)).rejects.toMatchObject({ kode: "PERLU_SANDI" });
    await expect(k.backup.siapkanRestore(berkasArsip, "sandi-salah")).rejects.toMatchObject({ kode: "KUNCI_SALAH" });
    await k.backup.siapkanRestore(berkasArsip, SANDI);
    await k.backup.batalRestore();
  }, 120_000);

  it("pemulihan penanda TUKAR: database arsip kembali sebagai database aktif", async () => {
    await admin(`DROP DATABASE IF EXISTS "${NAMA}"`);
    const arsip = "brinadental_arsip_uji_tukar";
    await siapkanDatabase(arsip);
    await tanamKunci(arsip);
    buatDb.push(arsip);
    await mkdir(path.join(dir, "config"), { recursive: true });
    await writeFile(
      path.join(dir, "config", "peralihan.json"),
      JSON.stringify({ fase: "TUKAR", arsip, mulai: new Date().toISOString() }),
    );
    expect(await ada(NAMA)).toBe(false);
    await pulihkanPeralihan(kontek(NAMA));
    expect(await sql(NAMA, `SELECT count(*)::int AS n FROM kunci_backup`)).toEqual([{ n: 1 }]);
    expect(await ada(arsip)).toBe(false);
    expect(existsSync(path.join(dir, "config", "peralihan.json"))).toBe(false);
  });

  it("pemulihan penanda BARU: database baru yang setengah jadi dibuang dan arsip dikembalikan", async () => {
    await admin(`DROP DATABASE IF EXISTS "${NAMA}"`);
    await siapkanDatabase(NAMA);
    const arsip = "brinadental_arsip_uji_baru";
    await admin(`ALTER DATABASE "${NAMA}" RENAME TO "${arsip}"`);
    await admin(`CREATE DATABASE "${NAMA}" TEMPLATE template0 ENCODING 'UTF8'`);
    await tanamKunci(arsip);
    buatDb.push(arsip);
    await writeFile(
      path.join(dir, "config", "peralihan.json"),
      JSON.stringify({ fase: "BARU", arsip, mulai: new Date().toISOString() }),
    );
    await pulihkanPeralihan(kontek(NAMA));
    expect(await sql(NAMA, `SELECT count(*)::int AS n FROM kunci_backup`)).toEqual([{ n: 1 }]);
    expect(await ada(arsip)).toBe(false);
  });

  it("penanda ARSIP hanya dibersihkan; database tidak disentuh", async () => {
    await writeFile(
      path.join(dir, "config", "peralihan.json"),
      JSON.stringify({ fase: "ARSIP", arsip: "tidak_ada", mulai: new Date().toISOString() }),
    );
    await pulihkanPeralihan(kontek(NAMA));
    expect(await sql(NAMA, `SELECT count(*)::int AS n FROM kunci_backup`)).toEqual([{ n: 1 }]);
    expect(existsSync(path.join(dir, "config", "peralihan.json"))).toBe(false);
  });
});
