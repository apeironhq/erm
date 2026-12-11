// Uji tanda tangan kode (F-01), hanya di CI: build terpasang ditandatangani sertifikat uji "penerbit BrinaDental",
// lalu aplikasi diminta memasang dua rilis uji: satu ditandatangani penerbit lain (harus ditolak) dan satu
// ditandatangani penerbit yang sama (harus diterima). Sertifikat uji dibuat dan dipercaya oleh workflow
// "Uji tanda tangan"; skrip ini tidak boleh dijalankan di komputer praktik.
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright";

if (!process.env.CI) {
  console.error("Skrip ini hanya untuk runner CI.");
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const exe = path.join(root, "release", "win-unpacked", "BrinaDental ERM.exe");
const rilisSah = path.join(root, "release-uji");
const rilisLain = path.join(root, "release-uji-lain");
for (const p of [exe, path.join(rilisSah, "latest.yml"), path.join(rilisLain, "latest.yml")])
  if (!existsSync(p)) {
    console.error(`Tidak ada ${p}. Jalankan workflow Uji tanda tangan.`);
    process.exit(1);
  }
const konfig = readFileSync(path.join(root, "release", "win-unpacked", "resources", "app-update.yml"), "utf8");
if (!/^publisherName:/m.test(konfig)) {
  console.error("app-update.yml build ini tidak memuat publisherName: pemeriksaan tanda tangan tidak aktif.");
  process.exit(1);
}

// Di RUNNER_TEMP agar log aplikasi dapat diunggah workflow bila uji gagal.
const dataDir = await mkdtemp(path.join(process.env.RUNNER_TEMP ?? os.tmpdir(), "bd-ttd-"));
const sandi = "Sandi-Tanda-Tangan-Uji-2026";
// Kata sandi backup wajib berbeda dari kata sandi login.
const sandiBackup = "Backup-Tanda-Tangan-Uji-2026";
const hasil = [];
let gagal = 0;

async function langkah(nama, fn) {
  try {
    await fn();
    hasil.push(`  ok    ${nama}`);
  } catch (err) {
    gagal++;
    hasil.push(`  GAGAL ${nama}: ${err instanceof Error ? err.message.split("\n")[0] : err}`);
  }
}

function feed(folder) {
  const server = createServer(async (req, res) => {
    const nama = decodeURIComponent((req.url ?? "/").split("?")[0].replace(/^\/+/, ""));
    const berkas = path.join(folder, nama);
    if (!nama || nama.includes("..") || !existsSync(berkas)) return res.writeHead(404).end();
    res.writeHead(200, { "content-length": (await stat(berkas)).size });
    createReadStream(berkas).pipe(res);
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve({
        url: `http://127.0.0.1:${server.address().port}/`,
        tutup: () => new Promise((r) => server.close(() => r())),
      }),
    ),
  );
}

async function buka(urlFeed) {
  const app = await electron.launch({
    executablePath: exe,
    timeout: 120_000,
    env: { ...process.env, BD_DATA_DIR: dataDir, BD_UPDATE_URL: urlFeed },
  });
  const page = await app.firstWindow();
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/(setup|login)/, { timeout: 120_000 });
  return { app, page, origin: new URL(page.url()).origin };
}

async function periksaDanUnduh(page, origin) {
  await page.goto(`${origin}/pengaturan?bagian=tentang`);
  await page.getByRole("button", { name: "Periksa pembaruan" }).click();
  const d = page.locator('[data-dialog-pembaruan="tersedia"]');
  await d.waitFor({ timeout: 60_000 });
  await d.getByRole("button", { name: "Unduh pembaruan" }).click();
}

let f = await feed(rilisLain);
let sesi = await buka(f.url);
try {
  const { page, origin } = sesi;
  await langkah("setup build bertanda tangan penerbit uji", async () => {
    const lanjut = () => page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel(/Nama lengkap dan gelar/).fill("drg. Dokter Tanda Tangan");
    await page.getByLabel(/Nama tempat praktik/).fill("Praktik Tanda Tangan");
    await page.getByLabel(/Alamat praktik/).fill("Jalan Uji 1");
    await lanjut();
    await lanjut();
    await page.getByLabel(/^Username/).fill("dokter.ttd");
    await page.locator("#passwordAkun").fill(sandi);
    await page.locator("#konfirmasiAkun").fill(sandi);
    await page.locator("#passwordBackup").fill(sandiBackup);
    await page.locator("#konfirmasiBackup").fill(sandiBackup);
    await lanjut();
    await page.getByRole("checkbox").check();
    await lanjut();
    await page.getByRole("button", { name: "Selesaikan setup" }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 30_000 });
  });

  await langkah("pembaruan yang ditandatangani penerbit lain ditolak", async () => {
    await periksaDanUnduh(page, origin);
    const d = page.locator('[data-dialog-pembaruan="unduh-gagal"]');
    await d.waitFor({ timeout: 300_000 });
    await d.getByText("tidak ditandatangani oleh penerbit BrinaDental", { exact: false }).waitFor();
    if (await page.getByRole("button", { name: "Siapkan instalasi" }).count())
      throw new Error("paket penerbit lain dapat disiapkan");
  });
} finally {
  await sesi.app.close().catch(() => {});
  await f.tutup();
}

f = await feed(rilisSah);
sesi = await buka(f.url);
try {
  const { page, origin } = sesi;
  await langkah("pembaruan yang ditandatangani penerbit yang sama diterima", async () => {
    await page.getByLabel("Username").fill("dokter.ttd");
    await page.getByLabel("Kata sandi", { exact: true }).fill(sandi);
    await page.getByRole("button", { name: "Masuk" }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 30_000 });
    await periksaDanUnduh(page, origin);
    await page.locator('[data-dialog-pembaruan="siap"]').waitFor({ timeout: 300_000 });
  });
} finally {
  await sesi.app.close().catch(() => {});
  await f.tutup();
}

if (!gagal) await rm(dataDir, { recursive: true, force: true, maxRetries: 5 });
console.log(hasil.join("\n"));
console.log(gagal ? `\n${gagal} langkah GAGAL` : "\nUji tanda tangan lulus");
process.exit(gagal ? 1 : 0);
