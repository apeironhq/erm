import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const exe = path.join(root, "release", "win-unpacked", "BrinaDental ERM.exe");
const rilis = path.join(root, "release-uji");
const evidence = path.join(root, "tests", "evidence");
if (!existsSync(exe) || !existsSync(path.join(rilis, "latest.yml"))) {
  console.error("Jalankan `npm run dist` lalu `node scripts/buat-rilis-uji.mjs` terlebih dahulu.");
  process.exit(1);
}

// Versi tidak ditulis tetap agar uji tetap berlaku setiap kali package.json naik versi (RELEASE_READINESS_AUDIT R-04):
// build terpasang memakai versi package.json, rilis uji memakai versi di release-uji/latest.yml.
const urutVersi = (v) => v.split(".").map(Number);
const lebihBaru = (a, b) => {
  const [x, y] = [urutVersi(a), urutVersi(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};
const versiTerpasang = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
const versiBaru = readFileSync(path.join(rilis, "latest.yml"), "utf8").match(/^version:\s*(\S+)/m)?.[1];
if (!versiBaru || !lebihBaru(versiBaru, versiTerpasang)) {
  console.error(
    `Rilis uji (${versiBaru ?? "tanpa versi"}) harus lebih baru dari versi terpasang ${versiTerpasang}. ` +
      "Jalankan ulang `node scripts/buat-rilis-uji.mjs`.",
  );
  process.exit(1);
}

const dataDir = await mkdtemp(path.join(os.tmpdir(), "bd-update-"));
const sandi = "Sandi-Pembaruan-Uji-2026";
const sandiBackup = "Backup-Pembaruan-Uji-2026";
const cacheUpdater = ["brinadental-updater", "BrinaDental ERM-updater"].map((n) =>
  path.join(process.env.LOCALAPPDATA ?? os.tmpdir(), n),
);
const cacheSudahAda = cacheUpdater.map((p) => existsSync(p));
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

function assert(c, pesan) {
  if (!c) throw new Error(pesan);
}

function feed(ubahYml) {
  const permintaan = [];
  const server = createServer(async (req, res) => {
    permintaan.push({ metode: req.method, url: req.url ?? "", agen: req.headers["user-agent"] ?? "" });
    const nama = decodeURIComponent((req.url ?? "/").split("?")[0].replace(/^\/+/, ""));
    const berkas = path.join(rilis, nama);
    if (!nama || nama.includes("..") || !existsSync(berkas)) {
      res.writeHead(404).end();
      return;
    }
    if (nama === "latest.yml") {
      const teks = await readFile(berkas, "utf8");
      res.writeHead(200, { "content-type": "text/yaml" }).end(ubahYml ? ubahYml(teks) : teks);
      return;
    }
    res.writeHead(200, { "content-length": (await stat(berkas)).size, "content-type": "application/octet-stream" });
    createReadStream(berkas).pipe(res);
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const a = server.address();
      resolve({
        url: `http://127.0.0.1:${a.port}/`,
        permintaan,
        tutup: () => new Promise((r) => server.close(() => r())),
      });
    }),
  );
}

async function buka(urlFeed) {
  const app = await electron.launch({
    executablePath: exe,
    timeout: 120_000,
    env: { ...process.env, BD_DATA_DIR: dataDir, BD_UPDATE_URL: urlFeed },
  });
  const page = await app.firstWindow();
  await page.emulateMedia({ colorScheme: null });
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/(setup|login)/, { timeout: 120_000 });
  return { app, page, origin: new URL(page.url()).origin };
}

async function masuk(page) {
  await page.getByLabel("Username").fill("dokter.pembaruan");
  await page.getByLabel("Kata sandi", { exact: true }).fill(sandi);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL(/\/dashboard$/, { timeout: 30_000 });
}

const dialog = (page, jenis) => page.locator(`[data-dialog-pembaruan="${jenis}"]`);

const baik = await feed();
let sesi = await buka(baik.url);
try {
  const { page, origin } = sesi;
  await langkah(`pembaruan: setup instalasi versi ${versiTerpasang}`, async () => {
    const lanjut = () => page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel(/Nama lengkap dan gelar/).fill("drg. Dokter Pembaruan");
    await page.getByLabel(/Nama tempat praktik/).fill("Praktik Pembaruan");
    await page.getByLabel(/Alamat praktik/).fill("Jalan Pembaruan 1");
    await lanjut();
    await lanjut();
    await page.getByLabel(/^Username/).fill("dokter.pembaruan");
    await page.locator("#passwordAkun").fill(sandi);
    await page.locator("#konfirmasiAkun").fill(sandi);
    await page.locator("#passwordBackup").fill(sandiBackup);
    await page.locator("#konfirmasiBackup").fill(sandiBackup);
    await lanjut();
    await page.getByRole("checkbox").check();
    await lanjut();
    await page.getByRole("button", { name: "Selesaikan setup" }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 30_000 });
    const info = await page.evaluate(() => window.brinadental.info());
    assert(info.version === versiTerpasang, `versi ${info.version}`);
  });

  await langkah("pembaruan: rilis baru terdeteksi, catatan tampil, dapat ditunda (AC-20)", async () => {
    await page.goto(`${origin}/pengaturan?bagian=tentang`);
    await page.locator('[data-panel-pembaruan="idle"]').waitFor();
    await page.getByRole("button", { name: "Periksa pembaruan" }).click();
    const d = dialog(page, "tersedia");
    await d.waitFor({ timeout: 60_000 });
    await d.getByText(`BrinaDental ERM versi ${versiBaru}`, { exact: false }).waitFor();
    await d.locator("[data-catatan-pembaruan]").getByText("Perbaikan sintetis A", { exact: false }).waitFor();
    await page.screenshot({ path: path.join(evidence, "t10-tersedia.png") });
    await d.getByRole("button", { name: "Nanti saja" }).click();
    await d.waitFor({ state: "detached" });
    await page.getByText(`Pembaruan tersedia: versi ${versiBaru}.`).waitFor();
  });

  await langkah("pembaruan: permintaan ke server rilis tidak memuat data pasien", async () => {
    assert(baik.permintaan.length > 0, "tidak ada permintaan ke feed");
    for (const p of baik.permintaan) {
      assert(p.metode === "GET", `metode ${p.metode}`);
      assert(/^\/latest\.yml(\?noCache=[a-z0-9]+)?$/.test(p.url), `permintaan ${p.url}`);
      assert(!/pasien|dokter|praktik/i.test(`${p.url} ${p.agen}`), `data sensitif di permintaan ${p.url}`);
    }
  });

  await langkah("pembaruan: unduhan dengan progres nyata sampai siap diinstal", async () => {
    await page.getByRole("button", { name: "Unduh pembaruan" }).click();
    const siap = dialog(page, "siap");
    await siap.waitFor({ timeout: 300_000 });
    await siap.getByRole("button", { name: "Nanti saja" }).click();
    const unduhan = baik.permintaan.filter((p) => p.url.startsWith(`/BrinaDental-Setup-${versiBaru}.exe`));
    assert(unduhan.length >= 1, "installer tidak diunduh dari feed");
  });

  await langkah("pembaruan: perubahan belum disimpan memblokir instalasi tanpa backup (AC-22)", async () => {
    await page.goto(`${origin}/pasien/baru`);
    await page.getByLabel(/Nama lengkap/).fill("Pasien Belum Disimpan");
    await page.waitForTimeout(300);
    await page.evaluate(() => window.brinadental.pembaruan.siapkan());
    const d = dialog(page, "draf-aktif");
    await d.getByText("Selesaikan atau simpan pemeriksaan terlebih dahulu").waitFor();
    assert(!existsSync(path.join(dataDir, "backups", "pre-update")), "backup dibuat saat ada draf");
    await d.getByRole("button", { name: "Kembali ke pemeriksaan" }).click();
    assert((await page.getByLabel(/Nama lengkap/).inputValue()) === "Pasien Belum Disimpan", "isian hilang");
  });

  await langkah("pembaruan: verifikasi paket dan backup PRE_UPDATE sebelum konfirmasi pemasangan", async () => {
    await page.goto(`${origin}/pengaturan?bagian=tentang`);
    await page.getByRole("button", { name: "Siapkan instalasi" }).click();
    const d = dialog(page, "siap-pasang");
    await d.waitFor({ timeout: 300_000 });
    await d.getByText("Pastikan tidak ada pasien yang sedang ditangani", { exact: false }).waitFor();
    const folder = path.join(dataDir, "backups", "pre-update");
    const berkas = (await readdir(folder)).filter((f) => f.endsWith(".bdbak"));
    assert(berkas.length === 1 && berkas[0].startsWith("BrinaDental-pre-update-"), `backup ${berkas.join(", ")}`);
    const isi = await readFile(path.join(folder, berkas[0]));
    assert(isi.subarray(0, 6).toString("latin1") === "BDBAK1", "format backup");
    await page.screenshot({ path: path.join(evidence, "t10-siap-pasang.png") });
    await d.getByRole("button", { name: "Nanti saja" }).click();
    await page.goto(`${origin}/pengaturan/audit?kategori=backup`);
    await page.locator('[data-audit="pembaruan.siap"]').first().waitFor();
    await page.goto(`${origin}/pengaturan?bagian=backup`);
    await page.getByText("Sebelum pembaruan").first().waitFor();
  });
} finally {
  await sesi.app.close().catch(() => {});
  await baik.tutup();
}

const rusak = await feed((teks) =>
  teks.replace(/sha512: .+/g, `sha512: ${createHash("sha512").update("bukan installer").digest("base64")}`),
);
sesi = await buka(rusak.url);
try {
  const { page, origin } = sesi;
  await langkah("pembaruan: paket rusak ditolak dan tidak dinyatakan siap (AC-22)", async () => {
    await masuk(page);
    await page.goto(`${origin}/pengaturan?bagian=tentang`);
    await page.getByRole("button", { name: "Periksa pembaruan" }).click();
    await dialog(page, "tersedia").getByRole("button", { name: "Unduh pembaruan" }).click();
    const d = dialog(page, "unduh-gagal");
    await d.waitFor({ timeout: 300_000 });
    await d.getByText("Paket pembaruan rusak atau tidak sah", { exact: false }).waitFor();
    await page.screenshot({ path: path.join(evidence, "t10-paket-rusak.png") });
    await d.getByRole("button", { name: "Tutup", exact: true }).last().click();
    assert(
      (await page.getByRole("button", { name: "Siapkan instalasi" }).count()) === 0,
      "paket rusak dapat disiapkan",
    );
  });
} finally {
  await sesi.app.close().catch(() => {});
  await rusak.tutup();
}

const portTertutup = await new Promise((resolve) => {
  const s = createServer();
  s.listen(0, "127.0.0.1", () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});
sesi = await buka(`http://127.0.0.1:${portTertutup}/`);
try {
  const { page, origin } = sesi;
  await langkah(
    "pembaruan: server rilis tidak terjangkau tampil sebagai offline, fungsi lokal tetap jalan",
    async () => {
      await masuk(page);
      await page.goto(`${origin}/pengaturan?bagian=tentang`);
      await page.getByRole("button", { name: "Periksa pembaruan" }).click();
      await page
        .getByText("Tidak dapat memeriksa pembaruan saat offline", { exact: false })
        .waitFor({ timeout: 60_000 });
      await page.goto(`${origin}/pasien`);
      await page.getByRole("heading", { name: "Data Pasien" }).waitFor();
    },
  );
} finally {
  await sesi.app.close().catch(() => {});
}

await rm(dataDir, { recursive: true, force: true, maxRetries: 5 });
for (const [i, p] of cacheUpdater.entries()) if (!cacheSudahAda[i]) await rm(p, { recursive: true, force: true });
console.log(hasil.join("\n"));
console.log(gagal ? `\n${gagal} langkah GAGAL` : "\nUji pembaruan lulus");
process.exit(gagal ? 1 : 0);
