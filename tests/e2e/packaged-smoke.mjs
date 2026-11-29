import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const exe = path.join(root, "release", "win-unpacked", "BrinaDental ERM.exe");
if (!existsSync(exe)) {
  console.error("Build terpasang belum ada. Jalankan electron-builder terlebih dahulu.");
  process.exit(1);
}

const dataDir = await mkdtemp(path.join(os.tmpdir(), "bd-pkg-"));
const sandi = "Sandi-Paket-Uji-2026";
const sandiBackup = "Backup-Paket-Uji-2026";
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

const app = await electron.launch({
  executablePath: exe,
  timeout: 120_000,
  env: { ...process.env, BD_DATA_DIR: dataDir },
});
try {
  const page = await app.firstWindow();
  await page.emulateMedia({ colorScheme: null });
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/setup/, { timeout: 120_000 });

  await langkah("build terpasang: setup memakai scrypt, DPAPI, dan RPC proses utama", async () => {
    const lanjut = () => page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel(/Nama lengkap dan gelar/).fill("drg. Dokter Paket");
    await lanjut();
    await page.getByLabel(/Nama tempat praktik/).fill("Praktik Paket");
    await page.getByLabel(/Alamat praktik/).fill("Jalan Paket 1");
    await lanjut();
    await lanjut();
    await page.getByLabel(/^Username/).fill("dokter.paket");
    await page.locator("#passwordAkun").fill(sandi);
    await page.locator("#konfirmasiAkun").fill(sandi);
    await lanjut();
    await page.locator("#passwordBackup").fill(sandiBackup);
    await page.locator("#konfirmasiBackup").fill(sandiBackup);
    await lanjut();
    await page.getByRole("checkbox").check();
    await lanjut();
    await page.getByRole("button", { name: "Selesaikan setup" }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 30_000 });
  });

  await langkah("build terpasang: kunci, buka kunci, keluar, masuk", async () => {
    await page.getByRole("button", { name: /^Menu akun/ }).click();
    await page.getByRole("button", { name: "Kunci sesi" }).click();
    await page.waitForURL(/\/terkunci$/);
    await page.getByLabel("Kata sandi", { exact: true }).fill(sandi);
    await page.getByRole("button", { name: "Buka kunci" }).click();
    await page.waitForURL(/\/dashboard$/);
    await page.getByRole("button", { name: /^Menu akun/ }).click();
    await page.getByRole("button", { name: "Keluar" }).click();
    await page.waitForURL(/\/login$/);
    await page.getByLabel("Username").fill("dokter.paket");
    await page.getByLabel("Kata sandi", { exact: true }).fill(sandi);
    await page.getByRole("button", { name: "Masuk" }).click();
    await page.waitForURL(/\/dashboard$/);
  });

  await langkah("build terpasang: pendaftaran dan pencarian pasien (pg_trgm)", async () => {
    const origin = new URL(page.url()).origin;
    for (const nama of ["Pasien Paket Satu", "Pasien Paket Satuu"]) {
      await page.goto(`${origin}/pasien/baru`);
      await page.getByLabel(/Nama lengkap/).fill(nama);
      await page.locator("#tanggalLahir").fill("01/02/1990");
      await page.locator("#tanggalLahir").press("Tab");
      await page.getByRole("button", { name: "Simpan pasien" }).click();
      if (nama.endsWith("Satuu")) {
        await page.getByRole("heading", { name: "Kemungkinan pasien yang sama" }).waitFor();
        await page.getByRole("button", { name: "Tetap simpan sebagai pasien baru" }).click();
      }
      await page.waitForURL(/\/pasien\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    }
    await page.goto(`${origin}/pasien?q=paket`);
    const baris = await page.locator("tbody tr").count();
    if (baris !== 2) throw new Error(`hasil pencarian ${baris} baris`);
  });

  await langkah("build terpasang: pemeriksaan baru dan autosave draf", async () => {
    await page.locator("tbody tr").first().getByRole("link").first().click();
    await page.waitForURL(/\/pasien\/[0-9a-f-]{36}$/);
    await page.getByRole("link", { name: "Pemeriksaan baru" }).click();
    await page.getByRole("button", { name: "Mulai pemeriksaan" }).click();
    await page.waitForURL(/\/rekam-medis\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    await page.getByLabel("Subjektif").fill("Keluhan build terpasang");
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("[role=status]")].some((e) => /Tersimpan pukul [0-9]/.test(e.textContent ?? "")),
      null,
      { timeout: 20_000 },
    );
    await page.reload();
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    if ((await page.getByLabel("Subjektif").inputValue()) !== "Keluhan build terpasang")
      throw new Error("draf tidak tersimpan");
  });

  await langkah("build terpasang: odontogram tanpa kamus tetap mencatat status", async () => {
    await page.getByRole("tab", { name: "Odontogram" }).click();
    await page.getByRole("radio", { name: /^Permanen/ }).click();
    await page.getByText("Kamus kondisi gigi belum tersedia").first().waitFor();
    await page.locator('[data-gigi="11"] text').click();
    await page.getByRole("radiogroup", { name: "Status gigi" }).getByRole("radio", { name: "Normal" }).click();
    await page.locator('[data-gigi="11"][aria-label="Gigi 11, normal"]').waitFor();
    await page.reload();
    await page.getByRole("tab", { name: "Odontogram" }).click();
    await page.locator('[data-gigi="11"][aria-label="Gigi 11, normal"]').waitFor();
  });

  await langkah("build terpasang: katalog komponen tidak tersedia", async () => {
    const origin = new URL(page.url()).origin;
    await page.goto(`${origin}/dev/komponen`);
    const teks = await page.locator("body").innerText();
    if (!/404|tidak ditemukan|could not be found/i.test(teks)) throw new Error("katalog masih dapat dibuka");
  });
} finally {
  await app.close();
}

await langkah("build terpasang: log bebas kata sandi", async () => {
  for (const f of await readdir(path.join(dataDir, "logs"))) {
    const isi = await readFile(path.join(dataDir, "logs", f), "utf8");
    if (isi.includes(sandi) || isi.includes(sandiBackup)) throw new Error(`kata sandi ditemukan di ${f}`);
  }
});

await rm(dataDir, { recursive: true, force: true, maxRetries: 5 });
console.log(hasil.join("\n"));
console.log(gagal ? `\n${gagal} langkah GAGAL` : "\nSmoke test build terpasang lulus");
process.exit(gagal ? 1 : 0);
