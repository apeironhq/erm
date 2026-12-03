import { createCipheriv, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, truncate, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inject } from "vitest";
import { BackupError, layananBackup, type KonteksBackup } from "../../electron/services/backup";
import { tulisBdbak, turunkanKek, type KdfInfo } from "../../electron/services/bdbak";
import { siapkanDatabase } from "../support/db";
import { pasienSchema } from "@/lib/schemas/pasien";

const root = path.resolve(import.meta.dirname, "..", "..");
const SANDI_BACKUP = "Sandi-Backup-Integrasi-2026";
let server: string;
let dir: string;
let dek: Buffer;
let kdf: KdfInfo;

const palsuDpapi = {
  dpapiEnkripsi: (t: string) => Buffer.from(`dpapi:${t}`).toString("base64"),
  dpapiDekripsi: (d: string) => {
    const s = Buffer.from(d, "base64").toString("utf8");
    if (!s.startsWith("dpapi:")) throw new Error("DPAPI gagal");
    return s.slice(6);
  },
};

function konteks(instalasi: string, dpapi = palsuDpapi): KonteksBackup {
  return {
    pgBin: path.join(root, "vendor", "pgsql", "bin"),
    dataRoot: dir,
    migrationsDir: path.join(root, "prisma", "migrations"),
    appVersion: "0.0.1-uji",
    instalasiId: () => instalasi,
    urlDb: (nama) => server.replace(/\/[^/]+$/, `/${nama}`),
    ...dpapi,
    log: () => {},
  };
}

async function sql<T extends Record<string, unknown>>(db: string, text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: server.replace(/\/[^/]+$/, `/${db}`) });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

async function kode(p: Promise<unknown>) {
  try {
    await p;
    return "lolos";
  } catch (err) {
    return err instanceof BackupError ? err.kode : String(err);
  }
}

async function daftarDb() {
  return (await sql<{ datname: string }>("postgres", `SELECT datname FROM pg_database ORDER BY datname`)).map(
    (r) => r.datname,
  );
}

beforeAll(async () => {
  server = inject("databaseUrl");
  dir = await mkdtemp(path.join(os.tmpdir(), "bd-backup-"));
  await siapkanDatabase("brinadental");
  dek = randomBytes(32);
  kdf = { alg: "scrypt", salt: randomBytes(16).toString("base64url"), ln: 14, r: 8, p: 1 };
  const kek = await turunkanKek(SANDI_BACKUP, kdf);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", kek, iv);
  const ct = Buffer.concat([c.update(dek), c.final()]);
  const terbungkus = Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
  await sql(
    "brinadental",
    `INSERT INTO kunci_backup (id, dek_dpapi, dek_terbungkus, kdf, diubah_at) VALUES (1, $1, $2, $3, now())`,
    [palsuDpapi.dpapiEnkripsi(dek.toString("base64")), terbungkus, JSON.stringify(kdf)],
  );
  await sql(
    "brinadental",
    `INSERT INTO profil_praktik (id, nama_dokter, nama_praktik, alamat_praktik, zona_waktu, idle_menit, updated_at)
     VALUES (1, 'drg. Backup Uji', 'Praktik Backup', 'Jalan Uji', 'Asia/Jakarta', 10, now())`,
  );
  await sql(
    "brinadental",
    `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'P-', 4, 1, now())`,
  );
  const pasien = await import("@/server/pasien/service");
  const jenis = (await sql<{ id: number }>("brinadental", `SELECT id FROM master_jenis_pasien LIMIT 1`))[0].id;
  for (const nama of ["Pasien Backup Satu", "Pasien Backup Dua"]) {
    await pasien.buatPasien(
      pasienSchema.parse({
        nama,
        tanggalLahir: "1990-01-01",
        nomorRmManual: "",
        nik: "",
        tempatLahir: "",
        jenisKelamin: "",
        alamat: "",
        agama: "",
        pekerjaan: "",
        statusPernikahan: "",
        kontak: "",
        jenisPasienId: String(jenis),
        riwayatPenyakitStatus: "BELUM_DIKETAHUI",
        riwayatPenyakit: "",
        alergiStatus: "BELUM_DIKETAHUI",
        alergi: "",
      }),
      { konfirmasiDuplikat: true },
    );
  }
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("backup dan restore dengan pg_dump/pg_restore nyata (AC-19)", () => {
  let berkas: string;
  let jumlahAudit: number;

  it("backup terenkripsi tidak memuat data dalam bentuk terbaca", async () => {
    const svc = layananBackup(konteks("instalasi-a"));
    const h = await svc.buat("MANUAL", path.join(dir, "keluar"));
    berkas = h.lokasi;
    expect(path.basename(berkas)).toMatch(/^BrinaDental-manual-\d{8}-\d{6}\.bdbak$/);
    expect(h.schemaVersion).toMatch(/^\d{14}_[a-z_]+$/);
    const isi = await readFile(berkas);
    expect(isi.includes(Buffer.from("Pasien Backup Satu"))).toBe(false);
    expect(isi.includes(Buffer.from("PGDMP"))).toBe(false);
    jumlahAudit = (await sql<{ n: number }>("brinadental", `SELECT count(*)::int AS n FROM audit_log`))[0].n;
  });

  it("berkas terpotong ditolak tanpa menyentuh data aktif", async () => {
    const svc = layananBackup(konteks("instalasi-a"));
    const potong = path.join(dir, "potong.bdbak");
    await writeFile(potong, await readFile(berkas));
    await truncate(potong, (await readFile(berkas)).length - 1000);
    expect(await kode(svc.siapkanRestore(potong, null))).toBe("RUSAK");
    expect(await daftarDb()).not.toContain("brinadental_restore");
    expect((await sql<{ n: number }>("brinadental", `SELECT count(*)::int AS n FROM pasien`))[0].n).toBe(2);
  });

  it("instalasi lain wajib kata sandi backup; sandi salah ditolak", async () => {
    const lain = layananBackup(konteks("instalasi-b", { ...palsuDpapi, dpapiDekripsi: () => "" }));
    expect(await kode(lain.siapkanRestore(berkas, null))).toBe("PERLU_SANDI");
    expect(await kode(lain.siapkanRestore(berkas, "sandi-salah"))).toBe("KUNCI_SALAH");
    expect(await daftarDb()).not.toContain("brinadental_restore");
  });

  it("backup dari skema yang lebih baru ditolak", async () => {
    const svc = layananBackup(konteks("instalasi-a"));
    const baru = path.join(dir, "baru.bdbak");
    await tulisBdbak(
      baru,
      {
        format: "bdbak",
        formatVersion: 1,
        appVersion: "9.9.9",
        schemaVersion: "29991231000000_masa_depan",
        createdAt: new Date().toISOString(),
        instalasiId: "instalasi-a",
        jenis: "MANUAL",
        dekTerbungkus: "x",
        dekDpapi: "",
        kdf,
      },
      dek,
      Readable.from([Buffer.from("isi")]),
    );
    expect(await kode(svc.siapkanRestore(baru, null))).toBe("SKEMA_BARU");
  });

  it("restore di instalasi lain dengan kata sandi memulihkan seluruh data dan audit utuh", async () => {
    await sql("brinadental", `UPDATE pasien SET nama = 'Diubah Setelah Backup' WHERE nama = 'Pasien Backup Dua'`);
    const lain = layananBackup(konteks("instalasi-b"));
    const siap = await lain.siapkanRestore(berkas, SANDI_BACKUP);
    expect(siap.header).toMatchObject({ jenis: "MANUAL", instalasiSama: false, appVersion: "0.0.1-uji" });
    const nama = (await sql<{ nama: string }>("brinadental_restore", `SELECT nama FROM pasien ORDER BY nama`)).map(
      (r) => r.nama,
    );
    expect(nama).toEqual(["Pasien Backup Dua", "Pasien Backup Satu"]);
    expect((await sql<{ n: number }>("brinadental_restore", `SELECT count(*)::int AS n FROM audit_log`))[0].n).toBe(
      jumlahAudit,
    );
    const [k] = await sql<{ dek_dpapi: string }>("brinadental_restore", `SELECT dek_dpapi FROM kunci_backup`);
    expect(palsuDpapi.dpapiDekripsi(k.dek_dpapi)).toBe(dek.toString("base64"));

    process.env.DATABASE_URL = server.replace(/\/[^/]+$/, "/brinadental");
    const { periksaDatabaseRestore } = await import("@/server/backup/service");
    const periksa = await periksaDatabaseRestore("brinadental_restore");
    expect(periksa).toMatchObject({ pasien: 2, audit: { utuh: true, jumlah: jumlahAudit } });

    const hasil = await lain.tukarDatabase();
    expect(hasil.databaseSebelumnya).toMatch(/^brinadental_sebelum_/);
    const dbs = await daftarDb();
    expect(dbs).toContain(hasil.databaseSebelumnya);
    expect(dbs).not.toContain("brinadental_restore");
    expect(
      (await sql<{ nama: string }>("brinadental", `SELECT nama FROM pasien ORDER BY nama`)).map((r) => r.nama),
    ).toEqual(["Pasien Backup Dua", "Pasien Backup Satu"]);
    expect(
      (await sql<{ nama: string }>(hasil.databaseSebelumnya, `SELECT nama FROM pasien ORDER BY nama`)).map(
        (r) => r.nama,
      ),
    ).toContain("Diubah Setelah Backup");
    const trig = await sql<{ n: number }>(
      "brinadental",
      `SELECT count(*)::int AS n FROM pg_trigger WHERE tgname IN ('consent_terkunci', 'pembayaran_terjaga', 'pemeriksaan_terjaga')`,
    );
    expect(trig[0].n).toBe(3);
    // T1: pemulihan kedua tidak boleh menghapus database sebelum-pemulihan yang pertama.
    await new Promise((r) => setTimeout(r, 1100));
    const pertama = hasil.databaseSebelumnya;
    await lain.siapkanRestore(berkas, SANDI_BACKUP);
    const kedua = await lain.tukarDatabase();
    expect(kedua.databaseSebelumnya).not.toBe(pertama);
    expect(await daftarDb()).toEqual(expect.arrayContaining([pertama, kedua.databaseSebelumnya, "brinadental"]));

    await expect(lain.tukarDatabase()).rejects.toMatchObject({ kode: "TIDAK_SIAP" });
  });

  it("restore di instalasi yang sama memakai DPAPI tanpa kata sandi; pembatalan menghapus database sementara", async () => {
    const svc = layananBackup(konteks("instalasi-a"));
    await svc.siapkanRestore(berkas, null);
    expect(await daftarDb()).toContain("brinadental_restore");
    await svc.batalRestore();
    expect(await daftarDb()).not.toContain("brinadental_restore");
    expect(existsSync(path.join(dir, "tmp"))).toBe(true);
  });
});

describe("integritas audit (AC-26)", () => {
  it("perubahan manual pada baris audit terdeteksi", async () => {
    process.env.DATABASE_URL = server.replace(/\/[^/]+$/, "/brinadental");
    const { verifikasiRantaiAudit } = await import("@/server/audit");
    expect((await verifikasiRantaiAudit()).utuh).toBe(true);
    await sql("brinadental", `ALTER TABLE audit_log DISABLE TRIGGER USER`);
    const [baris] = await sql<{ seq: string }>(
      "brinadental",
      `SELECT seq::text FROM audit_log ORDER BY seq LIMIT 1 OFFSET 1`,
    );
    await sql("brinadental", `UPDATE audit_log SET ringkasan = '{"diubah": true}' WHERE seq = $1`, [baris.seq]);
    await sql("brinadental", `ALTER TABLE audit_log ENABLE TRIGGER USER`);
    const r = await verifikasiRantaiAudit();
    expect(r.utuh).toBe(false);
    expect(r.rusakDiSeq).toBe(baris.seq);
  });
});
