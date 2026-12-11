// Uji instalasi bersih (F-04): dijalankan workflow "Uji instalasi bersih" di runner Windows baru, terhadap
// aplikasi yang dipasang dari installer rilis sungguhan dan memakai folder data bawaan (%LOCALAPPDATA%\BrinaDental).
// Jangan jalankan di komputer praktik: mode "siapkan" membuat praktik dan pasien sintetis di folder data bawaan.
//
//   node tests/e2e/instal-bersih.mjs siapkan <versi>   setup, daftarkan pasien, buat draf pemeriksaan
//   node tests/e2e/instal-bersih.mjs periksa <versi>   masuk, pastikan versi dan data dari langkah siapkan utuh
import { existsSync } from "node:fs";
import { cp, mkdir, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright";

const [mode, versi] = process.argv.slice(2);
if (!["siapkan", "periksa"].includes(mode) || !/^\d+\.\d+\.\d+$/.test(versi ?? "")) {
  console.error("Pakai: node tests/e2e/instal-bersih.mjs <siapkan|periksa> <versi>");
  process.exit(2);
}
if (!process.env.CI) {
  console.error("Skrip ini hanya untuk runner CI: ia menulis ke folder data bawaan aplikasi.");
  process.exit(2);
}

const USERNAME = "dokter.instal";
const SANDI = "Sandi-Instal-Uji-2026";
const SANDI_BACKUP = "Backup-Instal-Uji-2026";
const PASIEN = "Pasien Instal Bersih (data uji)";
const KELUHAN = "Keluhan uji instalasi bersih";
const folderGagal = path.join(process.env.RUNNER_TEMP ?? os.tmpdir(), "bd-instal-gagal");

async function cariExe() {
  const akar = path.join(process.env.LOCALAPPDATA ?? "", "Programs");
  for (const nama of existsSync(akar) ? await readdir(akar) : []) {
    const exe = path.join(akar, nama, "BrinaDental ERM.exe");
    if (existsSync(exe)) return exe;
  }
  throw new Error(`BrinaDental ERM.exe tidak ditemukan di ${akar}`);
}

// Dialog yang muncul sendiri (catatan pembaruan setelah update, peringatan ruang disk) menutupi halaman.
// Judulnya dicatat agar terlihat di log, lalu ditutup.
async function tutupDialog(page) {
  await page.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) {
    const d = page.getByRole("dialog");
    if (!(await d.count())) return;
    const judul =
      (await d
        .first()
        .getByRole("heading")
        .first()
        .textContent()
        .catch(() => null)) ?? "(tanpa judul)";
    console.log(`  info  menutup dialog: ${judul.trim()}`);
    await page.keyboard.press("Escape");
    await d
      .first()
      .waitFor({ state: "detached", timeout: 5_000 })
      .catch(() => {});
  }
}

const exe = await cariExe();
console.log(`  info  aplikasi terpasang: ${exe}`);
// Tanpa BD_DATA_DIR: aplikasi memakai folder data bawaan seperti di komputer praktik.
const env = { ...process.env };
delete env.BD_DATA_DIR;
const app = await electron.launch({ executablePath: exe, timeout: 180_000, env });
const page = await app.firstWindow();
let gagal = false;
try {
  await page.emulateMedia({ colorScheme: null });
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/(setup|login)/, { timeout: 180_000 });
  const origin = new URL(page.url()).origin;
  const versiTampil = await page.evaluate(() => window.brinadental?.info().then((i) => i.version));
  if (versiTampil !== versi) throw new Error(`versi terpasang ${versiTampil}, diharapkan ${versi}`);
  console.log(`  ok    versi terpasang ${versiTampil}`);

  if (mode === "siapkan") {
    if (!page.url().includes("/setup")) throw new Error("instalasi bersih tidak dimulai dari setup");
    const lanjut = () => page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel(/Nama lengkap dan gelar/).fill("drg. Dokter Instal");
    await page.getByLabel(/Nama tempat praktik/).fill("Praktik Instal Uji");
    await page.getByLabel(/Alamat praktik/).fill("Jalan Instal 1");
    await lanjut();
    await lanjut();
    await page.getByLabel(/^Username/).fill(USERNAME);
    await page.locator("#passwordAkun").fill(SANDI);
    await page.locator("#konfirmasiAkun").fill(SANDI);
    await page.locator("#passwordBackup").fill(SANDI_BACKUP);
    await page.locator("#konfirmasiBackup").fill(SANDI_BACKUP);
    await lanjut();
    await page.getByRole("checkbox").check();
    await lanjut();
    await page.getByRole("button", { name: "Selesaikan setup" }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 60_000 });
    console.log("  ok    setup di folder data bawaan");
    await tutupDialog(page);

    await page.goto(`${origin}/pasien/baru`);
    await page.getByLabel(/Nama lengkap/).fill(PASIEN);
    await page.locator("#tanggalLahir").fill("01/02/1990");
    await page.locator("#tanggalLahir").press("Tab");
    await page.getByRole("button", { name: "Simpan pasien" }).click();
    await page.waitForURL(/\/pasien\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await page.getByRole("link", { name: "Pemeriksaan baru" }).click();
    await page.getByRole("button", { name: "Mulai pemeriksaan" }).click();
    await page.waitForURL(/\/rekam-medis\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    await page.getByLabel("Subjektif").fill(KELUHAN);
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("[role=status]")].some((e) => /Tersimpan pukul [0-9]/.test(e.textContent ?? "")),
      null,
      { timeout: 30_000 },
    );
    console.log("  ok    pasien dan draf pemeriksaan tersimpan");
  } else {
    if (!page.url().includes("/login")) throw new Error(`data lama tidak terbaca: aplikasi membuka ${page.url()}`);
    await page.getByLabel("Username").fill(USERNAME);
    await page.getByLabel("Kata sandi", { exact: true }).fill(SANDI);
    await page.getByRole("button", { name: "Masuk" }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 60_000 });
    console.log("  ok    masuk dengan akun dari instalasi sebelumnya");
    await tutupDialog(page);
    await page.goto(`${origin}/pasien?q=instal`);
    await page
      .getByRole("link", { name: `Lihat ${PASIEN}` })
      .first()
      .click();
    await page.waitForURL(/\/pasien\/[0-9a-f-]{36}$/);
    await page.getByRole("tab", { name: "Riwayat Pemeriksaan" }).click();
    await page.getByRole("link", { name: "Lanjutkan" }).first().click();
    await page.waitForURL(/\/rekam-medis\/[0-9a-f-]{36}/, { timeout: 30_000 });
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    const isi = await page.getByLabel("Subjektif").inputValue();
    if (isi !== KELUHAN) throw new Error(`draf pemeriksaan berubah: "${isi}"`);
    console.log("  ok    pasien dan draf pemeriksaan dari instalasi sebelumnya utuh");
  }
} catch (err) {
  gagal = true;
  console.error(`  GAGAL ${mode} ${versi}: ${err instanceof Error ? err.message.split("\n")[0] : err}`);
  await mkdir(folderGagal, { recursive: true });
  await page.screenshot({ path: path.join(folderGagal, `${mode}-${versi}.png`) }).catch(() => {});
  // Log aplikasi hanya berisi data uji sintetis dari runner ini.
  const log = path.join(process.env.LOCALAPPDATA ?? "", "BrinaDental", "logs");
  if (existsSync(log))
    await cp(log, path.join(folderGagal, `log-${mode}-${versi}`), { recursive: true }).catch(() => {});
} finally {
  await app.close();
}
process.exit(gagal ? 1 : 0);
