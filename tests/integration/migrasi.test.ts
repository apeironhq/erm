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
  // Kolom formulir consent (20261210090000) ditambahkan kosong; sidik dihitung dari kolom yang sudah ada sebelumnya.
  consent:
    "id, pemeriksaan_id, tindakan_terkait, indikasi, manfaat, risiko, alternatif, pemberi_hubungan, pemberi_nama, wali_keterangan, metode_bukti, bukti_keterangan, keputusan, alasan, dokter_penjelas, diputuskan_at, dicatat_melalui, tanda_tangan_png, tanda_tangan_strokes, hash_isi, consent_sebelumnya_id, revisi, dibuat_at, diubah_at",
  pembayaran: "id, pemeriksaan_id, nominal, tanggal_bayar, catatan, revisi, dibuat_at, diubah_at",
  // Kolom pengesahan formulir consent (20261211090000) ditambahkan kosong.
  profil_praktik:
    "id, nama_dokter, str, sip, nama_praktik, alamat_praktik, telepon_praktik, logo, logo_mime, zona_waktu, idle_menit, created_at, updated_at",
  tindakan:
    "id, versi_id, urutan, master_tindakan_id, nama, kode_icd9cm, jumlah, gigi_fdi, memerlukan_consent, created_at",
};

// Data lama untuk B-01 (consent ditautkan lewat kunci tindakan), dibuat langsung di skema lama.
const B01 = {
  v2: "0193a000-0000-7000-8000-000000000002",
  c1: "0193a000-0000-7000-8000-0000000000c1",
  c2: "0193a000-0000-7000-8000-0000000000c2",
  c3: "0193a000-0000-7000-8000-0000000000c3",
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
      tindakan: [],
    }),
  );
  // Tindakan dan consent format lama (sebelum B-01): versi 1 disahkan, versi 2 koreksi yang mengubah satu gigi.
  // Trigger dimatikan hanya untuk menyusun data uji di sesi ini.
  const [{ id: v1 }] = await sql<{ id: string }>(DB, `SELECT id FROM pemeriksaan_versi WHERE pemeriksaan_id = $1`, [
    id,
  ]);
  const baris = (versi: string, gigiEkstraksi: number) =>
    [
      [0, "Tindakan migrasi", 2, 11],
      [1, "Tumpatan uji", 1, 21],
      [2, "Tumpatan uji", 1, 22],
      [3, "Ekstraksi uji", 1, gigiEkstraksi],
    ]
      .map(
        ([u, n, j, g]) =>
          `(gen_random_uuid(), '${versi}', ${u}, '${n}', ${j}, ${g}, ${u === 0 ? "false" : "true"}, now() - interval '3 hours')`,
      )
      .join(",");
  await sql(
    DB,
    `SET session_replication_role = replica;
     INSERT INTO tindakan (id, versi_id, urutan, nama, jumlah, gigi_fdi, memerlukan_consent, created_at) VALUES ${baris(v1, 46)};
     UPDATE pemeriksaan_versi SET status = 'DISAHKAN', created_at = now() - interval '3 hours' WHERE id = '${v1}';
     UPDATE pemeriksaan SET status = 'FINAL', versi_aktif_id = '${v1}' WHERE id = '${id}';
     INSERT INTO pemeriksaan_versi (id, pemeriksaan_id, nomor_versi, jenis, status, koreksi_dari_versi_id, koreksi_alasan, created_at, updated_at)
       VALUES ('${B01.v2}', '${id}', 2, 'KOREKSI', 'DRAF', '${v1}', 'Koreksi uji', now() - interval '1 hour', now());
     INSERT INTO tindakan (id, versi_id, urutan, nama, jumlah, gigi_fdi, memerlukan_consent, created_at) VALUES ${baris(B01.v2, 47)};
     INSERT INTO consent (id, pemeriksaan_id, tindakan_terkait, keputusan, dicatat_melalui, diputuskan_at, hash_isi, pemberi_hubungan, pemberi_nama, metode_bukti, dokter_penjelas, indikasi, manfaat, risiko, alternatif, dibuat_at, diubah_at)
       VALUES ('${B01.c1}', '${id}', '[{"nama": "  tindakan  MIGRASI ", "tindakanId": null}, {"nama": "Tumpatan uji", "tindakanId": null}, {"nama": "Tidak ada di daftar", "tindakanId": null}]',
               'SETUJU', 'WORKSPACE', now() - interval '2 hours', 'sidik-lama', 'PASIEN', 'Pasien Migrasi Uji', 'FORMULIR_KERTAS', '{"nama": "drg. Migrasi Uji"}', 'Indikasi', 'Manfaat', 'Risiko', 'Alternatif', now() - interval '2 hours', now() - interval '2 hours');
     INSERT INTO consent (id, pemeriksaan_id, tindakan_terkait, dibuat_at, diubah_at)
       VALUES ('${B01.c2}', '${id}', '[{"nama": "Ekstraksi uji", "tindakanId": null}]', now() - interval '30 minutes', now());
     INSERT INTO consent (id, pemeriksaan_id, consent_sebelumnya_id, tindakan_terkait, keputusan, dicatat_melalui, diputuskan_at, hash_isi, pemberi_hubungan, pemberi_nama, metode_bukti, dokter_penjelas, indikasi, manfaat, risiko, alternatif, dibuat_at, diubah_at)
       VALUES ('${B01.c3}', '${id}', '${B01.c1}', '[{"nama": "  tindakan  MIGRASI ", "tindakanId": null}, {"nama": "Tumpatan uji", "tindakanId": null}, {"nama": "Tidak ada di daftar", "tindakanId": null}]',
               'DITARIK', 'WORKSPACE', now() - interval '20 minutes', 'sidik-tarik', 'PASIEN', 'Pasien Migrasi Uji', 'FORMULIR_KERTAS', '{"nama": "drg. Migrasi Uji"}', 'Indikasi', 'Manfaat', 'Risiko', 'Alternatif', now() - interval '25 minutes', now());`,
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
    expect(
      await sql<{ n: number }>(
        DB,
        "SELECT count(*)::int AS n FROM profil_praktik WHERE consent_disahkan_oleh IS NULL AND consent_disahkan_at IS NULL AND consent_disahkan_versi IS NULL",
      ),
    ).toEqual([{ n: 1 }]);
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

  it("B-01: tindakan lama mendapat kunci tetap dan consent lama ditautkan hanya bila tidak ambigu", async () => {
    const t = await sql<{ versi: number; urutan: number; kunci: string; gigi_fdi: number }>(
      DB,
      `SELECT v.nomor_versi AS versi, t.urutan, t.kunci, t.gigi_fdi FROM tindakan t
       JOIN pemeriksaan_versi v ON v.id = t.versi_id ORDER BY v.nomor_versi, t.urutan`,
    );
    expect(t).toHaveLength(8);
    expect(t.every((x) => /^[0-9a-f-]{36}$/.test(x.kunci))).toBe(true);
    const k = (versi: number, urutan: number) => t.find((x) => x.versi === versi && x.urutan === urutan)!.kunci;
    // Baris yang sama persis di versi koreksi mewarisi kunci; gigi yang berubah (46 -> 47) mendapat kunci baru.
    for (const u of [0, 1, 2]) expect(k(2, u)).toBe(k(1, u));
    expect(k(2, 3)).not.toBe(k(1, 3));
    expect(new Set(t.filter((x) => x.versi === 1).map((x) => x.kunci)).size).toBe(4);

    const tautan = await sql<{
      consent_id: string;
      tindakan_kunci: string;
      nama: string;
      gigi_fdi: number;
      jumlah: number;
      sumber: string;
    }>(
      DB,
      `SELECT consent_id, tindakan_kunci, nama, gigi_fdi, jumlah, sumber::text FROM consent_tindakan ORDER BY consent_id, urutan`,
    );
    // c1 (disetujui, versi 1): "tindakan migrasi" cocok satu baris -> ditautkan; "Tumpatan uji" dua baris -> ambigu,
    // tidak ditautkan; nama yang tidak ada -> tidak ditautkan. c2 (draf): versi terkini, gigi 47. c3 mewarisi c1.
    expect(tautan).toEqual([
      {
        consent_id: B01.c1,
        tindakan_kunci: k(1, 0),
        nama: "Tindakan migrasi",
        gigi_fdi: 11,
        jumlah: 2,
        sumber: "MIGRASI",
      },
      {
        consent_id: B01.c2,
        tindakan_kunci: k(2, 3),
        nama: "Ekstraksi uji",
        gigi_fdi: 47,
        jumlah: 1,
        sumber: "MIGRASI",
      },
      {
        consent_id: B01.c3,
        tindakan_kunci: k(1, 0),
        nama: "Tindakan migrasi",
        gigi_fdi: 11,
        jumlah: 2,
        sumber: "MIGRASI",
      },
    ]);
    // Isi consent, sidik isi, dan keputusan tidak disentuh.
    const [c1] = await sql<{ t: unknown; hash_isi: string }>(
      DB,
      `SELECT tindakan_terkait AS t, hash_isi FROM consent WHERE id = $1`,
      [B01.c1],
    );
    expect(c1.hash_isi).toBe("sidik-lama");
    expect(c1.t).toEqual([
      { nama: "  tindakan  MIGRASI ", tindakanId: null },
      { nama: "Tumpatan uji", tindakanId: null },
      { nama: "Tidak ada di daftar", tindakanId: null },
    ]);
    await expect(sql(DB, `DELETE FROM consent_tindakan WHERE consent_id = $1`, [B01.c1])).rejects.toThrow(
      /tidak dapat diubah/,
    );
    // Tampilan: nama lama yang sudah tertaut tidak dihitung dua kali; yang ambigu tetap terlihat sebagai teks.
    const { ambilConsent } = await import("@/server/consent/service");
    const c = await ambilConsent(B01.c1);
    expect(c?.isi.tautan.map((x) => x.nama)).toEqual(["Tindakan migrasi"]);
    expect(c?.isi.tindakanLepas).toEqual(["Tumpatan uji", "Tidak ada di daftar"]);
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
