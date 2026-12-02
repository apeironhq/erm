// Uji kinerja T12 (PRD §16.2, TECHNICAL_DESIGN §10): instalasi baru diisi 10.000 pasien dan
// 50.000 pemeriksaan sintetis, lalu waktu buka halaman utama diukur di aplikasi Electron nyata.
// Data dimasukkan langsung lewat SQL (pemicu dimatikan untuk sesi pengisian saja) karena yang
// diukur adalah baca/tampil, bukan alur input. Jalankan setelah `npm run build:next`.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import electronPath from "electron";
import pg from "pg";
import { _electron as electron } from "playwright";
import { entriSintetis, importIcd10 } from "../../scripts/icd10.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const evidence = path.join(root, "tests", "evidence");
const JUMLAH_PASIEN = Number(process.env.BD_KINERJA_PASIEN ?? 10_000);
const KUNJUNGAN_PER_PASIEN = 5;
const TARGET_MS = 2_000;
const ULANG = 3;

const sandi = { login: "sandi-kinerja-uji-1", backup: "sandi-kinerja-uji-2" };
const dir = await mkdtemp(path.join(os.tmpdir(), "bd-kinerja-"));
const t0 = Date.now();
const app = await electron.launch({
  executablePath: electronPath,
  args: ["."],
  cwd: root,
  timeout: 120_000,
  env: { ...process.env, BD_DATA_DIR: dir, BD_NEXT_MODE: "standalone", BD_NODE: process.execPath },
});
let gagal = false;
try {
  const page = await app.firstWindow();
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/setup/, { timeout: 120_000 });
  const origin = new URL(page.url()).origin;
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.isVisible());
    if (w.isMaximized()) w.unmaximize();
    w.setContentSize(1366, 720);
  });

  // Setup awal lewat antarmuka, sama seperti dokter.
  await page.getByLabel(/Nama lengkap dan gelar/).fill("drg. Dokter Kinerja");
  await page.getByLabel(/Nama tempat praktik/).fill("Praktik Gigi Kinerja");
  await page.getByLabel(/Alamat praktik/).fill("Jalan Contoh No. 2");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByText("Urutan nomor untuk pasien baru").waitFor();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel(/^Username/).fill("dokter.kinerja");
  for (const [id, v] of [
    ["#passwordAkun", sandi.login],
    ["#konfirmasiAkun", sandi.login],
    ["#passwordBackup", sandi.backup],
    ["#konfirmasiBackup", sandi.backup],
  ])
    await page.locator(id).fill(v);
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.locator("[data-print-only-target]").waitFor();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Selesaikan setup" }).click();
  await page.waitForURL((u) => new URL(u).pathname === "/dashboard", { timeout: 30_000 });

  const url = await app.evaluate(() => globalThis.__bd?.databaseUrl);
  const c = new pg.Client({ connectionString: url });
  c.on("error", () => {});
  await c.connect();
  const tIsi = Date.now();
  try {
    await importIcd10(c, { nama: "Sintetis kinerja", versi: "uji", entri: entriSintetis(), sintetis: true });
    await c.query("BEGIN");
    await c.query("SET LOCAL session_replication_role = replica");
    await c.query(
      `INSERT INTO pasien (id, nomor_rm, nama, tempat_lahir, tanggal_lahir, jenis_kelamin, nik, alamat, agama, pekerjaan,
         jenis_pasien_id, alergi_status, alergi, riwayat_penyakit_status, updated_at)
       SELECT gen_random_uuid(),
              'RM-' || lpad(g::text, 6, '0'),
              (ARRAY['Adi','Ayu','Bagus','Bunga','Citra','Dewi','Dimas','Eka','Fajar','Gita','Hadi','Indah','Joko',
                     'Kartika','Lestari','Made','Nanda','Putri','Rizky','Sari','Tegar','Utami','Wahyu','Yoga'])[1 + g % 24]
                || ' ' ||
              (ARRAY['Pratama','Saputra','Wijaya','Lestari','Hidayat','Kusuma','Santoso','Rahmawati','Nugroho',
                     'Permata','Siregar','Halim','Gunawan','Utomo','Setiawan','Maharani','Anggraini'])[1 + (g / 24) % 17],
              'Bandung',
              date '1945-01-01' + (g * 37 % 28000),
              CASE WHEN g % 2 = 0 THEN 'L' ELSE 'P' END,
              '99' || lpad(g::text, 14, '0'),
              'Jalan Sintetis No. ' || (g % 200 + 1),
              'Islam', 'Karyawan swasta',
              (SELECT id FROM master_jenis_pasien WHERE nama = 'Umum'),
              CASE WHEN g % 10 = 0 THEN 'ADA'::"StatusInfo" ELSE 'TIDAK_ADA_DILAPORKAN'::"StatusInfo" END,
              CASE WHEN g % 10 = 0 THEN 'Penisilin (data uji)' END,
              'BELUM_DIKETAHUI', now()
       FROM generate_series(1, $1::int) g`,
      [JUMLAH_PASIEN],
    );
    await c.query("UPDATE format_rm SET nomor_berikutnya = $1 + 1 WHERE id = 1", [JUMLAH_PASIEN]);
    // Kunjungan: sebagian besar final, ~4% draf, ~1% batal; 40 pasien punya kunjungan hari ini.
    await c.query(
      `CREATE TEMP TABLE k ON COMMIT DROP AS
       SELECT gen_random_uuid() AS pid, gen_random_uuid() AS vid, p.id AS pasien_id, n,
              CASE WHEN n = $1 AND row_number() OVER (PARTITION BY n ORDER BY p.nomor_rm) <= 40 THEN now() - interval '1 hour'
                   ELSE now() - (($1 - n) * 200 + 1 + floor(random() * 150))::int * interval '1 day' END AS waktu,
              CASE WHEN random() < 0.04 THEN 'DRAF' WHEN random() < 0.01 THEN 'BATAL' ELSE 'FINAL' END AS st,
              p.nama, p.nomor_rm, p.nik, p.tanggal_lahir, p.jenis_kelamin
       FROM pasien p CROSS JOIN generate_series(1, $1::int) n`,
      [KUNJUNGAN_PER_PASIEN],
    );
    await c.query(
      `INSERT INTO pemeriksaan_versi (id, pemeriksaan_id, nomor_versi, jenis, status, subjektif, objektif, rencana_perawatan,
         snapshot_identitas, snapshot_dokter, disahkan_at, updated_at)
       SELECT vid, pid, 1, 'AWAL', CASE WHEN st = 'DRAF' THEN 'DRAF'::"StatusVersi" ELSE 'DISAHKAN'::"StatusVersi" END,
              'Gigi belakang kanan bawah ngilu saat minum dingin sejak dua minggu (data uji).',
              'Karies media pada gigi 46 permukaan oklusal, tes dingin positif singkat.',
              'Restorasi komposit gigi 46, kontrol satu bulan.',
              CASE WHEN st = 'DRAF' THEN NULL ELSE jsonb_build_object('nama', nama, 'nomorRm', nomor_rm, 'nik', nik,
                'tanggalLahir', tanggal_lahir::text, 'jenisKelamin', jenis_kelamin, 'jenisPasien', 'Umum',
                'waktuKunjungan', waktu) END,
              CASE WHEN st = 'DRAF' THEN NULL ELSE jsonb_build_object('nama', 'drg. Dokter Kinerja',
                'namaPraktik', 'Praktik Gigi Kinerja', 'zonaWaktu', 'Asia/Jakarta') END,
              CASE WHEN st = 'DRAF' THEN NULL ELSE waktu + interval '30 minutes' END, now()
       FROM k`,
    );
    await c.query(
      `INSERT INTO pemeriksaan (id, pasien_id, nomor_kunjungan, waktu_kunjungan, status, versi_aktif_id, batal_alasan,
         batal_at, client_request_id, updated_at)
       SELECT pid, pasien_id, n, waktu, st::"StatusPemeriksaan", vid,
              CASE WHEN st = 'BATAL' THEN 'Pasien tidak hadir (data uji)' END,
              CASE WHEN st = 'BATAL' THEN waktu END, 'kinerja-' || pid, now()
       FROM k`,
    );
    await c.query(
      `INSERT INTO diagnosis (id, versi_id, urutan, peran, icd_kode, icd_nama, icd_sumber_id)
       SELECT gen_random_uuid(), k.vid, 1, 'UTAMA', i.kode, i.nama, i.sumber_id
       FROM k JOIN LATERAL (SELECT kode, nama, sumber_id FROM icd10 OFFSET (abs(hashtext(k.pid::text)) % 40) LIMIT 1) i ON true`,
    );
    await c.query(
      `INSERT INTO pembayaran (id, pemeriksaan_id, nomor_transaksi, nominal, tanggal_bayar, metode, subtotal, potongan,
         total, uang_diterima, diubah_at)
       SELECT gen_random_uuid(), pid, 'TRX-' || to_char(waktu, 'YYYYMMDD') || '-' || lpad((row_number() OVER ())::text, 6, '0'),
              x.n, waktu::date, 'TUNAI', x.n, 0, x.n, x.n, now()
       FROM k CROSS JOIN LATERAL (SELECT 150000 + (abs(hashtext(k.pid::text)) % 20) * 25000 AS n) x
       WHERE st = 'FINAL' AND random() < 0.8`,
    );
    await c.query("COMMIT");
    await c.query("ANALYZE");
  } catch (err) {
    await c.query("ROLLBACK").catch(() => {});
    throw err;
  }
  const isi = (
    await c.query(
      "SELECT (SELECT count(*) FROM pasien)::int AS pasien, (SELECT count(*) FROM pemeriksaan)::int AS pemeriksaan, (SELECT count(*) FROM pembayaran)::int AS pembayaran",
    )
  ).rows[0];
  const contoh = (
    await c.query(
      "SELECT p.id, p.pasien_id FROM pemeriksaan p JOIN pasien s ON s.id = p.pasien_id WHERE p.status = 'FINAL' ORDER BY s.nomor_rm DESC, p.nomor_kunjungan DESC LIMIT 1",
    )
  ).rows[0];
  await c.end();
  console.log(
    `data sintetis: ${isi.pasien} pasien, ${isi.pemeriksaan} pemeriksaan, ${isi.pembayaran} pembayaran (${Date.now() - tIsi} ms)`,
  );

  const halaman = [
    ["Dashboard", "/dashboard"],
    ["Daftar pasien", "/pasien"],
    ["Cari pasien (nama)", "/pasien?q=Sari%20Wijaya"],
    ["Cari pasien (nomor RM)", `/pasien?q=RM-${String(JUMLAH_PASIEN - 124).padStart(6, "0")}`],
    ["Detail pasien", `/pasien/${contoh.pasien_id}`],
    ["Rekam Medis", "/rekam-medis"],
    ["Cari Rekam Medis", "/rekam-medis?q=Putri"],
    ["Riwayat", "/riwayat"],
    ["Cari Riwayat", "/riwayat?q=Hidayat"],
    ["Detail riwayat", `/riwayat/${contoh.id}`],
  ];
  const hasil = [];
  for (const [nama, rute] of halaman) {
    const waktu = [];
    for (let i = 0; i < ULANG + 1; i++) {
      const mulai = Date.now();
      await page.goto(`${origin}${rute}`, { waitUntil: "load" });
      await page.locator("main h1").first().waitFor();
      if (i > 0) waktu.push(Date.now() - mulai); // percobaan pertama memanaskan kompilasi halaman
    }
    waktu.sort((a, b) => a - b);
    hasil.push({ nama, rute, median: waktu[Math.floor(waktu.length / 2)], maks: waktu.at(-1) });
  }

  // Pencarian sambil mengetik di daftar pasien (tujuan Ctrl+K): dari mulai mengetik sampai satu hasil tampil.
  const cari = [];
  for (let i = 0; i < ULANG; i++) {
    const rm = `rm-${String(Math.floor(JUMLAH_PASIEN * 0.43) + i).padStart(6, "0")}`;
    await page.goto(`${origin}/pasien`);
    await page.getByRole("searchbox").waitFor();
    await page.getByRole("searchbox").focus();
    const mulai = Date.now();
    await page.keyboard.type(rm);
    await page.waitForURL(new RegExp(`q=${rm}`), { timeout: 10_000 });
    await page.waitForFunction(() => document.querySelectorAll("tbody tr").length === 1, null, { timeout: 10_000 });
    cari.push(Date.now() - mulai);
  }
  cari.sort((a, b) => a - b);
  hasil.push({ nama: "Cari pasien sambil mengetik", rute: "-", median: cari[1], maks: cari.at(-1) });

  const memori = await app.evaluate(({ app: a }) =>
    Math.round(a.getAppMetrics().reduce((s, m) => s + m.memory.workingSetSize, 0) / 1024),
  );
  const baris = hasil.map(
    (h) => `| ${h.nama} | ${h.median} | ${h.maks} | ${h.median <= TARGET_MS ? "Memenuhi" : "**Melebihi target**"} |`,
  );
  const laporan = [
    `Dataset: ${isi.pasien} pasien, ${isi.pemeriksaan} pemeriksaan, ${isi.pembayaran} pembayaran. Jendela 1366×720.`,
    `Waktu dari navigasi sampai judul halaman tampil, median dari ${ULANG} percobaan setelah satu pemanasan. Target ±${TARGET_MS} ms.`,
    "",
    "| Halaman | Median (ms) | Maks (ms) | Status |",
    "|---|---|---|---|",
    ...baris,
    "",
    `Memori proses Electron (working set, tanpa PostgreSQL dan server Next): ${memori} MB. Total uji ${Math.round((Date.now() - t0) / 1000)} detik.`,
  ].join("\n");
  console.log(laporan);
  await writeFile(path.join(evidence, "t12-kinerja.md"), `# Hasil uji kinerja\n\n${laporan}\n`);
  await page.screenshot({ path: path.join(evidence, "t12-kinerja-dashboard.png") });
  gagal = hasil.some((h) => h.median > TARGET_MS);
} catch (err) {
  gagal = true;
  console.error(err);
} finally {
  await app.close().catch(() => {});
  await rm(dir, { recursive: true, force: true }).catch(() => {});
}
process.exit(gagal ? 1 : 0);
