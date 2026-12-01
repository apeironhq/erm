import { createCipheriv, randomBytes } from "node:crypto";
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { layananBackup } from "../../electron/services/backup";
import { turunkanKek, type KdfInfo } from "../../electron/services/bdbak";
import { applyMigrations, MigrationError, statusMigrasi } from "../../electron/services/migrations";
import { pasienSchema } from "@/lib/schemas/pasien";
import { drafSchema } from "@/lib/schemas/pemeriksaan";

const root = path.resolve(import.meta.dirname, "..", "..");
const sumberMigrasi = path.join(root, "prisma", "migrations");
const DB = "uji_migrasi";
let server: string;
let url: string;
let dir: string;
let lama: string;
let lengkap: string;
let semua: string[];
let baru: string[];

const dpapi = {
  dpapiEnkripsi: (t: string) => Buffer.from(`dpapi:${t}`).toString("base64"),
  dpapiDekripsi: (d: string) => Buffer.from(d, "base64").toString("utf8").slice(6),
};

async function sql<T extends Record<string, unknown>>(db: string, text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: server.replace(/\/[^/]+$/, `/${db}`) });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

const TABEL = [
  "pasien",
  "pasien_revisi",
  "pemeriksaan",
  "pemeriksaan_versi",
  "diagnosis",
  "tindak_lanjut",
  "tindakan",
  "consent",
  "pembayaran",
  "audit_log",
  "akun_dokter",
  "profil_praktik",
];

// Kolom asli yang harus tetap sama; kolom baru dari migrasi berikutnya diperiksa terpisah.
const KOLOM_ASLI: Record<string, string> = {
  pembayaran: "id, pemeriksaan_id, nominal, tanggal_bayar, catatan, revisi, dibuat_at, diubah_at",
};

async function sidik(db: string) {
  const hasil: Record<string, string> = {};
  for (const t of TABEL) {
    const sumber = KOLOM_ASLI[t] ? `(SELECT ${KOLOM_ASLI[t]} FROM "${t}")` : `"${t}"`;
    const [r] = await sql<{ n: number; h: string | null }>(
      db,
      `SELECT count(*)::int AS n, md5(string_agg(row_to_json(x)::text, '|' ORDER BY row_to_json(x)::text)) AS h FROM ${sumber} x`,
    );
    hasil[t] = `${r.n}:${r.h}`;
  }
  return hasil;
}

async function salinMigrasi(tujuan: string, nama: string[]) {
  await mkdir(tujuan, { recursive: true });
  for (const n of nama) await cp(path.join(sumberMigrasi, n), path.join(tujuan, n), { recursive: true });
}

beforeAll(async () => {
  server = inject("databaseUrl");
  url = server.replace(/\/[^/]+$/, `/${DB}`);
  dir = await mkdtemp(path.join(os.tmpdir(), "bd-migrasi-"));
  semua = (await readdir(sumberMigrasi, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  lama = path.join(dir, "lama");
  lengkap = path.join(dir, "lengkap");
  baru = semua.slice(semua.findIndex((n) => n.endsWith("_backup")));
  await salinMigrasi(
    lama,
    semua.filter((n) => !baru.includes(n)),
  );
  await salinMigrasi(lengkap, semua);
  await sql("postgres", `DROP DATABASE IF EXISTS "${DB}" WITH (FORCE)`);
  await sql("postgres", `CREATE DATABASE "${DB}" TEMPLATE template0 ENCODING 'UTF8'`);
  await applyMigrations(url, lama, () => {});
  process.env.DATABASE_URL = url;

  const kdf: KdfInfo = { alg: "scrypt", salt: randomBytes(16).toString("base64url"), ln: 14, r: 8, p: 1 };
  const dek = randomBytes(32);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", await turunkanKek("Sandi-Uji-Migrasi", kdf), iv);
  const ct = Buffer.concat([c.update(dek), c.final()]);
  await sql(
    DB,
    `INSERT INTO kunci_backup (id, dek_dpapi, dek_terbungkus, kdf, diubah_at) VALUES (1, $1, $2, $3, now())`,
    [
      dpapi.dpapiEnkripsi(dek.toString("base64")),
      Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64"),
      JSON.stringify(kdf),
    ],
  );
  await sql(
    DB,
    `INSERT INTO profil_praktik (id, nama_dokter, nama_praktik, alamat_praktik, zona_waktu, idle_menit, updated_at)
     VALUES (1, 'drg. Migrasi Uji', 'Praktik Migrasi', 'Jalan Uji', 'Asia/Jakarta', 10, now())`,
  );
  await sql(
    DB,
    `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'P-', 4, 1, now())`,
  );
  const pasien = await import("@/server/pasien/service");
  const pem = await import("@/server/pemeriksaan/service");
  const jenis = (await sql<{ id: number }>(DB, `SELECT id FROM master_jenis_pasien LIMIT 1`))[0].id;
  const { id: pasienId } = await pasien.buatPasien(
    pasienSchema.parse({
      nama: "Pasien Migrasi Uji",
      tanggalLahir: "1980-02-03",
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
  const { id } = await pem.buatPemeriksaan(pasienId, "uji-migrasi-0001");
  await pem.simpanDraf(
    id,
    1,
    drafSchema.parse({
      waktuKunjungan: new Date(Date.now() - 600_000).toISOString(),
      subjektif: "Subjektif sebelum pembaruan",
      objektif: "",
      rencanaPerawatan: "",
      riwayatDikonfirmasi: true,
      diagnosis: [],
      tindakLanjut: { tidakAda: true, instruksi: "", tanggalKontrol: "" },
      tindakan: [
        { masterTindakanId: null, nama: "Tindakan migrasi", jumlah: "2", gigiFdi: "11", memerlukanConsent: false },
      ],
    }),
  );
  // Pembayaran format lama: satu nominal tanpa rincian, sudah pernah dikoreksi (revisi 2).
  await sql(
    DB,
    `INSERT INTO pembayaran (id, pemeriksaan_id, nominal, tanggal_bayar, catatan, revisi, diubah_at)
     VALUES (gen_random_uuid(), $1, 175000, '2026-11-20', 'Tunai', 2, now())`,
    [id],
  );
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("pembaruan struktur data", () => {
  it("database versi lama diperbarui tanpa mengubah jumlah maupun isi data (AC-21)", async () => {
    const st = await statusMigrasi(url, lengkap);
    expect(st.tertunda).toEqual(baru);
    expect(st.lebihBaru).toBe(false);
    const sebelum = await sidik(DB);
    expect(await applyMigrations(url, lengkap, () => {})).toEqual(baru);
    expect(await sidik(DB)).toEqual(sebelum);
    expect((await statusMigrasi(url, lengkap)).tertunda).toEqual([]);
    const { verifikasiRantaiAudit } = await import("@/server/audit");
    expect((await verifikasiRantaiAudit()).utuh).toBe(true);
    expect(await sql(DB, `SELECT 1 FROM pengaturan_backup WHERE id = 1`)).toHaveLength(1);
    const [rm] = await sql<{ nomor_rm: string }>(DB, `SELECT nomor_rm FROM pasien LIMIT 1`);
    expect(await sql(DB, `SELECT nomor_transaksi, nominal::int, total, subtotal, metode FROM pembayaran`)).toEqual([
      {
        nomor_transaksi: `KW-20261120-${rm.nomor_rm.replace(/[^A-Za-z0-9]/g, "").toUpperCase()}-01-R2`,
        nominal: 175000,
        total: null,
        subtotal: null,
        metode: null,
      },
    ]);
    const bayar = await import("@/server/pembayaran/service");
    const [{ pemeriksaan_id }] = await sql<{ pemeriksaan_id: string }>(DB, `SELECT pemeriksaan_id FROM pembayaran`);
    expect((await bayar.ambilPembayaran(pemeriksaan_id)).pembayaran).toMatchObject({
      nominal: 175000,
      tagihan: null,
      status: "TERCATAT",
    });
  });

  it("migrasi yang gagal dibatalkan seluruhnya dan data dapat dipulihkan dari backup PRE_UPDATE (AC-23)", async () => {
    const svc = layananBackup({
      pgBin: path.join(root, "vendor", "pgsql", "bin"),
      dataRoot: dir,
      migrationsDir: lengkap,
      appVersion: "0.0.1",
      instalasiId: () => "instalasi-migrasi",
      urlDb: (nama) => server.replace(/\/[^/]+$/, `/${nama}`),
      ...dpapi,
      log: () => {},
      dbAktif: DB,
    });
    const pra = await svc.backupPraUpdate();
    expect(path.basename(pra.lokasi)).toMatch(/^BrinaDental-pre-update-/);
    expect(await svc.cariPraUpdate(semua.at(-1)!)).toBe(pra.lokasi);
    const sebelum = await sidik(DB);
    const jumlahMigrasi = (await sql<{ n: number }>(DB, `SELECT count(*)::int AS n FROM "_prisma_migrations"`))[0].n;

    const rusak = path.join(dir, "rusak");
    await salinMigrasi(rusak, semua);
    await mkdir(path.join(rusak, "29990101000000_gagal"), { recursive: true });
    await writeFile(
      path.join(rusak, "29990101000000_gagal", "migration.sql"),
      `ALTER TABLE "pasien" ADD COLUMN "kolom_uji" INTEGER;\nUPDATE "pasien" SET "nama" = 'rusak';\nSELECT 1 / 0;\n`,
    );
    await expect(applyMigrations(url, rusak, () => {})).rejects.toMatchObject({ code: "FAILED" });
    expect(await sidik(DB)).toEqual(sebelum);
    expect(
      await sql(
        DB,
        `SELECT 1 FROM information_schema.columns WHERE table_name = 'pasien' AND column_name = 'kolom_uji'`,
      ),
    ).toHaveLength(0);
    expect((await sql<{ n: number }>(DB, `SELECT count(*)::int AS n FROM "_prisma_migrations"`))[0].n).toBe(
      jumlahMigrasi,
    );

    await sql(DB, `UPDATE pasien SET alamat = 'diubah sesudah backup'`);
    await svc.siapkanRestore(pra.lokasi, null);
    await svc.tukarDatabase();
    expect(await sidik(DB)).toEqual(sebelum);
  });

  it("aplikasi lama menolak database dari versi yang lebih baru (penjaga downgrade)", async () => {
    const st = await statusMigrasi(url, lama);
    expect(st.lebihBaru).toBe(true);
    await expect(applyMigrations(url, lama, () => {})).rejects.toBeInstanceOf(MigrationError);
    await expect(applyMigrations(url, lama, () => {})).rejects.toMatchObject({ code: "SCHEMA_NEWER" });
  });
});
