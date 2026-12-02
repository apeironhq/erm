import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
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
let halaman = null;
// Tangkapan layar kegagalan untuk diunggah workflow rilis.
const folderGagal = path.join(process.env.RUNNER_TEMP ?? os.tmpdir(), "bd-pkg-gagal");

async function langkah(nama, fn) {
  try {
    await fn();
    hasil.push(`  ok    ${nama}`);
  } catch (err) {
    gagal++;
    if (halaman) {
      await mkdir(folderGagal, { recursive: true });
      await halaman.screenshot({ path: path.join(folderGagal, `${gagal}.png`) }).catch(() => {});
    }
    // Sertakan baris "waiting for ..." agar terlihat locator mana yang macet.
    const baris = err instanceof Error ? err.message.split("\n").filter((b) => b.trim()) : [String(err)];
    const tunggu = baris.find((b) => b.includes("waiting for"));
    hasil.push(`  GAGAL ${nama}: ${baris[0]}${tunggu ? ` | ${tunggu.trim()}` : ""}`);
  }
}

const app = await electron.launch({
  executablePath: exe,
  timeout: 120_000,
  env: { ...process.env, BD_DATA_DIR: dataDir },
});
try {
  const page = await app.firstWindow();
  halaman = page;
  await page.emulateMedia({ colorScheme: null });
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/setup/, { timeout: 120_000 });

  await langkah("build terpasang: setup memakai scrypt, DPAPI, dan RPC proses utama", async () => {
    const lanjut = () => page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel(/Nama lengkap dan gelar/).fill("drg. Dokter Paket");
    await page.getByLabel(/Nama tempat praktik/).fill("Praktik Paket");
    await page.getByLabel(/Alamat praktik/).fill("Jalan Paket 1");
    await lanjut();
    await lanjut();
    await page.getByLabel(/^Username/).fill("dokter.paket");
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

  const ke2D = async () => {
    const b = page.getByRole("button", { name: "Diagram 2D" });
    await page.locator("[data-odontogram-3d], [data-diagram-odontogram]").first().waitFor();
    if ((await b.count()) && (await b.getAttribute("aria-pressed")) !== "true") await b.click();
    await page.locator("[data-diagram-odontogram]").waitFor();
  };

  await langkah("build terpasang: odontogram tanpa kamus tetap mencatat status", async () => {
    await page.getByRole("tab", { name: "Odontogram" }).click();
    await page.getByRole("radio", { name: /^Permanen/ }).click();
    await page.getByText("Kamus kondisi gigi belum tersedia").first().waitFor();
    await ke2D();
    await page.locator('[data-gigi="11"] text').click();
    await page.getByRole("radiogroup", { name: "Status gigi" }).getByRole("radio", { name: "Normal" }).click();
    await page.locator('[data-gigi="11"][aria-label="Gigi 11, normal"]').waitFor();
    await page.reload();
    await page.getByRole("tab", { name: "Odontogram" }).click();
    await ke2D();
    await page.locator('[data-gigi="11"][aria-label="Gigi 11, normal"]').waitFor();
  });

  await langkah("build terpasang: consent, layar pasien kiosk, dan keputusan", async () => {
    await page.getByRole("tab", { name: "Informed Consent" }).click();
    await page.getByRole("button", { name: "Consent baru" }).click();
    await page.getByLabel("Tindakan terkait", { exact: true }).fill("Tindakan paket");
    await page.getByLabel("Tindakan terkait", { exact: true }).press("Enter");
    for (const [label, nilai] of [
      ["Indikasi dan tujuan", "Indikasi paket"],
      ["Manfaat", "Manfaat paket"],
      ["Risiko", "Risiko paket"],
      ["Alternatif", "Alternatif paket"],
    ])
      await page.getByLabel(label, { exact: true }).fill(nilai);
    await page.getByLabel("Pemberi keputusan", { exact: true }).click();
    await page.getByRole("option", { name: "Pasien sendiri" }).click();
    await page.getByLabel("Metode bukti", { exact: true }).click();
    await page.getByRole("option", { name: "Formulir kertas bertanda tangan" }).click();
    await page.getByRole("button", { name: "Tampilkan ke pasien" }).click();
    await page.waitForURL(/\/layar-pasien\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    // Jendela dicari dari URL halaman yang diuji (bukan "jendela terlihat pertama" atau fokus),
    // dan statusnya ditunggu karena masuk/keluar mode kiosk berlangsung asinkron.
    const tungguKiosk = async (harap) => {
      const batas = Date.now() + 15_000;
      let status = null;
      while (Date.now() < batas) {
        status = await app.evaluate(
          ({ BrowserWindow }, url) =>
            BrowserWindow.getAllWindows()
              .find((w) => !w.isDestroyed() && w.webContents.getURL() === url)
              ?.isKiosk() ?? null,
          page.url(),
        );
        if (status === harap) return true;
        await new Promise((r) => setTimeout(r, 200));
      }
      return status;
    };
    if ((await tungguKiosk(true)) !== true) throw new Error("layar pasien tidak memakai mode kiosk");
    await page.getByRole("button", { name: "Kembalikan ke dokter" }).click();
    await page.getByLabel("Kata sandi dokter").fill(sandi);
    await page.getByRole("button", { name: "Keluar dari layar pasien" }).click();
    await page.waitForURL(/tab=consent$/, { timeout: 30_000 });
    await page.waitForFunction(() => !document.querySelector("[data-layar-pasien]"));
    if ((await tungguKiosk(false)) !== true) throw new Error("mode kiosk tidak berakhir");
    await page.getByRole("button", { name: "Lanjutkan pengisian" }).click();
    await page.getByRole("button", { name: "Catat keputusan" }).click();
    await page.getByRole("dialog").last().getByRole("radio", { name: "Setuju" }).click();
    await page.getByRole("dialog").last().getByRole("button", { name: "Catat keputusan" }).click();
    await page.getByText("Keputusan consent dicatat").waitFor();
  });

  await langkah("build terpasang: tindakan, pembayaran, dan tinjau finalisasi", async () => {
    await page.getByRole("tab", { name: "Tindakan" }).click();
    await page.getByRole("button", { name: "Tambah tindakan manual" }).click();
    const dt = page.getByRole("dialog");
    await dt.getByLabel("Nama tindakan").fill("Tindakan paket");
    await dt.locator("#consent-tindakan").click();
    await page.getByRole("option", { name: "Tidak perlu" }).click();
    await dt.getByRole("button", { name: "Simpan" }).click();
    await dt.waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Simpan draf" }).click();
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("[role=status]")].some((e) => /Tersimpan pukul [0-9]/.test(e.textContent ?? "")),
      null,
      { timeout: 20_000 },
    );
    const panel = page.locator("[data-pembayaran]");
    await panel.getByRole("button", { name: "Buat tagihan" }).click();
    const editor = page.locator("[data-editor-tagihan]");
    await editor.getByLabel("Tarif Tindakan paket").fill("75000");
    await editor.getByLabel("Metode pembayaran").click();
    await page.getByRole("option", { name: "QRIS" }).click();
    await editor.locator("[data-total]").getByText("Rp75.000").waitFor();
    await editor.getByRole("button", { name: "Simpan pembayaran" }).click();
    await panel.locator('[data-status-bayar="LUNAS"]').waitFor();
    await panel
      .locator("[data-nomor-transaksi]")
      .getByText(/^TRX-\d{8}-\d{4}$/)
      .waitFor();
    await page.getByRole("button", { name: "Finalisasi" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Minimal satu diagnosis").waitFor({ timeout: 30_000 });
    if (!(await dialog.getByRole("button", { name: "Finalisasi" }).isDisabled()))
      throw new Error("finalisasi aktif tanpa diagnosis");
    await dialog.getByRole("button", { name: "Kembali ke draf" }).click();
  });

  await langkah("build terpasang: dashboard, riwayat, dan impor daftar diagnosis", async () => {
    const origin = new URL(page.url()).origin;
    await page.goto(`${origin}/dashboard`);
    const pasien = await page.locator('[data-kpi="pasien"] [data-nilai][data-selesai]').innerText();
    if (pasien !== "2") throw new Error(`total pasien ${pasien}`);
    await page.goto(`${origin}/riwayat`);
    await page.getByText("Belum ada riwayat pemeriksaan", { exact: true }).waitFor();
    await page.goto(`${origin}/master`);
    await page.getByText("Daftar diagnosis belum tersedia").waitFor();
    const csv = path.join(os.tmpdir(), `bd-icd-paket-${Date.now()}.csv`);
    await writeFile(csv, "SIN.981;Kondisi paket A (data uji)\nSIN.982;Kondisi paket B (data uji)\n");
    try {
      await page.getByLabel("Berkas CSV").setInputFiles(csv);
      await page.getByLabel("Nama sumber").fill("Sintetis paket (data uji)");
      await page.getByLabel("Versi").fill("paket-1");
      await page.getByRole("button", { name: "Periksa berkas" }).click();
      await page.locator("[data-pratinjau-icd]").getByText("2 kode").waitFor();
      await page.getByRole("button", { name: "Impor sebagai referensi aktif" }).click();
      await page.locator("[data-icd-aktif]").getByText("Sintetis paket (data uji)").waitFor({ timeout: 30_000 });
    } finally {
      await rm(csv, { force: true });
    }
  });

  await langkah("build terpasang: backup terenkripsi, status database, dan verifikasi audit", async () => {
    const origin = new URL(page.url()).origin;
    await page.goto(`${origin}/pengaturan?bagian=backup`);
    await page.getByRole("button", { name: "Cadangkan sekarang" }).click();
    await page.getByText(/^Backup tersimpan: BrinaDental-manual-/).waitFor({ timeout: 120_000 });
    const folder = path.join(dataDir, "backups");
    const berkas = (await readdir(folder)).filter((f) => f.endsWith(".bdbak"));
    if (berkas.length !== 1) throw new Error(`berkas backup: ${berkas.join(", ")}`);
    const isi = await readFile(path.join(folder, berkas[0]));
    if (!isi.subarray(0, 6).equals(Buffer.from("BDBAK1"))) throw new Error("format backup tidak dikenali");
    if (isi.includes(Buffer.from("Pasien Paket Satu"))) throw new Error("data pasien terbaca di backup");
    await page.goto(`${origin}/pengaturan?bagian=database`);
    await page.locator("[data-status-db]").getByText("Terhubung (lokal)").waitFor();
    await page.goto(`${origin}/pengaturan?bagian=audit`);
    await page.getByRole("button", { name: "Verifikasi integritas" }).click();
    await page.getByText("Rantai audit utuh").waitFor({ timeout: 30_000 });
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
