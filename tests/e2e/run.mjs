import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import electronPath from "electron";
import pg from "pg";
import { _electron as electron } from "playwright";
import { entriSintetis, importIcd10 } from "../../scripts/icd10.mjs";
import { seedKondisiSintetis } from "../../scripts/kondisi-gigi.mjs";
import { seedPasien } from "../../scripts/seed-pasien.mjs";
import { seedTindakanSintetis } from "../../scripts/tindakan.mjs";
import { jalankanFhirTiruan } from "../support/fhir-tiruan.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const evidence = path.join(root, "tests", "evidence");
await mkdir(evidence, { recursive: true });

const results = [];
let failed = 0;
const rahasia = {
  login: "Sandi-Login-Uji-2026",
  loginBaru: "Sandi-Baru-Uji-2026",
  backup: "Sandi-Backup-Uji-2026",
  kode: [],
  satusehat: "Rahasia-Satusehat-Uji-2026",
};
const pasienFhir = {};
const fhir = await jalankanFhirTiruan({ clientSecret: rahasia.satusehat, pasien: pasienFhir });

let halamanAktif = null;
// Pelanggaran Content-Security-Policy dari semua jendela (utama, layar pasien, dokumen) selama uji.
const pelanggaranCsp = [];
let halamanBerCsp = 0;
function pantauCsp(p) {
  pantauCsp.terpantau ??= new WeakSet();
  if (pantauCsp.terpantau.has(p)) return;
  pantauCsp.terpantau.add(p);
  p.on("console", (m) => {
    const t = m.text();
    if (/Content Security Policy|Refused to (load|execute|apply|evaluate|compile|connect|frame)/i.test(t))
      pelanggaranCsp.push(`${p.url().replace(/^http:\/\/127\.0\.0\.1:\d+/, "")}: ${t.slice(0, 200)}`);
  });
  p.on("response", (r) => {
    if (r.request().resourceType() === "document" && r.headers()["content-security-policy"]?.includes("nonce-"))
      halamanBerCsp++;
  });
}
const folderGagal = path.join(process.env.RUNNER_TEMP ?? os.tmpdir(), "bd-e2e-gagal");

async function step(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push(`  ok    ${name} (${Date.now() - t0} ms)`);
  } catch (err) {
    failed++;
    if (halamanAktif) {
      await mkdir(folderGagal, { recursive: true });
      await halamanAktif.screenshot({ path: path.join(folderGagal, `${failed}.png`) }).catch(() => {});
    }
    const pesan = err instanceof Error ? err.message.split("\n").filter(Boolean).slice(0, 3).join(" | ") : err;
    results.push(`  GAGAL ${name}: ${pesan}`);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

// AC-17: BD_E2E_OFFLINE=1 mengarahkan semua lalu lintas Chromium/Electron ke proxy mati.
// Loopback tetap langsung (aturan bawaan Chromium), jadi aplikasi lokal tetap berjalan.
const OFFLINE = process.env.BD_E2E_OFFLINE === "1" || process.argv.includes("--offline");

async function launch(dataDir) {
  const t0 = Date.now();
  const app = await electron.launch({
    executablePath: electronPath,
    args: OFFLINE ? [".", "--proxy-server=http://127.0.0.1:9"] : ["."],
    cwd: root,
    timeout: 120_000,
    env: {
      ...process.env,
      BD_DATA_DIR: dataDir,
      BD_NEXT_MODE: "standalone",
      BD_NODE: process.execPath,
      BD_SATUSEHAT_URL: fhir.url,
    },
  });
  await app.evaluate(({ dialog }) => {
    globalThis.__dialog = { panggilan: 0, jawaban: 1 };
    dialog.showMessageBoxSync = () => {
      globalThis.__dialog.panggilan++;
      return globalThis.__dialog.jawaban;
    };
    dialog.showMessageBox = async () => {
      globalThis.__dialog.panggilan++;
      return { response: globalThis.__dialog.jawaban, checkboxChecked: false };
    };
  });
  app.on("window", pantauCsp);
  const page = await app.firstWindow();
  // Jendela pertama bisa sudah ada sebelum listener terpasang.
  if (!pantauCsp.terpantau?.has(page)) pantauCsp(page);
  await page.emulateMedia({ colorScheme: null });
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\//, { timeout: 120_000 });
  await page.waitForLoadState("domcontentloaded");
  tungguHidrasiSetelahGoto(page);
  halamanAktif = page;
  return { app, page, origin: new URL(page.url()).origin, bootMs: Date.now() - t0 };
}

// Ketikan sebelum React terpasang tampil di kolom tetapi tidak masuk ke state formulir. Di runner yang lambat ini
// membuat formulir gagal tersimpan tanpa pesan, jadi setiap goto ke halaman aplikasi menunggu tanda hidrasi.
function tungguHidrasiSetelahGoto(page) {
  if (page.__gotoAsli) return;
  page.__gotoAsli = page.goto.bind(page);
  page.goto = async (url, opsi) => {
    const res = await page.__gotoAsli(url, opsi);
    if (/^http:\/\/127\.0\.0\.1:\d+\//.test(page.url()))
      await page.locator("html[data-terhidrasi]").waitFor({ state: "attached", timeout: 30_000 });
    return res;
  };
}

const pathnameOf = (page) => new URL(page.url()).pathname;

// Penanda hidrasi ada di root layout, sedangkan formulir pasien bisa terhidrasi sedikit lebih lambat. Ketikan tanggal
// yang masuk sebelum itu tampil di kolom tetapi tidak sampai ke state, sehingga petunjuk tetap "Ketik dd/mm/yyyy".
// Isi lalu Tab, dan ulangi sampai petunjuk berganti menjadi tanggal yang terbaca.
async function isiTanggal(scope, teks) {
  const kolom = scope.locator("#tanggalLahir");
  const petunjuk = scope.getByText("Ketik dd/mm/yyyy atau pilih dari kalender.");
  for (let coba = 1; ; coba++) {
    await kolom.fill("");
    await kolom.fill(teks);
    await kolom.press("Tab");
    try {
      await petunjuk.waitFor({ state: "hidden", timeout: 5_000 });
      return;
    } catch (err) {
      if (coba >= 4)
        throw new Error(`tanggal ${teks} tidak masuk ke formulir setelah ${coba} kali isi`, { cause: err });
    }
  }
}

async function waitPath(page, p) {
  await page.waitForURL((u) => new URL(u).pathname === p, { timeout: 20_000 });
}

async function sql(app, text, params = []) {
  const url = await app.evaluate(() => globalThis.__bd?.databaseUrl);
  assert(url, "URL database uji tidak tersedia");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query(text, params)).rows;
  } finally {
    await c.end();
  }
}

async function bukaMenuAkun(page) {
  await page.getByRole("button", { name: /^Menu akun/ }).click();
}

async function masuk(page, username, password) {
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Kata sandi", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Masuk" }).click();
}

const NAV = ["Dashboard", "Data Pasien", "Rekam Medis", "Riwayat Pemeriksaan", "Data Master", "Pengaturan"];

const SIZES = [
  { label: "1366x768-100", w: 1366, h: 720 },
  { label: "1366x768-125", w: 1093, h: 576 },
  { label: "1366x768-150", w: 911, h: 480 },
  { label: "1920x1080-100", w: 1920, h: 1032 },
];

let berkasBackupA = null;
let isiBackupA = null;
let keduaIdGlobal = null;
const dirA = await mkdtemp(path.join(os.tmpdir(), "bd-e2e-a-"));
const dirB = await mkdtemp(path.join(os.tmpdir(), "bd-e2e-b-"));
let a = await launch(dirA);
const bootA = a.bootMs;

try {
  let { app, page, origin } = a;

  await step("instalasi baru membuka setup", async () => {
    assert(pathnameOf(page) === "/setup", `halaman awal ${pathnameOf(page)}`);
    await page.getByRole("heading", { name: "Dokter dan praktik" }).waitFor();
  });

  await step("setup: validasi langkah menolak isian kosong", async () => {
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByText("Nama lengkap dokter wajib diisi").waitFor();
  });

  await step("setup: lima langkah sampai dashboard", async () => {
    await page.getByLabel(/Nama lengkap dan gelar/).fill("drg. Dokter Sintetis");
    await page.getByLabel(/Nama tempat praktik/).fill("Praktik Gigi Sintetis");
    await page.getByLabel(/Alamat praktik/).fill("Jalan Contoh No. 1");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByText("Urutan nomor untuk pasien baru").waitFor();
    await page.getByText("RM-000001").first().waitFor();
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel(/^Username/).fill("dokter.uji");
    await page.locator("#passwordAkun").fill(rahasia.login);
    await page.locator("#konfirmasiAkun").fill(rahasia.login);
    await page.locator("#passwordBackup").fill(rahasia.login);
    await page.locator("#konfirmasiBackup").fill(rahasia.login);
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByText("Kata sandi backup harus berbeda dari kata sandi login").waitFor();
    await page.locator("#passwordBackup").fill(rahasia.backup);
    await page.locator("#konfirmasiBackup").fill(rahasia.backup);
    await page.getByRole("button", { name: "Lanjut" }).click();
    const kode = (await page.locator("[data-print-only-target]").innerText()).trim();
    assert(/^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/.test(kode), `format kode ${kode}`);
    rahasia.kode.push(kode);
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByText("Konfirmasi bahwa kode sudah disimpan").waitFor();
    await page.getByRole("checkbox").check();
    await page.screenshot({ path: path.join(evidence, "t2-setup-kode.png") });
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByRole("heading", { name: "Tinjau" }).waitFor();
    await page.getByRole("button", { name: "Selesaikan setup" }).click();
    await waitPath(page, "/dashboard");
    await page.getByRole("button", { name: "Menu akun drg. Dokter Sintetis" }).waitFor();
  });

  await step("tidak ada jalur setup kedua", async () => {
    await page.goto(`${origin}/setup`);
    await page.waitForLoadState("domcontentloaded");
    assert(pathnameOf(page) !== "/setup", "halaman setup masih dapat dibuka");
  });

  await step("status bar: database terhubung dan versi nyata", async () => {
    await page.goto(`${origin}/dashboard`);
    await page.getByText("Database terhubung").waitFor({ timeout: 20_000 });
    const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
    await page.getByText(`v${pkg.version}`, { exact: true }).waitFor();
    if (OFFLINE) await page.getByText("Internet: Offline").waitFor({ timeout: 30_000 });
  });

  await step("dashboard: persiapan praktik mengingatkan data master dan backup di drive lain (A-08)", async () => {
    const kartu = page.locator("[data-kesiapan]");
    await kartu.waitFor();
    for (const kode of ["diagnosis", "kondisi", "tarif", "lokasi-backup", "backup-pertama"])
      assert(
        (await kartu.locator(`[data-kesiapan-item="${kode}"][data-selesai]`).count()) === 0,
        `butir ${kode} sudah selesai pada instalasi baru`,
      );
    // Folder backup bawaan berada di drive yang sama dengan data: proses utama memeriksanya.
    await kartu
      .locator('[data-kesiapan-item="lokasi-backup"]')
      .getByText("Backup di drive yang sama tidak melindungi", { exact: false })
      .waitFor();
    await page.screenshot({ path: path.join(evidence, "dashboard-kesiapan.png") });
    // B-05: status BitLocker drive data dibaca proses utama dan tampil di Pengaturan › Database.
    await kartu.locator('[data-kesiapan-item="perlindungan-disk"]').waitFor();
    await page.goto(`${origin}/pengaturan?bagian=database`);
    const disk = await page.locator("[data-perlindungan-disk]").getAttribute("data-perlindungan-disk");
    console.log(`  info  BitLocker drive data: ${disk}`);
    // A-11/R-04: ruang kosong drive data tampil di Pengaturan › Database, dan status bar memperingatkan
    // tepat ketika ruangnya di bawah ambang.
    const ruang = await page.locator("[data-ruang-disk]").getAttribute("data-ruang-disk");
    const peringatan = await page.locator("[data-disk-rendah]").count();
    assert(
      (ruang === "rendah" && peringatan === 1) || (ruang === "cukup" && peringatan === 0),
      `ruang disk ${ruang}, peringatan status bar ${peringatan}`,
    );
    console.log(`  info  ruang disk data: ${ruang}`);
    // F-11: ruang di bawah 2 GB menampilkan peringatan tegas sekali sehari dan status bar berwarna bahaya.
    await app.evaluate(() => {
      globalThis.__bdUjiRuangBebas = 1.5 * 1024 ** 3;
    });
    await page.evaluate(() => localStorage.removeItem("bd_peringatan_disk"));
    await page.goto(`${origin}/pasien`);
    const kritis = page.locator("[data-peringatan-disk]");
    await kritis.getByText("hampir habis").waitFor();
    await kritis.getByText("Tersisa 1,5 GB").waitFor();
    assert(
      (await page.locator("[data-disk-rendah]").getAttribute("class")).includes("text-danger"),
      "status bar tidak menandai ruang kritis",
    );
    await kritis.getByRole("button", { name: "Nanti saja" }).click();
    await kritis.waitFor({ state: "detached" });
    await page.reload();
    await page.locator("[data-disk-rendah]").waitFor();
    await page.waitForTimeout(1500);
    assert((await kritis.count()) === 0, "peringatan ruang kritis muncul lagi di hari yang sama");
    await app.evaluate(() => {
      delete globalThis.__bdUjiRuangBebas;
    });
    await page.goto(`${origin}/dashboard`);
    await kartu.waitFor();
    await kartu.getByRole("link", { name: /Pilih folder backup di drive lain/ }).click();
    await page.waitForURL((u) => new URL(u).search === "?bagian=backup");
    await page.locator("[data-status-backup]").waitFor();
    await page.goto(`${origin}/dashboard`);
  });

  await step("navigasi enam menu sesuai PRD", async () => {
    const nav = page.locator('nav[aria-label="Navigasi utama"]');
    const labels = (await nav.locator("a").allInnerTexts()).filter((l) => l !== "Katalog komponen");
    assert(JSON.stringify(labels) === JSON.stringify(NAV), `urutan menu: ${labels.join(", ")}`);
    for (const label of NAV) {
      await nav.getByRole("link", { name: label, exact: true }).click();
      await page.getByRole("heading", { level: 1, name: label, exact: true }).waitFor();
    }
  });

  await step("judul jendela tetap generik", async () => {
    // Jendela utama dikenali dari halamannya, bukan dari visibilitas yang bisa berubah sesaat.
    const title = await app.evaluate(({ BrowserWindow }) => {
      const semua = BrowserWindow.getAllWindows();
      const utama =
        semua.find((w) => w.isVisible()) ?? semua.find((w) => !w.webContents.getURL().includes("/dokumen/"));
      return utama?.getTitle() ?? null;
    });
    assert(title === "BrinaDental ERM", `judul jendela: ${title}`);
  });

  await step("sidebar ringkas tersimpan setelah muat ulang", async () => {
    await page.getByRole("button", { name: "Ciutkan sidebar" }).click();
    await page.waitForFunction(() => document.querySelector("aside")?.getBoundingClientRect().width === 72);
    await page.reload();
    const w = await page.locator("aside").evaluate((el) => el.getBoundingClientRect().width);
    assert(w === 72, `lebar sidebar ${w}`);
    await page.getByRole("button", { name: "Perluas sidebar" }).click();
    await page.waitForFunction(() => document.querySelector("aside")?.getBoundingClientRect().width === 240);
  });

  await step("panduan: dibuka dari menu profil dan Pengaturan", async () => {
    await page.goto(`${origin}/dashboard`);
    await page.getByRole("button", { name: /^Menu akun/ }).click();
    await page.getByRole("link", { name: "Panduan" }).click();
    await page.waitForURL((u) => new URL(u).pathname === "/panduan");
    await page.getByRole("heading", { name: "Panduan", level: 1 }).waitFor();
    // Satu bagian per tampilan seperti Pengaturan: bagian pertama terbuka, bagian lain dipilih dari daftar isi.
    await page.getByRole("heading", { name: "Persyaratan perangkat", level: 2 }).waitFor();
    const isi = page.getByRole("navigation", { name: "Isi panduan" });
    for (const judul of ["Penyiapan pertama", "Pemeriksaan harian", "Backup dan pemulihan"]) {
      await isi.getByRole("link", { name: judul }).click();
      await page.waitForURL((u) => new URL(u).searchParams.get("bagian") !== null);
      await page.getByRole("heading", { name: judul, level: 2 }).waitFor();
      assert(
        (await page.locator("main").getByRole("heading", { level: 2 }).count()) === 1,
        `lebih dari satu bagian tampil di ${judul}`,
      );
      assert(
        (await isi.getByRole("link", { name: judul }).getAttribute("aria-current")) === "page",
        `${judul} tidak ditandai aktif`,
      );
    }
    await page.goto(`${origin}/pengaturan?bagian=tentang`);
    await page.getByRole("link", { name: "Buka panduan" }).click();
    await page.waitForURL((u) => new URL(u).pathname === "/panduan");
  });

  await step("tema gelap dan terang", async () => {
    await page.goto(`${origin}/pengaturan?bagian=tampilan`);
    await page.getByRole("radio", { name: /Gelap/ }).click();
    await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === "rgb(9, 16, 18)");
    await page.screenshot({ path: path.join(evidence, "t2-pengaturan-dark.png") });
    await page.getByRole("radio", { name: /Terang/ }).click();
    await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === "rgb(223, 230, 235)");
  });

  await step("dialog: fokus masuk dan kembali ke pemicu", async () => {
    await page.goto(`${origin}/dev/komponen`);
    const trigger = page.getByRole("button", { name: "Buka dialog" });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    assert(await dialog.evaluate((el) => el.contains(document.activeElement)), "fokus tidak di dalam dialog");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await trigger.evaluate(
      (el) =>
        new Promise((ok, gagal) => {
          const mulai = performance.now();
          const cek = () =>
            el === document.activeElement
              ? ok(true)
              : performance.now() - mulai > 5000
                ? gagal(new Error("fokus tidak kembali"))
                : requestAnimationFrame(cek);
          cek();
        }),
    );
  });

  await step("proxy menolak akses tanpa token", async () => {
    const res = await fetch(`${origin}/dashboard`);
    assert(res.status === 403, `status ${res.status}`);
  });

  await step("profil: perubahan nama tampil di sidebar dan tercatat audit", async () => {
    await page.goto(`${origin}/pengaturan`);
    await page.getByLabel(/Nama lengkap dan gelar/).fill("drg. Dokter Sintetis, Sp.KG");
    await page.getByRole("button", { name: "Simpan profil" }).click();
    await page.getByRole("button", { name: "Menu akun drg. Dokter Sintetis, Sp.KG" }).waitFor();
    const rows = await sql(app, "SELECT ringkasan FROM audit_log WHERE aksi = 'profil.ubah' ORDER BY seq DESC LIMIT 1");
    assert(rows[0]?.ringkasan?.field?.includes("namaDokter"), "audit profil tidak ditemukan");
  });

  await step("keamanan: durasi kunci otomatis tersimpan", async () => {
    await page.goto(`${origin}/pengaturan?bagian=keamanan`);
    await page.locator("#idle").click();
    await page.locator("[data-radix-select-viewport]").getByRole("option", { name: "5 menit", exact: true }).click();
    await page.getByText("Sesi terkunci otomatis setelah 5 menit").waitFor();
    const [p] = await sql(app, "SELECT idle_menit FROM profil_praktik");
    assert(p.idle_menit === 5, `idle ${p.idle_menit}`);
  });

  await step("kunci manual menutup semua halaman dan API", async () => {
    await page.goto(`${origin}/dashboard`);
    await bukaMenuAkun(page);
    await page.getByRole("button", { name: "Kunci sesi" }).click();
    await waitPath(page, "/terkunci");
    await page.goto(`${origin}/pasien`);
    await waitPath(page, "/terkunci");
    const logo = await page.evaluate(async () => (await fetch("/api/logo")).status);
    assert(logo === 403, `api logo saat terkunci ${logo}`);
    await page.screenshot({ path: path.join(evidence, "t2-terkunci.png") });
    await page.getByLabel("Kata sandi", { exact: true }).fill("bukan-sandi-yang-benar");
    await page.getByRole("button", { name: "Buka kunci" }).click();
    await page.getByText("Kata sandi tidak sesuai.").first().waitFor();
    await page.getByLabel("Kata sandi", { exact: true }).fill(rahasia.login);
    await page.getByRole("button", { name: "Buka kunci" }).click();
    await waitPath(page, "/dashboard");
  });

  await step("kunci saat Windows dikunci", async () => {
    await app.evaluate(({ powerMonitor }) => powerMonitor.emit("lock-screen"));
    await waitPath(page, "/terkunci");
    const rows = await sql(app, "SELECT count(*)::int AS n FROM sesi WHERE berakhir_at IS NULL AND dikunci_at IS NULL");
    assert(rows[0].n === 0, "masih ada sesi aktif di server");
    await page.getByLabel("Kata sandi", { exact: true }).fill(rahasia.login);
    await page.getByRole("button", { name: "Buka kunci" }).click();
    await waitPath(page, "/dashboard");
  });

  await step("kunci otomatis setelah idle ditegakkan server", async () => {
    await sql(app, "UPDATE sesi SET aktivitas_terakhir_at = now() - interval '6 minutes' WHERE berakhir_at IS NULL");
    await page.goto(`${origin}/rekam-medis`);
    await waitPath(page, "/terkunci");
    await page.getByLabel("Kata sandi", { exact: true }).fill(rahasia.login);
    await page.getByRole("button", { name: "Buka kunci" }).click();
    await waitPath(page, "/dashboard");
  });

  await step("keluar dan login: kredensial salah ditolak generik", async () => {
    await bukaMenuAkun(page);
    await page.getByRole("button", { name: "Keluar" }).click();
    await waitPath(page, "/login");
    await page.screenshot({ path: path.join(evidence, "t2-login.png") });
    const warna = await page.getByRole("button", { name: "Masuk" }).evaluate((el) => {
      const cs = getComputedStyle(el);
      return [cs.color, cs.backgroundColor];
    });
    assert(
      warna[0] === "rgb(255, 255, 255)" && warna[1] === "rgb(8, 126, 128)",
      `warna tombol utama ${warna.join(" / ")}`,
    );
    await masuk(page, "dokter.uji", "sandi-yang-salah-sekali");
    await page.getByText("Username atau kata sandi tidak sesuai.").first().waitFor();
    await masuk(page, "dokter.uji", rahasia.login);
    await waitPath(page, "/dashboard");
  });

  await step("pemulihan akses dengan kode, kode lama tidak berlaku lagi", async () => {
    await bukaMenuAkun(page);
    await page.getByRole("button", { name: "Keluar" }).click();
    await waitPath(page, "/login");
    await page.getByRole("link", { name: "Lupa kata sandi?" }).click();
    await waitPath(page, "/pulihkan");
    await page.getByLabel("Username").fill("dokter.uji");
    await page.locator("#kode").fill(rahasia.kode[0].toLowerCase());
    await page.getByLabel("Kata sandi baru", { exact: true }).fill(rahasia.loginBaru);
    await page.getByLabel("Ulangi kata sandi baru").fill(rahasia.loginBaru);
    await page.getByRole("button", { name: "Perbarui kata sandi" }).click();
    await page.getByRole("heading", { name: "Kata sandi diperbarui" }).waitFor();
    const baru = (await page.locator("[data-print-only-target]").innerText()).trim();
    assert(baru !== rahasia.kode[0], "kode baru sama dengan kode lama");
    rahasia.kode.push(baru);
    await page.getByRole("checkbox").check();
    await page.getByRole("link", { name: "Lanjut ke halaman masuk" }).click();
    await waitPath(page, "/login");
    await masuk(page, "dokter.uji", rahasia.login);
    await page.getByText("Username atau kata sandi tidak sesuai.").first().waitFor();
    await masuk(page, "dokter.uji", rahasia.loginBaru);
    await waitPath(page, "/dashboard");
    await bukaMenuAkun(page);
    await page.getByRole("button", { name: "Keluar" }).click();
    await waitPath(page, "/login");
    await page.goto(`${origin}/pulihkan`);
    await page.getByLabel("Username").fill("dokter.uji");
    await page.locator("#kode").fill(rahasia.kode[0]);
    await page.getByLabel("Kata sandi baru", { exact: true }).fill("Sandi-Lain-Uji-2026");
    await page.getByLabel("Ulangi kata sandi baru").fill("Sandi-Lain-Uji-2026");
    await page.getByRole("button", { name: "Perbarui kata sandi" }).click();
    await page.getByText("Username atau kode pemulihan tidak sesuai.").first().waitFor();
    await sql(app, "UPDATE akun_dokter SET gagal_login = 0, terkunci_sampai = NULL");
    await page.goto(`${origin}/login`);
    await masuk(page, "dokter.uji", rahasia.loginBaru);
    await waitPath(page, "/dashboard");
  });

  const pilihOpsi = async (labelRe, opsi) => {
    const dialog = page.locator("[data-dialog-pasien]");
    await ((await dialog.count()) ? dialog : page).getByLabel(labelRe).click();
    await page.locator("[data-radix-select-viewport]").getByRole("option", { name: opsi, exact: true }).click();
  };
  const NIK = "9912345678901234";
  const pasienIds = [];

  await step("dashboard: instalasi kosong menampilkan nol dan empty state (AC-16)", async () => {
    await page.goto(`${origin}/dashboard`);
    for (const [id, nilai] of [
      ["pasien", "0"],
      ["hari-ini", "0"],
      ["draf", "0"],
      ["pembayaran", "Rp0"],
    ]) {
      const teks = await page.locator(`[data-kpi="${id}"] [data-nilai][data-selesai]`).innerText();
      assert(teks === nilai, `KPI ${id} = ${teks}`);
    }
    await page.getByText("Belum ada pemeriksaan untuk periode ini.").waitFor();
    await page.getByText("Belum ada tanggal kontrol yang tercatat.").waitFor();
    await page.getByText("Belum ada pemeriksaan", { exact: true }).waitFor();
  });

  await step("pasien: daftar kosong menampilkan empty state", async () => {
    await page.goto(`${origin}/pasien`);
    await page.getByText("Belum ada pasien").waitFor();
  });

  await step("pasien: validasi tidak menghapus isian", async () => {
    await page.goto(`${origin}/pasien/baru`);
    await page.getByLabel(/Nama lengkap/).fill("Isian Bertahan");
    await page.getByRole("button", { name: "Simpan pasien" }).click();
    await page.getByText("Tanggal lahir wajib diisi dengan tanggal yang valid").waitFor();
    assert(
      (await page.getByLabel(/Nama lengkap/).inputValue()) === "Isian Bertahan",
      "isian nama hilang setelah error",
    );
  });

  await step("pasien: perubahan belum disimpan dijaga saat popup ditutup dan menutup aplikasi", async () => {
    await page.getByLabel(/Nama lengkap/).focus();
    await page.keyboard.press("Escape");
    await page.getByRole("heading", { name: "Perubahan belum disimpan" }).waitFor();
    await page.getByRole("button", { name: "Tetap di halaman" }).click();
    assert(pathnameOf(page) === "/pasien/baru", `berpindah ke ${pathnameOf(page)}`);
    assert((await page.getByLabel(/Nama lengkap/).inputValue()) === "Isian Bertahan", "isian hilang");
    // Pintasan Ctrl+K tidak berpindah halaman selama formulir popup terbuka (B-06).
    await page.keyboard.press("Control+K");
    await page.waitForTimeout(300);
    assert(pathnameOf(page) === "/pasien/baru", `Ctrl+K berpindah ke ${pathnameOf(page)}`);
    assert((await page.getByLabel(/Nama lengkap/).inputValue()) === "Isian Bertahan", "isian hilang setelah Ctrl+K");
    await app.evaluate(() => {
      globalThis.__dialog.panggilan = 0;
      globalThis.__dialog.jawaban = 0;
    });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        .close(),
    );
    await page.waitForTimeout(500);
    const info = await app.evaluate(({ BrowserWindow }) => ({
      jendela: BrowserWindow.getAllWindows().length,
      panggilan: globalThis.__dialog.panggilan,
    }));
    assert(info.panggilan === 1 && info.jendela === 1, `penutupan tidak dijaga: ${JSON.stringify(info)}`);
    await app.evaluate(() => {
      globalThis.__dialog.jawaban = 1;
    });
    await page.getByLabel(/Nama lengkap/).focus();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Tinggalkan tanpa menyimpan" }).click();
    await waitPath(page, "/pasien");
  });

  await step("pasien: registrasi lengkap dengan alergi (AC-04)", async () => {
    await page.goto(`${origin}/pasien/baru`);
    await page.getByLabel(/Nama lengkap/).fill("Rina Sintetis Uji");
    await page.getByLabel(/^NIK/).fill(NIK);
    await page.getByLabel(/Tempat lahir/).fill("Bandung");
    await isiTanggal(page, "17/05/1990");
    await page.getByText("umur hari ini 36 tahun 6 bulan").waitFor();
    await pilihOpsi(/^Jenis kelamin/, "Perempuan");
    await page.getByLabel(/^Alamat/).fill("Jalan Sintetis No. 7, Bandung");
    await pilihOpsi(/^Agama/, "Islam");
    await page.getByLabel(/^Pekerjaan/).fill("Guru");
    await pilihOpsi(/^Status/, "Kawin");
    await page
      .getByRole("radiogroup", { name: "Riwayat alergi" })
      .getByRole("radio", { name: "Ada", exact: true })
      .click();
    await page.getByLabel("Riwayat alergi: rincian").fill("Penisilin (data sintetis)");
    await page
      .getByRole("radiogroup", { name: "Riwayat penyakit" })
      .getByRole("radio", { name: "Tidak ada yang dilaporkan" })
      .click();
    const geser = await page.evaluate(() => document.documentElement.scrollTop + document.body.scrollTop);
    assert(geser === 0, `shell aplikasi ikut tergulir ${geser}px`);
    const footer = await page.locator("footer[role=status]").boundingBox();
    const tinggi = await page.evaluate(() => window.innerHeight);
    assert(footer && Math.abs(footer.y + footer.height - tinggi) <= 1, "status bar tidak berada di dasar jendela");
    await page.screenshot({ path: path.join(evidence, "t3-form-pasien.png") });
    await page.getByRole("button", { name: "Simpan pasien" }).click();
    await page.waitForURL(/\/pasien\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    pasienIds.push(pathnameOf(page).split("/").pop());
    await page.getByRole("heading", { level: 1, name: "Rina Sintetis Uji" }).waitFor();
    const teks = await page.locator("main").innerText();
    assert(teks.includes("RM-000001"), "nomor RM pertama tidak sesuai");
    assert(teks.includes("36 tahun 6 bulan"), "umur tidak sesuai");
    assert(teks.includes("Penisilin (data sintetis)"), "alergi tidak tampil");
    assert(teks.includes(NIK), "NIK lengkap tidak tampil di detail");
    await page.screenshot({ path: path.join(evidence, "t3-detail-pasien.png") });
  });

  await step("pasien: kemungkinan duplikat ditinjau sebelum disimpan", async () => {
    await page.goto(`${origin}/pasien/baru`);
    await page.getByLabel(/Nama lengkap/).fill("Rina Sintetis Uyi");
    await isiTanggal(page, "17/05/1990");
    await page.getByRole("button", { name: "Simpan pasien" }).click();
    await page.getByRole("heading", { name: "Kemungkinan pasien yang sama" }).waitFor();
    assert(await page.getByRole("dialog").getByText("RM-000001").isVisible(), "kandidat duplikat tidak tampil");
    await page.getByRole("button", { name: "Tetap simpan sebagai pasien baru" }).click();
    await page.waitForURL(/\/pasien\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    pasienIds.push(pathnameOf(page).split("/").pop());
    assert((await page.locator("main").innerText()).includes("RM-000002"), "nomor RM kedua tidak sesuai");
  });

  await step("pasien: NIK yang sama tidak dapat disimpan", async () => {
    await page.goto(`${origin}/pasien/baru`);
    await page.getByLabel(/Nama lengkap/).fill("Orang Berbeda Total");
    await page.getByLabel(/^NIK/).fill(NIK);
    await isiTanggal(page, "01/01/2001");
    await page.getByRole("button", { name: "Simpan pasien" }).click();
    await page.getByRole("heading", { name: "NIK sudah terdaftar" }).waitFor();
    assert((await page.getByRole("button", { name: /Tetap simpan/ }).count()) === 0, "NIK ganda masih bisa dipaksakan");
    await page.keyboard.press("Escape");
  });

  await step("pasien: perubahan tercatat di riwayat perubahan", async () => {
    await page.goto(`${origin}/pasien/${pasienIds[0]}/ubah`);
    await page.getByLabel(/^Pekerjaan/).fill("Dosen");
    await page.getByLabel(/^Alasan/).fill("pembaruan data sintetis");
    await page.getByRole("button", { name: "Simpan perubahan" }).click();
    await page.waitForURL(new RegExp(`/pasien/${pasienIds[0]}$`));
    await page.getByRole("tab", { name: "Riwayat perubahan" }).click();
    const panel = page.getByRole("tabpanel");
    await panel.getByText("pembaruan data sintetis", { exact: false }).waitFor();
    assert((await panel.innerText()).includes("Pekerjaan"), "field pekerjaan tidak tercatat");
  });

  await step("pasien: Tambah pasien dari daftar membuka popup tanpa berpindah halaman (T-5)", async () => {
    await page.goto(`${origin}/pasien?q=Rina&status=semua`);
    await page.getByRole("table").waitFor();
    const barisAwal = await page.locator("main tbody tr").count();
    const urlAwal = page.url();
    const tombol = page.getByRole("button", { name: "Tambah pasien", exact: true }).first();
    const nama = () => page.getByRole("dialog").getByLabel(/Nama lengkap/);
    await tombol.click();
    await page.getByRole("dialog", { name: "Tambah pasien" }).waitFor();
    assert(page.url() === urlAwal, `URL berubah saat popup dibuka: ${page.url()}`);
    assert((await page.locator("main input[type=search]").first().inputValue()) === "Rina", "pencarian hilang");
    assert((await page.locator("main tbody tr").count()) === barisAwal, "daftar di belakang popup berubah");
    assert((await nama().inputValue()) === "", "isian awal tidak kosong");
    // Formulir bersih: Escape langsung menutup, fokus kembali ke tombol, dan daftar tetap terfilter.
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    assert(page.url() === urlAwal, `URL berubah setelah popup ditutup: ${page.url()}`);
    assert(await tombol.evaluate((b) => b === document.activeElement), "fokus tidak kembali ke tombol Tambah pasien");
    // Formulir terisi: Batal meminta konfirmasi, isian bertahan bila dokter tetap di popup.
    await tombol.click();
    await nama().fill("Isian Popup Daftar");
    await page.getByRole("dialog").getByRole("button", { name: "Batal" }).click();
    await page.getByRole("heading", { name: "Perubahan belum disimpan" }).waitFor();
    await page.getByRole("button", { name: "Tetap di halaman" }).click();
    assert((await nama().inputValue()) === "Isian Popup Daftar", "isian hilang setelah Tetap di halaman");
    // Validasi berjalan di dalam popup tanpa menghapus isian.
    await page.getByRole("button", { name: "Simpan pasien" }).click();
    await page.getByText("Tanggal lahir wajib diisi dengan tanggal yang valid").waitFor();
    assert((await nama().inputValue()) === "Isian Popup Daftar", "isian hilang setelah error validasi");
    // Selama popup terbuka, menu samping terkunci oleh modal dan pintasan Ctrl+K tidak berpindah atau mengosongkan isian.
    assert(
      (await page.getByRole("navigation").getByRole("link", { name: "Dashboard", exact: true }).count()) === 0,
      "menu samping masih dapat dijangkau di balik popup",
    );
    await page.keyboard.press("Control+K");
    await page.waitForTimeout(300);
    assert(page.url() === urlAwal, `Ctrl+K berpindah halaman: ${page.url()}`);
    assert((await nama().inputValue()) === "Isian Popup Daftar", "isian hilang setelah Ctrl+K");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Tinggalkan tanpa menyimpan" }).click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    assert(page.url() === urlAwal, `URL berubah setelah meninggalkan isian: ${page.url()}`);
    // Dibuka lagi: isian sebelumnya tidak terbawa.
    await tombol.click();
    assert((await nama().inputValue()) === "", "isian lama terbawa saat popup dibuka lagi");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    const pasien = await sql(app, "SELECT count(*)::int AS n FROM pasien WHERE nama = 'Isian Popup Daftar'");
    assert(pasien[0].n === 0, "pasien tersimpan padahal popup dibatalkan");
  });

  await step("pasien: daftar tidak menampilkan NIK, alamat, atau rincian alergi", async () => {
    await page.goto(`${origin}/pasien`);
    await page.getByRole("table").waitFor();
    const teks = await page.locator("main").innerText();
    assert(
      !teks.includes(NIK) && !teks.includes("Jalan Sintetis No. 7") && !teks.includes("Penisilin"),
      "data sensitif tampil di tabel",
    );
    assert(teks.includes("Ada alergi"), "penanda alergi tidak tampil");
  });

  await step("pasien: Ctrl+K dan pencarian nama, nomor RM, NIK", async () => {
    await page.goto(`${origin}/dashboard`);
    await page.waitForLoadState("load");
    for (let i = 0; i < 10 && pathnameOf(page) !== "/pasien"; i++) {
      await page.keyboard.press("Control+K");
      await page.waitForURL(/\/pasien/, { timeout: 1_000 }).catch(() => {});
    }
    assert(pathnameOf(page) === "/pasien", "Ctrl+K tidak membuka pencarian pasien");
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Cari pasien");
    await page.keyboard.type("rm-000002");
    await page.waitForURL(/q=rm-000002/);
    await page.getByRole("link", { name: "Rina Sintetis Uyi", exact: true }).waitFor();
    assert((await page.locator("tbody tr").count()) === 1, "pencarian nomor RM tidak tepat");
    await page.getByRole("searchbox").fill(NIK);
    await page.getByText("Hasil berdasarkan NIK yang sama persis.").waitFor();
    await page.getByRole("searchbox").fill("tidak-ada-pasien-ini");
    await page.getByText("Tidak ada pasien yang cocok").waitFor();
  });

  await step("pasien: nonaktifkan wajib alasan, riwayat tetap ada", async () => {
    await page.goto(`${origin}/pasien/${pasienIds[1]}`);
    await page.getByRole("button", { name: "Nonaktifkan" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Nonaktifkan" }).click();
    await page.getByText("Alasan wajib diisi").waitFor();
    await page.getByLabel(/^Alasan/).fill("data ganda (sintetis)");
    await page.getByRole("dialog").getByRole("button", { name: "Nonaktifkan" }).click();
    await page.getByText("Pasien nonaktif").waitFor();
    await page.goto(`${origin}/pasien`);
    await page.getByRole("table").waitFor();
    assert(
      !(await page.locator("main").innerText()).includes("Rina Sintetis Uyi"),
      "pasien nonaktif tampil di daftar aktif",
    );
    await page.goto(`${origin}/pasien?status=nonaktif`);
    await page.getByRole("link", { name: "Rina Sintetis Uyi", exact: true }).waitFor();
  });

  await step("pasien: paginasi 60 pasien sintetis", async () => {
    const url = await app.evaluate(() => globalThis.__bd?.databaseUrl);
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    try {
      await seedPasien(c, 60);
    } finally {
      await c.end();
    }
    await page.goto(`${origin}/pasien`);
    const pertama = await page.locator("tbody tr td:nth-child(2)").allInnerTexts();
    assert(pertama.length === 25, `halaman pertama ${pertama.length} baris`);
    await page.getByRole("link", { name: "Halaman berikutnya" }).click();
    await page.waitForURL(/setelah=/);
    const kedua = await page.locator("tbody tr td:nth-child(2)").allInnerTexts();
    assert(kedua.length === 25 && !kedua.some((r) => pertama.includes(r)), "halaman kedua tumpang tindih");
    await page.screenshot({ path: path.join(evidence, "t3-daftar-pasien.png") });
  });

  await step("pasien: audit pendaftaran, perubahan, akses, penonaktifan", async () => {
    const aksi = (await sql(app, "SELECT DISTINCT aksi FROM audit_log WHERE aksi LIKE 'pasien.%'")).map((r) => r.aksi);
    for (const x of ["pasien.buat", "pasien.ubah", "pasien.lihat", "pasien.nonaktifkan"]) {
      assert(aksi.includes(x), `aksi ${x} tidak tercatat`);
    }
  });

  let pemeriksaanId = "";
  const tunggaTersimpan = () =>
    page.waitForFunction(
      () =>
        [...document.querySelectorAll("[role=status]")].some((e) => /Tersimpan pukul [0-9]/.test(e.textContent ?? "")),
      null,
      { timeout: 15_000 },
    );
  const versiAktif = async () =>
    (
      await sql(
        app,
        `SELECT v.subjektif, v.objektif, v.rencana_perawatan, v.riwayat_dikonfirmasi_at, v.revisi,
           (SELECT count(*)::int FROM diagnosis d WHERE d.versi_id = v.id) AS jumlah_dx,
           (SELECT d.icd_kode FROM diagnosis d WHERE d.versi_id = v.id AND d.peran = 'UTAMA') AS dx_utama,
           t.instruksi, t.tanggal_kontrol::text AS tanggal_kontrol
         FROM pemeriksaan p JOIN pemeriksaan_versi v ON v.id = p.versi_aktif_id
         LEFT JOIN tindak_lanjut t ON t.versi_id = v.id WHERE p.id = $1`,
        [pemeriksaanId],
      )
    )[0];

  await step("pemeriksaan: daftar kosong menampilkan empty state", async () => {
    await page.goto(`${origin}/rekam-medis`);
    await page.getByText("Belum ada pemeriksaan").waitFor();
  });

  await step("pemeriksaan: dimulai dari detail pasien, klik ganda tetap satu kunjungan", async () => {
    await page.goto(`${origin}/pasien/${pasienIds[0]}`);
    await page.getByRole("link", { name: "Pemeriksaan baru" }).click();
    await page.waitForURL(/\/rekam-medis\/baru\?pasien=/);
    await page.getByRole("button", { name: "Mulai pemeriksaan" }).dblclick();
    await page.waitForURL(/\/rekam-medis\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    pemeriksaanId = pathnameOf(page).split("/").pop();
    const [{ n }] = await sql(app, "SELECT count(*)::int AS n FROM pemeriksaan WHERE pasien_id = $1", [pasienIds[0]]);
    assert(n === 1, `${n} kunjungan terbentuk`);
    await page.getByRole("heading", { level: 1, name: "Rina Sintetis Uji" }).waitFor();
    assert(
      await page.getByText("Penisilin (data sintetis)").first().isVisible(),
      "peringatan alergi tidak tampil di workspace",
    );
  });

  await step("pemeriksaan: tanpa referensi diagnosis tetap bisa ditulis manual", async () => {
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    await page.getByText("Daftar diagnosis belum tersedia").waitFor();
    assert((await page.locator("#cari-diagnosis").count()) === 0, "kolom pencarian diagnosis muncul tanpa referensi");
    await page.getByRole("button", { name: "Tulis diagnosis manual" }).click();
    let dm = page.getByRole("dialog");
    await dm.getByRole("heading", { name: "Tulis diagnosis manual" }).waitFor();
    await dm.getByRole("button", { name: "Tambah diagnosis" }).click();
    await dm.getByText("Nama diagnosis wajib diisi").waitFor();
    await dm.getByLabel("Nama diagnosis").fill("Diagnosis manual sementara");
    await dm.getByLabel(/^Kode/).fill("z99.9");
    await dm.getByRole("button", { name: "Tambah diagnosis" }).click();
    await dm.waitFor({ state: "detached" });
    // Diagnosis manual bisa diubah lewat dialog yang sama.
    await page.getByRole("button", { name: "Ubah diagnosis Z99.9" }).click();
    dm = page.getByRole("dialog");
    await dm.getByRole("heading", { name: "Ubah diagnosis manual" }).waitFor();
    assert((await dm.getByLabel(/^Kode/).inputValue()) === "Z99.9", "kode lama tidak terisi di dialog ubah");
    await dm.getByLabel("Nama diagnosis").fill("Diagnosis manual sintetis");
    await dm.getByRole("button", { name: "Simpan" }).click();
    await dm.waitFor({ state: "detached" });
    assert(
      (await page.locator("[data-daftar-diagnosis] > li").count()) === 1,
      "mengubah diagnosis manual menambah baris baru",
    );
    const baris = page.locator("[data-daftar-diagnosis] > li", { hasText: "Diagnosis manual sintetis" });
    await baris.getByText("Manual", { exact: true }).waitFor();
    // Simpan otomatis menulis diagnosis manual tanpa sumber referensi dan dengan kode huruf besar.
    const jumlahManual = async () =>
      (
        await sql(
          app,
          "SELECT count(*)::int AS n FROM diagnosis WHERE icd_nama = 'Diagnosis manual sintetis' AND icd_kode = 'Z99.9' AND icd_sumber_id IS NULL",
        )
      )[0].n;
    for (let i = 0; i < 60 && (await jumlahManual()) !== 1; i++) await page.waitForTimeout(250);
    assert((await jumlahManual()) === 1, "diagnosis manual tidak tersimpan ke database");
    assert((await baris.getByText("Z99.9").count()) === 1, "kode diagnosis manual tidak tampil dalam huruf besar");
    // Isian popup yang sudah diketik tidak hilang karena Escape; konfirmasi muncul lebih dulu.
    await page.getByRole("button", { name: "Tulis diagnosis manual" }).click();
    dm = page.locator("[data-diagnosis-manual]");
    await dm.getByLabel("Nama diagnosis").fill("Diagnosis belum disimpan");
    await page.keyboard.press("Escape");
    const tanya = page.locator("[data-konfirmasi-buang]");
    await tanya.getByRole("heading", { name: "Perubahan belum disimpan" }).waitFor();
    await tanya.getByRole("button", { name: "Lanjutkan mengisi" }).click();
    await tanya.waitFor({ state: "detached" });
    assert(
      (await dm.getByLabel("Nama diagnosis").inputValue()) === "Diagnosis belum disimpan",
      "isian diagnosis hilang setelah memilih lanjutkan mengisi",
    );
    await page.keyboard.press("Escape");
    await tanya.getByRole("button", { name: "Tutup tanpa menyimpan" }).click();
    await dm.waitFor({ state: "detached" });
    assert(
      (await page.locator("[data-daftar-diagnosis] > li").count()) === 1,
      "menutup tanpa menyimpan menambah diagnosis",
    );
    // Popup tanpa perubahan tetap langsung tertutup.
    await page.getByRole("button", { name: "Tulis diagnosis manual" }).click();
    await dm.waitFor();
    await page.keyboard.press("Escape");
    await dm.waitFor({ state: "detached" });
    assert((await tanya.count()) === 0, "konfirmasi muncul padahal isian tidak berubah");
    // Hapus bisa diurungkan dari notifikasi.
    await page.getByRole("button", { name: "Hapus diagnosis Z99.9" }).click();
    assert((await page.locator("[data-daftar-diagnosis] > li").count()) === 0, "diagnosis manual tidak terhapus");
    await page.getByRole("button", { name: "Urungkan" }).click();
    await baris.waitFor();
    for (let i = 0; i < 60 && (await jumlahManual()) !== 1; i++) await page.waitForTimeout(250);
    assert((await jumlahManual()) === 1, "urungkan hapus diagnosis tidak tersimpan");
    await page.getByRole("button", { name: "Hapus diagnosis Z99.9" }).click();
    assert((await page.locator("[data-daftar-diagnosis] > li").count()) === 0, "diagnosis manual tidak terhapus");
    // Tunggu simpan otomatis agar langkah berikutnya tidak memuat ulang di tengah penyimpanan.
    for (let i = 0; i < 60 && (await jumlahManual()) !== 0; i++) await page.waitForTimeout(250);
    assert((await jumlahManual()) === 0, "penghapusan diagnosis manual tidak tersimpan");
    await tunggaTersimpan();
  });

  await step("pemeriksaan: SOAP dan diagnosis tersimpan otomatis dan bertahan saat pindah tab (AC-06)", async () => {
    const url = await app.evaluate(() => globalThis.__bd?.databaseUrl);
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    try {
      await importIcd10(c, {
        nama: "Data sintetis (bukan ICD-10 resmi)",
        versi: "uji",
        entri: entriSintetis(),
        sintetis: true,
      });
    } finally {
      await c.end();
    }
    await page.reload();
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    await page.getByText("Data sintetis — bukan daftar resmi").waitFor();
    await page.getByLabel("Subjektif").fill("Gigi belakang kanan ngilu saat minum dingin (sintetis)");
    await page.getByLabel("Objektif").fill("Karies terlihat pada gigi sintetis");
    for (const kata of ["gingiva", "periapikal"]) {
      await page.locator("#cari-diagnosis").click();
      await page.getByPlaceholder("Ketik kode atau nama diagnosis…").fill(kata);
      await page.getByRole("option").first().waitFor();
      await page.getByRole("option").first().click();
    }
    const daftar = page.locator("[data-daftar-diagnosis] > li");
    assert((await daftar.count()) === 2, `${await daftar.count()} diagnosis tampil`);
    await page.getByRole("button", { name: "Jadikan utama" }).click();
    await page.getByLabel("Rencana perawatan").fill("Rencana sintetis: evaluasi ulang");
    await page.getByRole("tab", { name: "Identitas" }).click();
    await page.getByRole("tab", { name: "Tindak Lanjut" }).click();
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    assert(
      (await page.getByLabel("Subjektif").inputValue()).startsWith("Gigi belakang kanan"),
      "isian subjektif hilang setelah pindah tab",
    );
    await tunggaTersimpan();
    const v = await versiAktif();
    assert(v.subjektif.startsWith("Gigi belakang kanan") && v.objektif && v.rencana_perawatan, "SOAP tidak tersimpan");
    assert(v.jumlah_dx === 2 && v.dx_utama?.startsWith("SIN."), `diagnosis tersimpan ${JSON.stringify(v)}`);
    await page.screenshot({ path: path.join(evidence, "t4-anamnesis.png") });
  });

  await step("pemeriksaan: tindak lanjut dan Ctrl+S", async () => {
    await page.getByRole("tab", { name: "Tindak Lanjut" }).click();
    await page.getByLabel("Instruksi dan rekomendasi").fill("Kontrol tambalan sintetis");
    await page.locator("#tanggalKontrol").fill("01/01/2020");
    await page.locator("#tanggalKontrol").press("Tab");
    await page.getByText("Tanggal kontrol tidak boleh sebelum tanggal kunjungan").waitFor();
    await page.locator("#tanggalKontrol").fill("10/12/2099");
    await page.locator("#tanggalKontrol").press("Tab");
    await page.keyboard.press("Control+S");
    await tunggaTersimpan();
    const v = await versiAktif();
    assert(
      v.instruksi === "Kontrol tambalan sintetis" && v.tanggal_kontrol === "2099-12-10",
      `tindak lanjut ${JSON.stringify(v)}`,
    );
  });

  await step("pemeriksaan: riwayat ditinjau dan diperbarui dari workspace", async () => {
    await page.getByRole("tab", { name: "Identitas" }).click();
    await page.getByText("Riwayat alergi dan penyakit telah ditinjau untuk kunjungan ini.").click();
    await tunggaTersimpan();
    assert((await versiAktif()).riwayat_dikonfirmasi_at, "konfirmasi riwayat tidak tersimpan");
    await page.getByRole("button", { name: "Perbarui riwayat kesehatan" }).click();
    await page
      .getByRole("radiogroup", { name: "Riwayat penyakit" })
      .getByRole("radio", { name: "Ada", exact: true })
      .click();
    await page.getByLabel("Riwayat penyakit: rincian").fill("Hipertensi (sintetis)");
    await page.getByRole("button", { name: "Simpan ke data pasien" }).click();
    await page.getByText("Riwayat kesehatan pasien diperbarui").waitFor();
    const rev = await sql(
      app,
      "SELECT sumber, pemeriksaan_id FROM pasien_revisi WHERE pasien_id = $1 ORDER BY created_at DESC LIMIT 1",
      [pasienIds[0]],
    );
    assert(
      rev[0]?.sumber === "WORKSPACE" && rev[0]?.pemeriksaan_id === pemeriksaanId,
      `revisi pasien ${JSON.stringify(rev[0])}`,
    );
    await page.screenshot({ path: path.join(evidence, "t4-identitas.png") });
  });

  await step("pemeriksaan: kunjungan berikutnya menampilkan tindak lanjut sebelumnya (AC-10)", async () => {
    await page.goto(`${origin}/rekam-medis/baru?pasien=${pasienIds[0]}`);
    await page.getByText("Pasien ini memiliki 1 draf pemeriksaan").waitFor();
    await page.getByRole("button", { name: "Mulai pemeriksaan" }).click();
    await page.waitForURL(
      (u) => /\/rekam-medis\/[0-9a-f-]{36}$/.test(u.pathname) && !u.pathname.endsWith(pemeriksaanId),
    );
    await page.getByRole("tab", { name: "Tindak Lanjut" }).click();
    await page.getByText("Kontrol tambalan sintetis").waitFor();
    await page.getByText("Kontrol: 10 Desember 2099").waitFor();
    await page.screenshot({ path: path.join(evidence, "t4-tindak-lanjut.png") });
  });

  await step("pemeriksaan: daftar, filter, dan riwayat di detail pasien", async () => {
    await page.goto(`${origin}/rekam-medis`);
    assert((await page.locator("tbody tr").count()) === 2, "daftar tidak berisi dua pemeriksaan");
    // Isian sebelum hidrasi selesai tidak memicu pencarian; ulangi sampai URL berubah.
    for (let i = 0; i < 5 && !page.url().includes("q=tidak-ada-pasien"); i++) {
      await page.getByRole("searchbox").fill("");
      await page.getByRole("searchbox").fill("tidak-ada-pasien");
      await page.waitForURL(/q=tidak-ada-pasien/, { timeout: 2_000 }).catch(() => {});
    }
    await page.getByText("Tidak ada pemeriksaan yang cocok").waitFor();
    await page.goto(`${origin}/rekam-medis?status=FINAL`);
    await page.getByText("Tidak ada pemeriksaan yang cocok").waitFor();
    await page.goto(`${origin}/pasien/${pasienIds[0]}`);
    const terakhir = page.locator("[data-kunjungan-terakhir]");
    await terakhir.locator("[data-kunjungan-ringkas]").first().waitFor();
    await terakhir.evaluate((el) => el.scrollIntoView({ block: "end" }));
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(evidence, "detail-pasien-kunjungan.png") });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(evidence, "detail-pasien-kunjungan-gelap.png") });
    await page.emulateMedia({ colorScheme: null });
    await page.getByRole("tab", { name: "Riwayat Pemeriksaan" }).click();
    assert(
      (await page.getByRole("tabpanel").getByRole("link", { name: "Lanjutkan" }).count()) === 2,
      "riwayat pemeriksaan pasien tidak lengkap",
    );
    await page.goto(`${origin}/rekam-medis`);
    await page.screenshot({ path: path.join(evidence, "t4-daftar.png") });
  });

  await step("pemeriksaan: audit pembuatan dan akses", async () => {
    const aksi = (await sql(app, "SELECT DISTINCT aksi FROM audit_log WHERE aksi LIKE 'pemeriksaan.%'")).map(
      (r) => r.aksi,
    );
    for (const x of ["pemeriksaan.buat", "pemeriksaan.buka"]) assert(aksi.includes(x), `aksi ${x} tidak tercatat`);
  });

  const odontogramDb = async (id) =>
    sql(
      app,
      `SELECT o.dentisi, o.baseline_dari_versi_id,
              (SELECT json_agg(json_build_object('fdi', g.gigi_fdi, 'status', g.status) ORDER BY g.gigi_fdi) FROM odontogram_gigi g WHERE g.odontogram_id = o.id) AS gigi,
              (SELECT json_agg(json_build_object('fdi', t.gigi_fdi, 'p', t.permukaan, 'k', t.kondisi_kode, 'b', t.dari_baseline) ORDER BY t.gigi_fdi, t.permukaan, t.kondisi_kode) FROM odontogram_temuan t WHERE t.odontogram_id = o.id) AS temuan
         FROM pemeriksaan p JOIN odontogram o ON o.versi_id = p.versi_aktif_id WHERE p.id = $1`,
      [id],
    ).then((r) => r[0]);

  const tambahTemuan = async (singkatan) => {
    await page.getByRole("button", { name: "Tambah temuan" }).click();
    const d = page.getByRole("dialog");
    await d.getByRole("heading", { name: "Input kondisi gigi" }).waitFor();
    await d.locator("#kondisi-gigi").click();
    await page.getByRole("option", { name: new RegExp(`^${singkatan} — `) }).click();
    await d.getByRole("button", { name: "Simpan" }).click();
    await d.waitFor({ state: "detached" });
  };

  const ke2D = async () => {
    const b = page.getByRole("button", { name: "Diagram 2D" });
    await page.locator("[data-odontogram-3d], [data-diagram-odontogram]").first().waitFor();
    if ((await b.count()) && (await b.getAttribute("aria-pressed")) !== "true") await b.click();
    await page.locator("[data-diagram-odontogram]").waitFor();
  };

  const posisi = async (fdi) => page.locator(`[data-gigi="${fdi}"]`).boundingBox();

  const orientasiBenar = async () => {
    const [g18, g11, g21, g28, g48] = await Promise.all([18, 11, 21, 28, 48].map(posisi));
    return g18.x < g11.x && g11.x < g21.x && g21.x < g28.x && g18.y < g48.y && Math.abs(g18.x - g48.x) < 2;
  };

  await step("odontogram: dentisi, status, dan beberapa temuan per permukaan (AC-07)", async () => {
    const url = await app.evaluate(() => globalThis.__bd?.databaseUrl);
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    try {
      await seedKondisiSintetis(c);
    } finally {
      await c.end();
    }
    await page.goto(`${origin}/rekam-medis/${pemeriksaanId}`);
    await page.getByRole("tab", { name: "Odontogram" }).click();
    await page.getByText("Disarankan berdasarkan umur pasien: Permanen").waitFor();
    await page.getByRole("radio", { name: /^Permanen \(disarankan\)/ }).click();
    await ke2D();
    await page.locator('[data-gigi="26"]').waitFor();
    assert((await page.locator("[data-gigi]").count()) === 32, "jumlah gigi permanen bukan 32");

    await page.locator('[data-gigi="26"] polygon[data-permukaan="O_I"]').click();
    await page.getByRole("heading", { name: "Gigi 26 — permukaan terpilih: Oklusal" }).waitFor();
    await tambahTemuan("A");
    await page.getByRole("heading", { name: "Ringkasan temuan (1)" }).waitFor();
    await tambahTemuan("B");
    await page.getByRole("heading", { name: "Ringkasan temuan (2)" }).waitFor();
    await page.locator('[data-gigi="26"] polygon[data-permukaan="M"]').click();
    await page.getByRole("heading", { name: "Gigi 26 — permukaan terpilih: Mesial" }).waitFor();
    await tambahTemuan("C");
    await page.getByRole("heading", { name: "Ringkasan temuan (3)" }).waitFor();

    await page.locator('[data-gigi="18"] text').click();
    await page.getByRole("heading", { name: "Gigi 18 — permukaan terpilih: seluruh gigi" }).waitFor();
    await tambahTemuan("D");
    await page.getByRole("heading", { name: "Ringkasan temuan (4)" }).waitFor();

    await page.locator('[data-gigi="11"] polygon[data-permukaan="O_I"]').click();
    await page.getByRole("heading", { name: "Gigi 11 — permukaan terpilih: Insisal" }).waitFor();
    await page.getByRole("radiogroup", { name: "Status gigi" }).getByRole("radio", { name: "Normal" }).click();
    await page.locator('[data-gigi="11"][aria-label="Gigi 11, normal"]').waitFor();

    const d = await odontogramDb(pemeriksaanId);
    assert(d.dentisi === "PERMANEN", `dentisi ${d.dentisi}`);
    assert(
      JSON.stringify(d.gigi) ===
        JSON.stringify([
          { fdi: 11, status: "NORMAL" },
          { fdi: 18, status: "ADA_TEMUAN" },
          { fdi: 26, status: "ADA_TEMUAN" },
        ]),
      `status gigi ${JSON.stringify(d.gigi)}`,
    );
    assert(
      JSON.stringify(d.temuan.map((t) => `${t.fdi}${t.p}${t.k}`)) ===
        JSON.stringify(["18UTUHSIN-G1", "26MSIN-P3", "26O_ISIN-P1", "26O_ISIN-P2"]),
      `temuan ${JSON.stringify(d.temuan)}`,
    );
    assert(
      (await page.locator('[data-gigi="27"]').getAttribute("aria-label")) === "Gigi 27, belum diperiksa",
      "gigi tetangga ikut berubah",
    );
    await page.locator('[data-gigi="26"] text').click();
    await page.screenshot({ path: path.join(evidence, "t5-odontogram.png") });
  });

  await step("odontogram: navigasi keyboard dan orientasi stabil", async () => {
    await page.locator('[data-gigi="11"]').focus();
    await page.keyboard.press("ArrowLeft");
    await page.getByRole("heading", { name: /^Gigi 12 — / }).waitFor();
    await page.keyboard.press("ArrowDown");
    await page.getByRole("heading", { name: /^Gigi 42 — / }).waitFor();
    await page
      .waitForFunction(() => document.activeElement?.getAttribute("data-gigi") === "42", null, { timeout: 5000 })
      .catch(() => {
        throw new Error("fokus tidak berpindah ke gigi 42");
      });
    await page.keyboard.press("Enter");
    await page.getByRole("radiogroup", { name: "Status gigi" }).getByRole("radio", { name: "Normal" }).click();
    await page.locator('[data-gigi="42"][aria-label="Gigi 42, normal"]').waitFor();
    assert(await orientasiBenar(), "orientasi kanan/kiri pasien salah");
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        .setSize(1100, 720),
    );
    await page.waitForTimeout(400);
    assert(await orientasiBenar(), "orientasi berubah setelah ukuran jendela berubah");
    await page.getByRole("button", { name: "Kontras tinggi" }).click();
    await page.getByRole("button", { name: "Perbesar diagram" }).click();
    await page.getByText("120%").waitFor();
    assert(await orientasiBenar(), "orientasi berubah setelah zoom");
    await page.screenshot({ path: path.join(evidence, "t5-kontras-zoom.png") });
    await page.getByRole("button", { name: "Kontras tinggi" }).click();
    await page.getByRole("button", { name: "Perkecil diagram" }).click();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        .setSize(1440, 900),
    );
  });

  await step("odontogram: kunjungan berikutnya memakai titik awal setelah konfirmasi (AC-08)", async () => {
    const [{ id: keduaId }] = await sql(app, "SELECT id FROM pemeriksaan WHERE pasien_id = $1 AND id <> $2", [
      pasienIds[0],
      pemeriksaanId,
    ]);
    const lamaSebelum = await odontogramDb(pemeriksaanId);
    await page.goto(`${origin}/rekam-medis/${keduaId}`);
    await page.getByRole("tab", { name: "Odontogram" }).click();
    await page.getByText("Pasien memiliki odontogram dari kunjungan sebelumnya").waitFor();
    await page.getByRole("button", { name: "Gunakan sebagai titik awal" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("4 temuan akan disalin").waitFor();
    await dialog.getByRole("button", { name: "Gunakan sebagai titik awal" }).click();
    await page.getByText("Titik awal dari kunjungan sebelumnya").waitFor();
    await page.getByRole("heading", { name: "Ringkasan temuan (4)" }).waitFor();
    await ke2D();
    const baru = await odontogramDb(keduaId);
    assert(baru.temuan.length === 4 && baru.temuan.every((t) => t.b), `temuan baseline ${JSON.stringify(baru)}`);
    assert(baru.gigi === null, "status gigi ikut tersalin");
    assert(
      (await page.locator('[data-diagram-odontogram] [data-gigi="11"]').getAttribute("aria-label")) ===
        "Gigi 11, belum diperiksa",
      "gigi 11 tidak kembali belum diperiksa",
    );
    await page.locator('[data-diagram-odontogram] [data-gigi="26"] text').click();
    await page.getByText("Dari kunjungan sebelumnya", { exact: true }).first().waitFor();
    await page.screenshot({ path: path.join(evidence, "t5-baseline.png") });
    await page
      .getByRole("button", { name: /^Hapus temuan .* pada gigi 26$/ })
      .first()
      .click();
    await page.getByRole("heading", { name: "Ringkasan temuan (3)" }).waitFor();
    assert(
      JSON.stringify(await odontogramDb(pemeriksaanId)) === JSON.stringify(lamaSebelum),
      "odontogram kunjungan lama berubah",
    );
    const audit = await sql(app, "SELECT 1 FROM audit_log WHERE aksi = 'odontogram.baseline' AND entitas_id = $1", [
      keduaId,
    ]);
    assert(audit.length === 1, "salin titik awal tidak tercatat audit");
  });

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

  const tandaTangan = async () => {
    await page.locator("[data-signature-pad]").scrollIntoViewIfNeeded();
    const box = await page.locator("[data-signature-pad]").boundingBox();
    await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.6);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(box.x + box.width * (0.15 + i * 0.05), box.y + box.height * (0.6 - Math.sin(i / 2) * 0.25));
    }
    await page.mouse.up();
  };

  const pilihDropdown = async (label, opsi) => {
    // Label wajib diberi tanda * (aria-hidden) yang tetap terbaca sebagai teks label oleh Playwright.
    await page.getByLabel(new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}\\*?$`)).click();
    await page.getByRole("option", { name: opsi, exact: true }).click();
  };

  const keluarLayarPasien = async () => {
    // Setelah keputusan dicatat, satu tombol mengembalikan perangkat ke dokter tanpa kata sandi ulang
    // (otorisasi dari sesi login dokter yang masih aktif).
    assert(
      (await page.getByRole("button", { name: "Kembalikan ke dokter" }).count()) === 1,
      "tombol kembali ke dokter ganda",
    );
    assert(!(await page.getByLabel(/Kata sandi/).count()), "layar pasien masih meminta kata sandi");
    await page.getByRole("button", { name: "Kembalikan ke dokter" }).click();
    await page.waitForURL(new RegExp(`/rekam-medis/${pemeriksaanId}\\?tab=consent$`), { timeout: 20_000 });
    await page.waitForFunction(() => !document.querySelector("[data-layar-pasien]"));
    assert((await tungguKiosk(false)) === true, "jendela masih dalam mode layar pasien");
  };

  const consentDb = () =>
    sql(
      app,
      `SELECT keputusan, dicatat_melalui, pemberi_nama, pemberi_hubungan, consent_sebelumnya_id, tanda_tangan_png IS NOT NULL AS ttd, hash_isi
         FROM consent WHERE pemeriksaan_id = $1 ORDER BY dibuat_at`,
      [pemeriksaanId],
    );

  await step("consent: persetujuan dengan tanda tangan di layar pasien (AC-09)", async () => {
    await page.goto(`${origin}/rekam-medis/${pemeriksaanId}?tab=consent`);
    await page.getByText("Isi formulir persetujuan belum disahkan klinik").waitFor();
    await page.getByText("Belum ada consent").waitFor();
    await page.getByRole("button", { name: "Consent baru" }).click();
    // Kunjungan ini belum punya tindakan: daftar centang kosong, tindakan dicatat sebagai "Tindakan lain".
    await page.getByText("Belum ada tindakan di kunjungan ini", { exact: false }).waitFor();
    await page.getByLabel(/^Tindakan lain/).fill("Tindakan sintetis A (data uji)");
    await page.getByLabel(/^Tindakan lain/).press("Enter");
    await page.getByLabel(/^Diagnosis/).fill("K04.0 Pulpitis sintetis (data uji)");
    await page.getByLabel(/^Indikasi\*?$/).fill("Indikasi sintetis untuk uji");
    await page.getByLabel(/^Tata cara/).fill("Dengan anestesi lokal (data uji)");
    await page.getByLabel(/^Tujuan\*?$/).fill("Tujuan sintetis");
    await page.getByLabel(/^Risiko dan komplikasi\*?$/).fill("Risiko sintetis");
    await page.getByLabel(/^Alternatif dan risikonya\*?$/).fill("Alternatif sintetis");
    await page.getByLabel(/^Perkiraan biaya/).fill("Rp 350.000 (data uji)");
    // B-06: isian popup consent yang belum tersimpan dijaga saat aplikasi ditutup; pintasan Ctrl+K tidak
    // berpindah halaman selama popup terbuka.
    await app.evaluate(() => {
      globalThis.__dialog.panggilan = 0;
      globalThis.__dialog.jawaban = 0;
    });
    await page.keyboard.press("Control+K");
    await page.waitForTimeout(300);
    assert(pathnameOf(page) === `/rekam-medis/${pemeriksaanId}`, `Ctrl+K berpindah ke ${pathnameOf(page)}`);
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        .close(),
    );
    await page.waitForTimeout(500);
    const jaga = await app.evaluate(({ BrowserWindow }) => ({
      jendela: BrowserWindow.getAllWindows().length,
      panggilan: globalThis.__dialog.panggilan,
    }));
    assert(jaga.panggilan === 1 && jaga.jendela === 1, `isian consent tidak dijaga: ${JSON.stringify(jaga)}`);
    assert(
      (await page.getByLabel(/^Alternatif dan risikonya\*?$/).inputValue()) === "Alternatif sintetis",
      "isian consent hilang setelah penutupan dibatalkan",
    );
    await app.evaluate(() => {
      globalThis.__dialog.jawaban = 1;
    });
    await pilihDropdown("Hubungan dengan pasien", "Diri sendiri");
    assert(
      (await page.getByLabel(/^Nama pasien\/wali\*?$/).inputValue()) === "Rina Sintetis Uji",
      "nama pasien tidak terisi otomatis",
    );
    await page.getByLabel(/^Saksi/).fill("Perawat Saksi (data uji)");
    await pilihDropdown("Metode bukti", "Tanda tangan di layar");
    // "Risiko bila tidak dilakukan" wajib sebelum consent ditampilkan kepada pasien.
    await page.getByRole("button", { name: "Tampilkan ke pasien" }).click();
    await page.getByText("Isi risiko bila tindakan tidak dilakukan").first().waitFor();
    await page.getByLabel(/^Risiko bila tidak dilakukan\*?$/).fill("Infeksi meluas (data uji)");
    await page.getByRole("button", { name: "Tampilkan ke pasien" }).click();
    await page.waitForURL(/\/layar-pasien\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await page.locator("[data-layar-pasien]").waitFor();
    assert((await tungguKiosk(true)) === true, "jendela tidak masuk mode layar pasien");
    const teks = await page.locator("body").innerText();
    for (const t of ["Data Pasien", "Rekam Medis", "RM-000001", "Penisilin"]) {
      assert(!teks.includes(t), `layar pasien menampilkan "${t}"`);
    }
    // Butir formulir drg tampil berurutan di layar pasien, dengan label pasien/wali yang baru.
    for (const t of [
      "Diagnosis",
      "K04.0 Pulpitis sintetis (data uji)",
      "Tata cara: Dengan anestesi lokal (data uji)",
      "Risiko bila tidak dilakukan",
      "Infeksi meluas (data uji)",
      "Perkiraan biaya",
      "Pasien/Wali",
      "Diri sendiri",
      "telah diberi kesempatan bertanya",
    ])
      assert(teks.includes(t), `layar pasien tidak menampilkan "${t}"`);
    assert(
      teks.indexOf("K04.0 Pulpitis sintetis") < teks.indexOf("Indikasi sintetis") &&
        teks.indexOf("Indikasi sintetis") < teks.indexOf("Risiko sintetis") &&
        teks.indexOf("Risiko sintetis") < teks.indexOf("Infeksi meluas"),
      "urutan butir penjelasan tidak sesuai formulir",
    );
    const layarUrl = page.url();
    await page.goto(`${origin}/dashboard`);
    await page.waitForURL(layarUrl);
    await page.goto(`${origin}/pasien`);
    await page.waitForURL(layarUrl);
    const tutup = await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        .close();
      return BrowserWindow.getAllWindows().length;
    });
    assert(tutup === 1, "jendela tertutup saat layar pasien aktif");

    const konfirmasi = page.getByRole("button", { name: "Konfirmasi keputusan" });
    assert(await konfirmasi.isDisabled(), "keputusan dapat dikonfirmasi tanpa pilihan");
    assert((await page.getByRole("radio", { checked: true }).count()) === 0, "ada keputusan yang tercentang otomatis");
    await page.getByRole("radio", { name: "Saya setuju dengan tindakan di atas" }).click();
    assert(await konfirmasi.isDisabled(), "keputusan dapat dikonfirmasi tanpa tanda tangan");
    await tandaTangan();
    await page.screenshot({ path: path.join(evidence, "t6-layar-pasien.png") });
    await konfirmasi.click();
    await page.getByRole("dialog").getByRole("button", { name: "Ya, konfirmasi" }).click();
    await page.getByText("Keputusan telah dicatat").waitFor();
    await keluarLayarPasien();

    const kartu = page.locator("[data-consent]").first();
    await kartu.getByText("Setuju", { exact: true }).first().waitFor();
    await kartu.getByText("Dikonfirmasi di layar pasien", { exact: false }).waitFor();
    await page.waitForFunction(() => {
      const img = document.querySelector("[data-consent] img");
      return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
    });
    const rows = await consentDb();
    assert(
      rows.length === 1 &&
        rows[0].keputusan === "SETUJU" &&
        rows[0].dicatat_melalui === "LAYAR_PASIEN" &&
        rows[0].ttd &&
        rows[0].hash_isi,
      `consent tersimpan ${JSON.stringify(rows)}`,
    );
  });

  await step("consent: penarikan tampil berurutan setelah persetujuan", async () => {
    await page.getByRole("button", { name: "Catat penarikan" }).click();
    await page.getByText("Penarikan persetujuan", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Tampilkan ke pasien" }).click();
    await page.waitForURL(/\/layar-pasien\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await page.getByRole("heading", { name: "Penarikan persetujuan tindakan" }).waitFor();
    // Sebelum keputusan: kembali ke dokter hanya meminta konfirmasi; "Lanjutkan" tetap di layar pasien.
    await page.getByRole("button", { name: "Kembalikan ke dokter" }).click();
    const tanya = page.getByRole("dialog");
    await tanya.getByText("Keputusan belum dicatat", { exact: false }).waitFor();
    assert(!(await tanya.getByLabel(/Kata sandi/).count()), "dialog kembali masih meminta kata sandi");
    await tanya.getByRole("button", { name: "Lanjutkan di layar pasien" }).click();
    await tanya.waitFor({ state: "hidden" });
    assert((await tungguKiosk(true)) === true, "layar pasien tertutup saat memilih lanjutkan");
    await page.getByRole("radio", { name: "Saya menarik persetujuan yang pernah saya berikan" }).click();
    await tandaTangan();
    await page.getByRole("button", { name: "Konfirmasi keputusan" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Ya, konfirmasi" }).click();
    await page.getByText("Keputusan telah dicatat").waitFor();
    await keluarLayarPasien();
    const urut = await page
      .locator("[data-consent] [data-keputusan]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-keputusan")));
    assert(JSON.stringify(urut) === JSON.stringify(["SETUJU", "DITARIK"]), `urutan keputusan ${urut}`);
    await page.locator("[data-consent]").first().getByText("Ditarik kembali", { exact: true }).first().waitFor();
    const rows = await consentDb();
    assert(rows[1]?.keputusan === "DITARIK" && rows[1].consent_sebelumnya_id, "penarikan tidak tertaut");
  });

  await step("consent: penolakan oleh wali dicatat dokter dan tidak dianggap persetujuan (AC-09)", async () => {
    await page.getByRole("button", { name: "Consent baru" }).click();
    await page.getByLabel(/^Tindakan lain/).fill("Tindakan sintetis B (data uji)");
    await page.getByLabel(/^Tindakan lain/).press("Enter");
    await page.getByLabel(/^Indikasi\*?$/).fill("Indikasi sintetis B");
    await page.getByLabel(/^Tujuan\*?$/).fill("Tujuan sintetis B");
    await page.getByLabel(/^Risiko dan komplikasi\*?$/).fill("Risiko sintetis B");
    await page.getByLabel(/^Alternatif dan risikonya\*?$/).fill("Alternatif sintetis B");
    await page.getByLabel(/^Risiko bila tidak dilakukan\*?$/).fill("Risiko tidak dilakukan B");
    // Hubungan di luar pilihan baku diketik manual.
    await pilihDropdown("Hubungan dengan pasien", "Lainnya");
    await page.getByLabel(/^Hubungan lainnya\*?$/).fill("Paman (data uji)");
    await page.getByLabel(/^Nama pasien\/wali\*?$/).fill("Wali Sintetis");
    await pilihDropdown("Metode bukti", "Formulir kertas bertanda tangan");
    await page.getByRole("button", { name: "Catat keputusan" }).click();
    const dialog = page.getByRole("dialog").last();
    await dialog.getByText("Keputusan yang sudah dicatat tidak dapat diubah", { exact: false }).waitFor();
    assert(
      await dialog.getByRole("button", { name: "Catat keputusan" }).isDisabled(),
      "keputusan dapat dicatat tanpa pilihan",
    );
    await dialog.getByRole("radio", { name: "Menolak" }).click();
    await dialog.getByLabel(/^Alasan/).fill("Ingin berdiskusi dengan keluarga (data uji)");
    await dialog.getByRole("button", { name: "Catat keputusan" }).click();
    await page.getByText("Keputusan consent dicatat").waitFor();
    const kartu = page.locator("[data-consent]").nth(1);
    await kartu.getByText("Menolak", { exact: true }).first().waitFor();
    const pemberi = (await kartu.locator("dd", { hasText: "Wali Sintetis" }).first().textContent())
      ?.replace(/\s+/g, " ")
      .trim();
    assert(pemberi === "Wali Sintetis · Paman (data uji)", `pasien/wali ${pemberi}`);
    const rows = await consentDb();
    assert(
      rows[2]?.keputusan === "MENOLAK" && rows[2].pemberi_hubungan === "WALI",
      `penolakan ${JSON.stringify(rows[2])}`,
    );
    let ditolak = false;
    try {
      await sql(app, "UPDATE consent SET keputusan = 'SETUJU' WHERE pemeriksaan_id = $1 AND keputusan = 'MENOLAK'", [
        pemeriksaanId,
      ]);
    } catch {
      ditolak = true;
    }
    assert(ditolak, "penolakan dapat diubah menjadi persetujuan lewat SQL");
    const aksi = (await sql(app, "SELECT aksi FROM audit_log WHERE aksi LIKE 'consent.%' ORDER BY seq")).map(
      (r) => r.aksi,
    );
    for (const x of ["consent.layar_pasien_mulai", "consent.keputusan", "consent.layar_pasien_selesai"])
      assert(aksi.includes(x), `aksi ${x} tidak tercatat`);
    await page.screenshot({ path: path.join(evidence, "t6-consent.png") });
    const kartuSetuju = page.locator("[data-consent]").first();
    await kartuSetuju.locator("summary", { hasText: "Lihat isi penjelasan" }).click();
    await kartuSetuju.getByText("Indikasi sintetis", { exact: false }).first().waitFor();
    await kartuSetuju.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(evidence, "consent-kartu.png") });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(evidence, "consent-kartu-gelap.png") });
    await page.emulateMedia({ colorScheme: null });
    await kartuSetuju.locator("summary", { hasText: "Lihat isi penjelasan" }).click();
    await kartu.locator("summary", { hasText: "Lihat isi penjelasan" }).click();
    await kartu.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(evidence, "consent-kartu-tanpa-ttd.png") });
    await kartu.locator("summary", { hasText: "Lihat isi penjelasan" }).click();
  });

  let keduaPemeriksaanId;
  const versiKedua = () =>
    sql(
      app,
      `SELECT v.id, v.nomor_versi, v.jenis::text, v.status::text, v.subjektif, v.snapshot_identitas IS NOT NULL AS snapshot
         FROM pemeriksaan_versi v WHERE v.pemeriksaan_id = $1 ORDER BY v.nomor_versi`,
      [keduaPemeriksaanId],
    );
  const versiBerlaku = async () =>
    (
      await sql(
        app,
        `SELECT row_to_json(v)::text AS isi FROM pemeriksaan p JOIN pemeriksaan_versi v ON v.id = p.versi_aktif_id WHERE p.id = $1`,
        [keduaPemeriksaanId],
      )
    )[0].isi;

  await step("consent: formulir disahkan dari Pengaturan, banner mengikuti, dan dapat dicabut (F-02)", async () => {
    await page.goto(`${origin}/rekam-medis/${pemeriksaanId}?tab=consent`);
    await page.locator('[data-status-template="BELUM"]').waitFor();
    await page.getByRole("link", { name: "Sahkan di Pengaturan" }).click();
    await page.waitForURL((u) => new URL(u).search.includes("bagian=consent"));
    const form = page.locator("[data-form-sahkan-consent]");
    await form.getByRole("button", { name: "Sahkan formulir" }).click();
    await form.getByText("Centang bila isi formulir sudah ditinjau").waitFor();
    await form.getByText("Wajib diisi").waitFor();
    await form.getByRole("checkbox").check();
    await form.getByLabel("Kata sandi login").fill("bukan-sandi-yang-benar");
    await form.getByRole("button", { name: "Sahkan formulir" }).click();
    await form.getByText("Kata sandi tidak sesuai").waitFor();
    assert(
      (await form.getByLabel("Disahkan oleh").inputValue()).startsWith("drg."),
      "nama pengesah tidak terisi dari profil dokter",
    );
    await form.getByLabel("Kata sandi login").fill(rahasia.loginBaru);
    await form.getByRole("button", { name: "Sahkan formulir" }).click();
    await page.locator('[data-template-consent="SAH"]').waitFor();
    await page.getByText(/^Disahkan oleh drg\./).waitFor();

    await page.goto(`${origin}/rekam-medis/${pemeriksaanId}?tab=consent`);
    await page
      .locator('[data-status-template="SAH"]')
      .getByText(/^Isi formulir disahkan drg\./)
      .waitFor();
    assert(
      (await page.getByRole("link", { name: "Sahkan di Pengaturan" }).count()) === 0,
      "tautan pengesahan masih tampil setelah disahkan",
    );

    await page.goto(`${origin}/pengaturan?bagian=consent`);
    await page.getByRole("button", { name: "Cabut pengesahan" }).click();
    await page.getByLabel("Kata sandi login").fill(rahasia.loginBaru);
    await page.getByRole("button", { name: "Cabut pengesahan" }).last().click();
    await page.locator('[data-template-consent="BELUM"]').waitFor();
    const aksi = (await sql(app, "SELECT aksi FROM audit_log WHERE aksi LIKE 'consent.template%' ORDER BY seq")).map(
      (r) => r.aksi,
    );
    assert(
      JSON.stringify(aksi) ===
        JSON.stringify(["consent.template_autentikasi_gagal", "consent.template_disahkan", "consent.template_dicabut"]),
      `audit pengesahan: ${aksi.join(", ")}`,
    );
  });

  await step("tindakan: dari master dan manual tersimpan tanpa tertukar (AC-11)", async () => {
    const url = await app.evaluate(() => globalThis.__bd?.databaseUrl);
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    try {
      await seedTindakanSintetis(c);
    } finally {
      await c.end();
    }
    [{ id: keduaPemeriksaanId }] = await sql(app, "SELECT id FROM pemeriksaan WHERE pasien_id = $1 AND id <> $2", [
      pasienIds[0],
      pemeriksaanId,
    ]);
    await page.goto(`${origin}/rekam-medis/${keduaPemeriksaanId}?tab=tindakan`);
    await page.getByText("Belum ada tindakan yang dicatat").waitFor();
    await page.getByRole("button", { name: "Tambah dari master" }).click();
    let dt = page.getByRole("dialog");
    await dt.locator("#pilih-master-tindakan").click();
    await page.getByRole("option", { name: /Tindakan sintetis A \(data uji\)/ }).click();
    await dt.getByLabel("Jumlah").fill("2");
    await dt.getByLabel("Gigi (FDI)").fill("36");
    await dt.getByRole("button", { name: "Simpan" }).click();
    await dt.waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Tambah tindakan manual" }).click();
    dt = page.getByRole("dialog");
    await dt.getByLabel(/^Nama tindakan\*?$/).fill("Tindakan manual uji (data uji)");
    await dt.getByLabel("Jumlah").fill("0");
    await dt.getByRole("button", { name: "Simpan" }).click();
    await dt.getByText("Jumlah minimal 1").waitFor({ timeout: 15_000 });
    await dt.getByLabel("Jumlah").fill("3");
    await dt.locator("#consent-tindakan").click();
    await page.getByRole("option", { name: "Tidak perlu" }).click();
    await dt.getByRole("button", { name: "Simpan" }).click();
    await dt.waitFor({ state: "detached" });
    // Tindakan yang terhapus tanpa sengaja kembali ke posisi semula lewat Urungkan.
    const barisTindakan = page.locator("[data-tindakan]");
    await page.getByRole("button", { name: "Hapus Tindakan sintetis A (data uji)" }).click();
    assert((await barisTindakan.count()) === 1, "tindakan tidak terhapus");
    await page.getByRole("button", { name: "Urungkan" }).click();
    await barisTindakan.nth(1).waitFor();
    assert(
      (await barisTindakan.first().textContent()).includes("Tindakan sintetis A"),
      "urungkan tidak mengembalikan tindakan ke posisi semula",
    );
    await page.getByRole("button", { name: "Simpan draf" }).click();
    await tunggaTersimpan();
    const rows = await sql(
      app,
      `SELECT t.nama, t.jumlah, t.gigi_fdi, t.memerlukan_consent FROM tindakan t
         JOIN pemeriksaan_versi v ON v.id = t.versi_id WHERE v.pemeriksaan_id = $1 AND v.status = 'DRAF' ORDER BY t.urutan`,
      [keduaPemeriksaanId],
    );
    assert(
      JSON.stringify(rows) ===
        JSON.stringify([
          { nama: "Tindakan sintetis A (data uji)", jumlah: 2, gigi_fdi: 36, memerlukan_consent: true },
          { nama: "Tindakan manual uji (data uji)", jumlah: 3, gigi_fdi: null, memerlukan_consent: false },
        ]),
      `tindakan ${JSON.stringify(rows)}`,
    );
    await page.locator("[data-pembayaran]").getByText("Belum ada tagihan").waitFor();
  });

  await step(
    "pembayaran: tagihan dari tindakan, biaya tambahan, potongan, kembalian, klik ganda satu entri",
    async () => {
      await sql(app, "UPDATE master_tindakan SET tarif = 125000 WHERE nama = 'Tindakan sintetis A (data uji)'");
      await page.reload();
      const panel = page.locator("[data-pembayaran]");
      await panel.getByText("Belum ada tagihan").waitFor();
      await panel.getByRole("button", { name: "Buat tagihan" }).click();
      const editor = page.locator("[data-editor-tagihan]");
      const tarifA = editor.getByLabel("Tarif Tindakan sintetis A (data uji)");
      assert((await tarifA.inputValue()) === "125.000", `tarif master ${await tarifA.inputValue()}`);
      const tarifManual = editor.getByLabel("Tarif Tindakan manual uji (data uji)");
      assert((await tarifManual.inputValue()) === "", "tindakan manual mendapat tarif karangan");
      await tarifManual.fill("50000");
      await tarifManual.press("Tab");
      assert((await tarifManual.inputValue()) === "50.000", "format rupiah");
      await editor.getByRole("button", { name: "Tambah biaya" }).click();
      await editor.getByLabel("Nama biaya").fill("Obat kumur (data uji)");
      await editor.getByLabel("Tarif Obat kumur (data uji)").fill("25000");
      // 2×125.000 + 3×50.000 + 25.000
      await editor.locator("[data-subtotal]").getByText("Rp425.000").waitFor();
      await editor.getByRole("button", { name: "Tambah pengurangan" }).click();
      await editor.getByLabel("Jenis pengurangan").click();
      await page.getByRole("option", { name: "Persen (%)" }).click();
      await editor.getByLabel("Persentase pengurangan").fill("10");
      await editor.getByLabel("Alasan pengurangan").fill("Keluarga staf (data uji)");
      await editor.locator("[data-total]").getByText("Rp382.500").waitFor();
      await editor.getByLabel("Metode pembayaran").click();
      await page.getByRole("option", { name: "Transfer bank" }).click();
      await editor.getByLabel("Nominal dibayar").fill("9000000");
      await editor.getByText("Non-tunai tidak memiliki kembalian, maksimal Rp382.500").waitFor();
      await editor.getByText("Melebihi total").waitFor();
      assert((await editor.locator("[data-kembalian]").count()) === 0, "non-tunai menampilkan kembalian");
      await editor.getByLabel("Metode pembayaran").click();
      await page.getByRole("option", { name: "Tunai" }).click();
      await editor.getByLabel("Uang diterima").fill("400000");
      await editor.locator("[data-kembalian]").getByText("Rp17.500").waitFor();
      await page.screenshot({ path: path.join(evidence, "pembayaran-editor.png") });
      await editor.getByRole("button", { name: "Simpan pembayaran" }).dblclick();
      await panel.locator("[data-total]").getByText("Rp382.500").waitFor();
      await panel.locator('[data-status-bayar="LUNAS"]').waitFor();
      const n = await sql(
        app,
        `SELECT nominal::int, total::int, uang_diterima::int, potongan::int, metode::text, nomor_transaksi,
              (SELECT count(*)::int FROM pembayaran_item i WHERE i.pembayaran_id = b.id) AS item,
              (SELECT tarif_master::int FROM pembayaran_item i WHERE i.pembayaran_id = b.id AND urutan = 0) AS tarif_master
         FROM pembayaran b WHERE pemeriksaan_id = $1`,
        [keduaPemeriksaanId],
      );
      assert(
        n.length === 1 &&
          n[0].nominal === 382500 &&
          n[0].total === 382500 &&
          n[0].uang_diterima === 400000 &&
          n[0].potongan === 42500 &&
          n[0].metode === "TUNAI" &&
          n[0].item === 3 &&
          n[0].tarif_master === 125000 &&
          /^TRX-\d{8}-\d{4}$/.test(n[0].nomor_transaksi),
        `pembayaran ${JSON.stringify(n)}`,
      );
      await page.locator("[data-editor-tagihan]").waitFor({ state: "detached" });
      await panel.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(evidence, "pembayaran-tersimpan.png") });
      await page.emulateMedia({ colorScheme: "dark" });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(evidence, "pembayaran-tersimpan-gelap.png") });
      await page.emulateMedia({ colorScheme: null });
      await sql(app, "UPDATE master_tindakan SET tarif = 999000 WHERE nama = 'Tindakan sintetis A (data uji)'");
      await page.reload();
      await page.locator("[data-pembayaran] [data-total]").getByText("Rp382.500").waitFor();
      await page.locator("[data-pembayaran]").getByRole("button", { name: "Lihat rincian tagihan" }).click();
      const lihat = page.locator("[data-lihat-tagihan]");
      await lihat.locator("[data-total]").getByText("Rp382.500").waitFor();
      await page.screenshot({ path: path.join(evidence, "pembayaran-lihat.png") });
      const barisA = lihat.locator('[data-item-tagihan="TINDAKAN"]').first();
      await barisA.getByText("Rp125.000", { exact: true }).waitFor();
      assert(!(await barisA.innerText()).includes("999.000"), "tarif master baru menulis ulang histori");
      await page.keyboard.press("Escape");
      await lihat.waitFor({ state: "detached" });
    },
  );

  await step("finalisasi: dialog tinjau menolak data belum lengkap lalu mengunci (AC-14)", async () => {
    await page.getByRole("button", { name: "Finalisasi" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.locator("[data-kelengkapan]").waitFor();
    const gagalAwal = await dialog.locator('[data-kelengkapan] li[data-ok="false"]').count();
    assert(gagalAwal >= 4, `kriteria gagal ${gagalAwal}`);
    assert(
      await dialog.getByRole("button", { name: "Finalisasi" }).isDisabled(),
      "finalisasi aktif saat belum lengkap",
    );
    await dialog.getByText("Tindakan sintetis A (data uji) (gigi 36, 2×)", { exact: false }).first().waitFor();
    await dialog.getByRole("button", { name: "Kembali ke draf" }).click();

    await page.getByRole("tab", { name: "Identitas" }).click();
    await page.getByText("Riwayat alergi dan penyakit telah ditinjau untuk kunjungan ini.").click();
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    await page.getByLabel("Subjektif").fill("Subjektif kunjungan kedua (data uji)");
    await page.locator("#cari-diagnosis").click();
    await page.getByPlaceholder("Ketik kode atau nama diagnosis…").fill("gingiva");
    await page.getByRole("option").first().click();
    await page.getByRole("tab", { name: "Tindak Lanjut" }).click();
    await page.getByText("Tidak ada tindak lanjut", { exact: true }).click();
    await page.getByRole("button", { name: "Simpan draf" }).click();
    await tunggaTersimpan();

    await page.getByRole("tab", { name: "Informed Consent" }).click();
    await page.getByRole("button", { name: "Consent baru" }).click();
    // B-01: tindakan kunjungan dipilih lewat daftar centang (tertaut ke kunci tindakan), bukan nama ketikan.
    const daftarTindakan = page.locator("[data-tindakan-consent]");
    await daftarTindakan.first().waitFor();
    assert((await daftarTindakan.count()) === 2, `daftar tindakan consent ${await daftarTindakan.count()}`);
    await page.getByLabel(/^Tindakan lain/).fill("tindakan sintetis a (data uji)");
    await page.getByLabel(/^Tindakan lain/).press("Enter");
    await page.getByText("Centang di daftar agar tertaut", { exact: false }).waitFor();
    await page.getByLabel(/^Tindakan lain/).fill("");
    // Satu consent mencakup beberapa tindakan sekaligus.
    await daftarTindakan.filter({ hasText: "Tindakan sintetis A (data uji) (gigi 36, 2×)" }).click();
    await daftarTindakan.filter({ hasText: "Tindakan manual uji (data uji)" }).click();
    await page.getByLabel(/^Indikasi\*?$/).fill("Indikasi kunjungan kedua");
    await page.getByLabel(/^Tujuan\*?$/).fill("Tujuan");
    await page.getByLabel(/^Risiko dan komplikasi\*?$/).fill("Risiko");
    await page.getByLabel(/^Alternatif dan risikonya\*?$/).fill("Alternatif");
    await page.getByLabel(/^Risiko bila tidak dilakukan\*?$/).fill("Risiko bila tidak dilakukan");
    await page.getByLabel(/^Hubungan dengan pasien\*?$/).click();
    await page.getByRole("option", { name: "Diri sendiri" }).click();
    await page.getByLabel(/^Metode bukti\*?$/).click();
    await page.getByRole("option", { name: "Formulir kertas bertanda tangan" }).click();
    await page.getByRole("button", { name: "Catat keputusan" }).click();
    dialog = page.getByRole("dialog").last();
    await dialog.getByRole("radio", { name: "Setuju" }).click();
    await dialog.getByRole("button", { name: "Catat keputusan" }).click();
    await page.getByText("Keputusan consent dicatat").waitFor();
    const tautan = await sql(
      app,
      `SELECT ct.nama, ct.gigi_fdi, ct.jumlah, ct.sumber, t.kunci IS NOT NULL AS ada FROM consent_tindakan ct
         JOIN consent c ON c.id = ct.consent_id
         LEFT JOIN tindakan t ON t.kunci = ct.tindakan_kunci
           AND t.versi_id = (SELECT id FROM pemeriksaan_versi WHERE pemeriksaan_id = $1 AND status = 'DRAF')
        WHERE c.pemeriksaan_id = $1 ORDER BY ct.nama`,
      [keduaPemeriksaanId],
    );
    assert(
      JSON.stringify(tautan) ===
        JSON.stringify([
          { nama: "Tindakan manual uji (data uji)", gigi_fdi: null, jumlah: 3, sumber: "DOKTER", ada: true },
          { nama: "Tindakan sintetis A (data uji)", gigi_fdi: 36, jumlah: 2, sumber: "DOKTER", ada: true },
        ]),
      `tautan consent ${JSON.stringify(tautan)}`,
    );

    // B-01: tindakan yang diubah setelah persetujuan tidak lagi dianggap disetujui sampai dikembalikan.
    const ubahJumlahA = async (n) => {
      await page.getByRole("tab", { name: "Tindakan", exact: true }).click();
      await page.getByRole("button", { name: "Ubah Tindakan sintetis A (data uji)" }).click();
      const d = page.getByRole("dialog");
      await d.getByLabel("Jumlah").fill(String(n));
      await d.getByRole("button", { name: "Simpan" }).click();
      await d.waitFor({ state: "detached" });
      await page.getByRole("button", { name: "Simpan draf" }).click();
      await tunggaTersimpan();
      await page.getByRole("tab", { name: "Informed Consent" }).click();
    };
    await ubahJumlahA(4);
    await page.locator('[data-tautan-berubah="1"]').waitFor();
    await page.getByText("Tindakan sintetis A (data uji) (gigi 36, 2×) sudah diubah", { exact: false }).waitFor();
    await page.getByRole("button", { name: "Finalisasi" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByText("Tindakan sintetis A (data uji) (gigi 36, 4×) (berubah setelah persetujuan)").waitFor();
    await dialog.getByRole("button", { name: "Kembali ke draf" }).click();
    await ubahJumlahA(2);
    await page.locator("[data-tautan-berubah]").waitFor({ state: "detached" });

    await page.getByRole("button", { name: "Finalisasi" }).click();
    dialog = page.getByRole("dialog");
    await dialog.locator("[data-kelengkapan]").waitFor();
    assert(
      (await dialog.locator('[data-kelengkapan] li[data-ok="false"]').count()) === 0,
      "masih ada kriteria belum terpenuhi",
    );
    await page.screenshot({ path: path.join(evidence, "t7-finalisasi.png") });
    await dialog.getByRole("button", { name: "Finalisasi" }).click();
    await page.getByText("Pemeriksaan difinalisasi").waitFor();
    await page.getByRole("button", { name: "Buat koreksi" }).waitFor();
    assert((await page.getByRole("button", { name: "Simpan draf" }).count()) === 0, "tombol simpan draf masih ada");
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    assert(await page.getByLabel("Subjektif").evaluate((el) => el.readOnly), "subjektif masih dapat disunting");
    const v = await versiKedua();
    assert(v.length === 1 && v[0].status === "DISAHKAN" && v[0].snapshot, `versi ${JSON.stringify(v)}`);
    await page.screenshot({ path: path.join(evidence, "t7-final.png") });
    // Setelah disahkan, dokumen versi yang berlaku tetap bisa dibuka dari workspace.
    assert((await page.getByRole("button", { name: "Dokumen draf" }).count()) === 0, "label draf tetap tampil");
    await page.getByRole("button", { name: "Dokumen", exact: true }).click();
    await page.getByText("Versi 1 yang berlaku").waitFor();
    const tautanRm = await page.getByRole("menuitem", { name: /^Rekam medis/ }).getAttribute("href");
    assert(tautanRm?.includes("jenis=rekam-medis") && !tautanRm.includes("versi="), `tautan ${tautanRm}`);
    await page.screenshot({ path: path.join(evidence, "dokumen-final-workspace.png") });
    await page.keyboard.press("Escape");
    const riwayatVersi = await page.getByRole("link", { name: "Riwayat versi" }).getAttribute("href");
    assert(riwayatVersi === `/riwayat/${keduaPemeriksaanId}`, `riwayat versi ${riwayatVersi}`);
  });

  await step("pembayaran: perubahan setelah final wajib alasan dan tidak mengubah versi klinis (AC-12)", async () => {
    const sebelum = await versiBerlaku();
    await page.getByRole("tab", { name: "Tindakan" }).click();
    const panel = page.locator("[data-pembayaran]");
    await panel.getByRole("button", { name: "Ubah tagihan" }).click();
    const editor = page.locator("[data-editor-tagihan]");
    await editor.getByLabel("Uang diterima").fill("300000");
    await editor.locator("[data-sisa]").getByText("Rp82.500").waitFor();
    const ukuranAsal = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        .getContentSize(),
    );
    for (const [w, h, nama] of [
      [1366, 720, "pembayaran-editor-1366.png"],
      [1093, 576, "pembayaran-editor-1366-125.png"],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, s) => {
          const win = BrowserWindow.getAllWindows().find((x) => x.isVisible());
          if (win.isMaximized()) win.unmaximize();
          win.setMinimumSize(400, 300);
          win.setContentSize(s.w, s.h);
        },
        { w, h },
      );
      await page.waitForFunction((s) => Math.abs(window.innerHeight - s.h) <= 2, { h }, { timeout: 5_000 });
      await page.waitForTimeout(200);
      const muat = await page.evaluate(() => {
        const d = document.querySelector("[data-editor-tagihan]")?.closest('[role="dialog"]');
        const r = d?.getBoundingClientRect();
        const body = d?.querySelector(
          "[data-editor-tagihan] > div.overflow-y-auto, [data-editor-tagihan] > div:nth-child(2)",
        );
        return {
          dalam: !!r && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth,
          gulirX: body ? body.scrollWidth - body.clientWidth : 0,
        };
      });
      assert(muat.dalam, `modal tagihan keluar layar pada ${w}×${h}`);
      assert(muat.gulirX <= 1, `modal tagihan bergulir horizontal pada ${w}×${h}`);
      await page.screenshot({ path: path.join(evidence, nama) });
    }
    await app.evaluate(({ BrowserWindow }, [w, h]) => {
      BrowserWindow.getAllWindows()
        .find((x) => x.isVisible())
        .setContentSize(w, h);
    }, ukuranAsal);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(400);
    await editor.locator("[data-sisa]").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(evidence, "pembayaran-editor-gelap.png") });
    await page.emulateMedia({ colorScheme: null });
    await editor.getByRole("button", { name: "Simpan perubahan" }).click();
    await page.getByText("Alasan minimal 5 karakter").waitFor();
    await editor.getByLabel("Alasan perubahan").fill("Salah input nominal (data uji)");
    await editor.getByRole("button", { name: "Simpan perubahan" }).click();
    await panel.locator('[data-status-bayar="SEBAGIAN"]').waitFor();
    await panel.locator("[data-sisa]").getByText("Rp82.500").waitFor();
    await panel.getByText("Dibayar Rp382.500 dari Rp382.500 → Dibayar Rp300.000 dari Rp382.500").waitFor();
    assert((await versiBerlaku()) === sebelum, "versi klinis berubah karena pembayaran");
    const r = await sql(app, "SELECT alasan FROM pembayaran_revisi WHERE pemeriksaan_id = $1", [keduaPemeriksaanId]);
    assert(r.length === 1 && r[0].alasan === "Salah input nominal (data uji)", `revisi ${JSON.stringify(r)}`);
  });

  await step("koreksi: versi asli tetap dan versi aktif berganti setelah disahkan (AC-14)", async () => {
    const consentBaru = page.getByRole("button", { name: "Consent baru" });
    await page.getByRole("tab", { name: "Informed Consent" }).click();
    assert((await consentBaru.count()) === 0, "Consent baru tampil pada pemeriksaan final tanpa koreksi");
    await page.getByRole("button", { name: "Buat koreksi" }).click();
    await page.getByLabel("Alasan koreksi").fill("Perbaikan subjektif (data uji)");
    await page.getByRole("dialog").getByRole("button", { name: "Buat koreksi" }).click();
    await page.getByText("Koreksi versi 2 belum disahkan").waitFor();
    await page.getByRole("button", { name: "Dokumen", exact: true }).click();
    await page.getByText("Koreksi versi 2 belum disahkan; dokumen memakai versi 1 yang berlaku").waitFor();
    await page.keyboard.press("Escape");
    await page.getByText("Final · koreksi draf").first().waitFor();
    // Tindakan tambahan saat koreksi bisa memerlukan consent baru (A-02).
    await page.getByRole("tab", { name: "Informed Consent" }).click();
    await consentBaru.waitFor();
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    await page.getByLabel("Subjektif").fill("Subjektif setelah koreksi (data uji)");
    await page.getByRole("button", { name: "Simpan draf" }).click();
    await tunggaTersimpan();
    let v = await versiKedua();
    assert(
      v[0].status === "DISAHKAN" && v[0].subjektif === "Subjektif kunjungan kedua (data uji)" && v[1].status === "DRAF",
      `versi sebelum sahkan ${JSON.stringify(v)}`,
    );
    const [{ aktif }] = await sql(app, "SELECT versi_aktif_id AS aktif FROM pemeriksaan WHERE id = $1", [
      keduaPemeriksaanId,
    ]);
    assert(aktif === v[0].id, "versi aktif berganti sebelum koreksi disahkan");
    await page.getByRole("button", { name: "Sahkan koreksi" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("[data-perubahan]").getByText("Subjektif", { exact: true }).waitFor();
    await page.screenshot({ path: path.join(evidence, "t7-koreksi.png") });
    await dialog.getByRole("button", { name: "Sahkan koreksi" }).click();
    await page.getByText("Koreksi disahkan").waitFor();
    await page.getByText("versi 1 (digantikan) · versi 2 (koreksi, berlaku)", { exact: false }).waitFor();
    await page.getByRole("tab", { name: "Informed Consent" }).click();
    assert((await consentBaru.count()) === 0, "Consent baru masih tampil setelah koreksi disahkan");
    v = await versiKedua();
    assert(
      JSON.stringify(v.map((x) => [x.nomor_versi, x.jenis, x.status])) ===
        JSON.stringify([
          [1, "AWAL", "DIGANTIKAN"],
          [2, "KOREKSI", "DISAHKAN"],
        ]) && v[0].subjektif === "Subjektif kunjungan kedua (data uji)",
      `versi setelah sahkan ${JSON.stringify(v)}`,
    );
    let ditolak = false;
    try {
      await sql(app, "UPDATE pemeriksaan_versi SET subjektif = 'diubah' WHERE id = $1", [v[0].id]);
    } catch {
      ditolak = true;
    }
    assert(ditolak, "versi asli dapat diubah lewat SQL");
    const aksi = (
      await sql(app, "SELECT aksi FROM audit_log WHERE entitas_id = $1 ORDER BY seq", [keduaPemeriksaanId])
    ).map((r) => r.aksi);
    for (const x of [
      "pemeriksaan.finalisasi",
      "pembayaran.ubah",
      "pemeriksaan.koreksi_buat",
      "pemeriksaan.koreksi_sahkan",
    ])
      assert(aksi.includes(x), `aksi ${x} tidak tercatat`);
  });

  await step("batal: pemeriksaan draf dibatalkan dengan alasan tanpa menghapus isi", async () => {
    await page.goto(`${origin}/rekam-medis/baru?pasien=${pasienIds[0]}`);
    await page.getByRole("button", { name: "Mulai pemeriksaan" }).click();
    await page.waitForURL(
      (u) =>
        /\/rekam-medis\/[0-9a-f-]{36}$/.test(u.pathname) &&
        !u.pathname.endsWith(pemeriksaanId) &&
        !u.pathname.endsWith(keduaPemeriksaanId),
    );
    const batalId = pathnameOf(page).split("/").pop();
    // Draf consent yang ditinggal tidak boleh menawarkan pengisian yang pasti gagal (A-03).
    await page.getByRole("tab", { name: "Informed Consent" }).click();
    await page.getByRole("button", { name: "Consent baru" }).click();
    await page.getByRole("dialog").last().waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Lanjutkan pengisian" }).waitFor();
    await page.getByRole("button", { name: "Batalkan pemeriksaan" }).click();
    await page.getByLabel("Alasan pembatalan").fill("Pasien tidak jadi diperiksa (data uji)");
    await page.getByRole("dialog").getByRole("button", { name: "Batalkan pemeriksaan" }).click();
    await page.getByText("Pemeriksaan dibatalkan", { exact: true }).first().waitFor();
    const [p] = await sql(app, "SELECT status::text, batal_alasan FROM pemeriksaan WHERE id = $1", [batalId]);
    assert(p.status === "BATAL" && p.batal_alasan === "Pasien tidak jadi diperiksa (data uji)", JSON.stringify(p));
    // Notifikasi muncul sebelum halaman selesai dimuat ulang; tunggu tombol hilang alih-alih menghitung seketika.
    await page
      .getByRole("button", { name: "Finalisasi" })
      .waitFor({ state: "detached", timeout: 15_000 })
      .catch(() => assert(false, "finalisasi tampil pada batal"));
    await page.getByRole("tab", { name: "Informed Consent" }).click();
    await page.getByText("Draf tidak dilanjutkan").waitFor();
    assert(
      (await page.getByRole("button", { name: "Lanjutkan pengisian" }).count()) === 0,
      "Lanjutkan pengisian tampil pada pemeriksaan batal",
    );
    await page.getByRole("button", { name: "Dokumen", exact: true }).click();
    await page.getByRole("menuitem").first().waitFor();
    assert(
      (await page.getByRole("menuitem", { name: /Informed consent/ }).count()) === 0,
      "draf consent tertinggal masih ditawarkan di menu Dokumen",
    );
    // R-02: kunjungan batal hanya menawarkan rekam medis bertanda dibatalkan.
    const menuBatal = await page.getByRole("menuitem").allInnerTexts();
    assert(
      menuBatal.length === 1 && /^Rekam medis/.test(menuBatal[0]),
      `menu Dokumen kunjungan batal: ${JSON.stringify(menuBatal)}`,
    );
    await page.keyboard.press("Escape");
    await page.goto(`${origin}/cetak?jenis=resume&id=${batalId}`);
    await page.getByText("Kunjungan ini dibatalkan. Hanya rekam medis yang dapat dibuka.").waitFor();
    await page.goto(`${origin}/rekam-medis/${batalId}`);
  });

  await step("dashboard: statistik cocok dengan data nyata (AC-16)", async () => {
    await page.goto(`${origin}/dashboard`);
    const [ref] = await sql(
      app,
      `SELECT
         (SELECT count(*)::int FROM pasien WHERE aktif) AS pasien,
         (SELECT count(*)::int FROM pemeriksaan WHERE status <> 'BATAL'
            AND (waktu_kunjungan AT TIME ZONE 'Asia/Jakarta')::date = (now() AT TIME ZONE 'Asia/Jakarta')::date) AS hari_ini,
         (SELECT count(*)::int FROM pemeriksaan WHERE status = 'DRAF') AS draf,
         (SELECT coalesce(sum(b.nominal), 0)::bigint FROM pembayaran b JOIN pemeriksaan p ON p.id = b.pemeriksaan_id
            WHERE p.status <> 'BATAL' AND b.tanggal_bayar = (now() AT TIME ZONE 'Asia/Jakarta')::date) AS bayar`,
    );
    const angka = async (id) =>
      Number((await page.locator(`[data-kpi="${id}"] [data-nilai][data-selesai]`).innerText()).replace(/[^0-9]/g, ""));
    assert((await angka("pasien")) === ref.pasien, `pasien ${await angka("pasien")} vs ${ref.pasien}`);
    assert((await angka("hari-ini")) === ref.hari_ini, `hari ini ${await angka("hari-ini")} vs ${ref.hari_ini}`);
    assert((await angka("draf")) === ref.draf, `draf ${await angka("draf")} vs ${ref.draf}`);
    assert((await angka("pembayaran")) === Number(ref.bayar), `bayar ${await angka("pembayaran")} vs ${ref.bayar}`);
    assert(Number(ref.bayar) === 300000, `pembayaran hari ini ${ref.bayar}`);
    assert(
      !(await page.getByText("Belum ada pemeriksaan untuk periode ini.").isVisible()),
      "tren kosong padahal ada data",
    );
    await page.screenshot({ path: path.join(evidence, "t8-dashboard.png") });

    // Rekam Medis memakai definisi yang sama; pemeriksaan batal disebut terpisah (A-04).
    const hariIniDashboard = await angka("hari-ini");
    await page.goto(`${origin}/rekam-medis`);
    const [rm] = await sql(
      app,
      `SELECT count(*) FILTER (WHERE status <> 'BATAL')::int AS berlaku,
              count(*) FILTER (WHERE status = 'BATAL')::int AS batal FROM pemeriksaan`,
    );
    assert(rm.batal > 0, "skenario tanpa pemeriksaan batal");
    assert((await angka("rm-total")) === rm.berlaku, `total rekam medis ${await angka("rm-total")} vs ${rm.berlaku}`);
    await page.getByText(`Tidak termasuk ${rm.batal} pemeriksaan batal`).waitFor();
    assert(
      (await angka("rm-hari-ini")) === hariIniDashboard,
      `hari ini rekam medis ${await angka("rm-hari-ini")} vs dashboard ${hariIniDashboard}`,
    );
  });

  await step("dashboard: model 3D tampil tanpa gambar pengganti lama", async () => {
    await page.goto(`${origin}/dashboard`);
    // Model baru dimuat ketika kartunya mendekati layar (PERFORMANCE_AUDIT P4); gulir seperti pengguna.
    await page.locator('section[aria-labelledby="judul-model"]').scrollIntoViewIfNeeded();
    const t0 = Date.now();
    let gambarLama = false;
    const kanvas = page.locator("[data-model-gigi-3d] canvas");
    while (Date.now() - t0 < 30_000) {
      if (await page.locator("[data-model-cadangan]").count()) gambarLama = true;
      const op = await kanvas
        .first()
        .evaluate((el) => getComputedStyle(el).opacity)
        .catch(() => "0");
      if (op === "1") break;
      await page.waitForTimeout(100);
    }
    const ms = Date.now() - t0;
    assert(!gambarLama, "gambar pengganti lama sempat muncul saat memuat");
    assert(
      (await kanvas.first().evaluate((el) => getComputedStyle(el).opacity)) === "1",
      `model 3D belum tampil setelah ${ms} ms`,
    );
    console.log(`    model 3D tampil ${ms} ms setelah dashboard dibuka`);
    await page.locator("[data-model-gigi-3d]").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(evidence, "dashboard-model-3d.png") });
  });

  await step("riwayat: daftar tanpa draf dan detail versi koreksi (AC-15)", async () => {
    await page.goto(`${origin}/riwayat`);
    const rows = page.locator("tbody tr[data-riwayat]");
    const ids = await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-riwayat")));
    const ref = (await sql(app, "SELECT id FROM pemeriksaan WHERE status IN ('FINAL','BATAL')")).map((r) => r.id);
    assert(
      ids.length === ref.length && new Set(ids).size === ids.length && ids.every((i) => ref.includes(i)),
      `riwayat ${ids.length} baris, referensi ${ref.length}`,
    );
    assert(!ids.includes(pemeriksaanId), "draf ikut tampil di riwayat");
    await page.locator(`tr[data-riwayat="${keduaPemeriksaanId}"]`).getByText("Dikoreksi · versi 2").waitFor();
    await page.locator(`tr[data-riwayat="${keduaPemeriksaanId}"]`).getByRole("link", { name: "Lihat" }).click();
    await page.waitForURL(new RegExp(`/riwayat/${keduaPemeriksaanId}$`));
    await page.getByText("Versi 2 berlaku").waitFor();
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    await page.getByText("Subjektif setelah koreksi (data uji)").waitFor();
    await page.getByRole("link", { name: /Versi 1 · awal.*digantikan/ }).click();
    await page.getByText("Versi 1 telah digantikan").waitFor();
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    await page.getByText("Subjektif kunjungan kedua (data uji)").waitFor();
    await page.getByRole("tab", { name: "Identitas" }).click();
    await page.getByText("Identitas saat disahkan").waitFor();
    await page.getByRole("tab", { name: "Tindakan" }).click();
    await page.getByText("Rp382.500").first().waitFor();
    await page
      .getByText(/Dibayar Rp300.000 · Dibayar sebagian/)
      .first()
      .waitFor();
    await page.screenshot({ path: path.join(evidence, "t8-riwayat-detail.png") });
    await page.goto(`${origin}/riwayat?q=tidak-ada-pasien`);
    await page.getByText("Tidak ada riwayat yang cocok").waitFor();
  });

  await step("dokumen: pratinjau, PDF A4, cetak, draf, dan audit", async () => {
    const folderDok = path.join(evidence, "dokumen");
    await mkdir(folderDok, { recursive: true });
    const berkasPdf = path.join(os.tmpdir(), `bd-e2e-dokumen-${Date.now()}.pdf`);
    const cekPdf = (buf, label) => {
      assert(buf.subarray(0, 5).toString() === "%PDF-", `${label}: bukan PDF`);
      const teks = buf.toString("latin1");
      assert(/\/MediaBox\s*\[\s*0 0 59[45](\.\d+)? 84[12](\.\d+)?\s*\]/.test(teks), `${label}: ukuran bukan A4`);
      const n = (teks.match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
      assert(n >= 1, `${label}: tidak ada halaman`);
      return n;
    };

    await page.goto(`${origin}/riwayat/${keduaPemeriksaanId}`);
    await page.getByRole("button", { name: "Dokumen" }).click();
    await page.getByRole("menuitem", { name: /^Rekam medis/ }).waitFor();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(evidence, "menu-dokumen.png") });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(evidence, "menu-dokumen-gelap.png") });
    await page.emulateMedia({ colorScheme: null });
    await page.waitForTimeout(200);
    await page.getByRole("menuitem", { name: /^Rekam medis/ }).click();
    await page.waitForURL(/\/cetak\?jenis=rekam-medis/);
    await page.locator('[data-pratinjau-dokumen="siap"]').waitFor({ timeout: 60_000 });
    await page.getByText(/halaman A4/).waitFor();
    await page.locator('canvas[data-halaman="1"][data-siap="1"]').waitFor({ timeout: 30_000 });
    const kanvas = await page.locator("canvas[data-halaman]").count();
    assert(kanvas >= 1, "halaman pratinjau tidak tergambar");
    const tangkap = await app.evaluate(async ({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.isVisible());
      return (await w.webContents.capturePage()).toPNG().toString("base64");
    });
    await writeFile(path.join(evidence, "dokumen-pratinjau.png"), Buffer.from(tangkap, "base64"));

    await app.evaluate(({ dialog }, f) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: f });
    }, berkasPdf);
    await page.getByRole("button", { name: "Simpan PDF" }).click();
    await page.getByText("PDF tersimpan").first().waitFor();
    cekPdf(await readFile(berkasPdf), "rekam medis");
    await rm(berkasPdf, { force: true });

    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows())
        if (!w.isVisible()) w.webContents.print = (_opsi, cb) => cb?.(true, "");
    });
    await page.getByRole("button", { name: "Cetak", exact: true }).click();
    await page.locator("[data-panel-cetak]").waitFor();
    await page.screenshot({ path: path.join(evidence, "panel-cetak.png") });
    await page.getByRole("button", { name: "Cetak sekarang" }).click();
    await page.getByText("Dokumen dikirim ke printer").first().waitFor();
    const aksi = (
      await sql(app, "SELECT aksi FROM audit_log WHERE entitas_id = $1 AND aksi LIKE 'dokumen.%' ORDER BY seq", [
        keduaPemeriksaanId,
      ])
    ).map((r) => r.aksi);
    for (const x of ["dokumen.pratinjau", "dokumen.pdf", "dokumen.cetak"])
      assert(aksi.includes(x), `audit ${x} tidak tercatat (${aksi.join(", ")})`);

    const [{ pasien_id: pasienId }] = await sql(app, "SELECT pasien_id FROM pemeriksaan WHERE id = $1", [
      keduaPemeriksaanId,
    ]);
    const [consentDraf] = await sql(
      app,
      "SELECT id FROM consent WHERE pemeriksaan_id = $1 AND consent_sebelumnya_id IS NULL AND tanda_tangan_png IS NOT NULL LIMIT 1",
      [pemeriksaanId],
    );
    const daftar = [
      ...["rekam-medis", "resume", "odontogram", "rencana", "tindak-lanjut", "tindakan", "pembayaran"].map((j) => [
        j,
        keduaPemeriksaanId,
        "",
      ]),
      ["rekam-medis", keduaPemeriksaanId, "?versi=1", "rekam-medis-versi-1"],
      ["rekam-medis", pemeriksaanId, "", "rekam-medis-draf"],
      ["identitas", pasienId, ""],
      ["riwayat", pasienId, ""],
      ...(consentDraf ? [["consent", consentDraf.id, ""]] : []),
    ];
    for (const [jenis, id, q, nama] of daftar) {
      const hasil = await page.evaluate(
        async ([jalur]) => {
          const r = await window.brinadental.dokumen.buat(jalur, "uji.pdf");
          await window.brinadental.dokumen.tutup(r.id);
          return { pdf: Array.from(r.pdf), halaman: r.halaman };
        },
        [`/dokumen/${jenis}/${id}${q}`],
      );
      const buf = Buffer.from(hasil.pdf);
      const n = cekPdf(buf, nama ?? jenis);
      assert(n === hasil.halaman, `${jenis}: jumlah halaman tidak cocok`);
      await writeFile(path.join(folderDok, `${nama ?? jenis}.pdf`), buf);
    }
    if (consentDraf) {
      // Cetakan consent mengikuti formulir persetujuan tindakan kedokteran gigi (bagian A–D, paraf, saksi).
      await page.goto(`${origin}/dokumen/consent/${consentDraf.id}`);
      await page.locator(".dk-dokumen").waitFor();
      const isiDok = await page.locator(".dk-dokumen").innerText();
      for (const t of [
        "Persetujuan tindakan kedokteran gigi",
        "A. Pemberi penjelasan",
        "B. Penerima penjelasan / pemberi persetujuan",
        "C. Informasi yang dijelaskan",
        "D. Pernyataan",
        "Risiko bila tidak dilakukan",
        "Infeksi meluas (data uji)",
        "Saksi (tenaga kesehatan)",
        "(Perawat Saksi (data uji))",
        "MENYETUJUI",
      ])
        assert(isiDok.includes(t), `cetakan consent tidak memuat "${t}"`);
      assert((await page.locator(".dk-paraf").count()) === 9, "kotak paraf per butir informasi tidak lengkap");
      await page.screenshot({ path: path.join(evidence, "consent-cetak.png"), fullPage: true });
      await page.goBack();
    }

    await app.evaluate(({ webContents }) => {
      const proto = Object.getPrototypeOf(webContents.getAllWebContents()[0]);
      globalThis.__cetakAsli = proto.print;
      globalThis.__cetak = [];
      proto.print = function (opsi, cb) {
        globalThis.__cetak.push(opsi);
        cb?.(true, "");
      };
    });
    try {
      const cetakTerakhir = () => app.evaluate(() => globalThis.__cetak.at(-1));
      const [bayarSebelum] = await sql(
        app,
        "SELECT nominal::text, revisi, diubah_at FROM pembayaran WHERE pemeriksaan_id = $1",
        [keduaPemeriksaanId],
      );

      await page.goto(`${origin}/pengaturan?bagian=printer`);
      await page.locator("[data-panel-printer]").waitFor();
      await page.getByRole("radio", { name: /Thermal 58 mm/ }).click();
      await page.getByLabel("Cetak otomatis setelah pembayaran dicatat").check();
      await page.getByRole("button", { name: "Simpan pengaturan printer" }).click();
      await page.getByText("Pengaturan printer disimpan").first().waitFor();
      const setelan = await page.evaluate(() => window.brinadental.printer.pengaturan());
      assert(
        setelan.ukuran === "58" && setelan.otomatis && setelan.salinan === 1,
        `setelan ${JSON.stringify(setelan)}`,
      );
      await page.getByRole("button", { name: "Tes cetak" }).click();
      await page
        .getByText(/Halaman tes dikirim/)
        .first()
        .waitFor();
      let c = await cetakTerakhir();
      assert(
        c.silent === true &&
          c.pageSize.width === 48000 &&
          c.pageSize.height === 3276000 &&
          c.scaleFactor === 96 &&
          c.margins.marginType === "none",
        `tes ${JSON.stringify(c)}`,
      );

      await page.goto(`${origin}/cetak?jenis=pembayaran&id=${keduaPemeriksaanId}`);
      await page
        .locator('[data-pilih-kertas] [role="radio"][aria-checked="true"]', { hasText: "Thermal 58 mm" })
        .waitFor();
      await page.locator('canvas[data-halaman="1"][data-siap="1"]').waitFor({ timeout: 30_000 });
      await page.getByText(/1 halaman Thermal 58 mm/).waitFor();
      await page.locator("[data-pilih-kertas]").getByRole("radio", { name: "A5" }).click();
      await page.getByText(/halaman A5/).waitFor({ timeout: 30_000 });
      await page.locator('canvas[data-halaman="1"][data-siap="1"]').waitFor({ timeout: 30_000 });
      // Panel cetak BrinaDental: langsung ke printer tanpa dialog Windows, dengan salinan pilihan.
      await page.getByRole("button", { name: "Cetak", exact: true }).click();
      const panelCetak = page.locator("[data-panel-cetak]");
      await panelCetak.waitFor();
      await panelCetak.getByRole("button", { name: "Tambah salinan" }).click();
      await panelCetak.locator("[data-salinan]").getByText("2").waitFor();
      await panelCetak.getByRole("button", { name: "Cetak sekarang" }).click();
      await page.getByText("Dokumen dikirim ke printer").first().waitFor();
      c = await cetakTerakhir();
      assert(c.silent === true && c.pageSize === "A5" && c.copies === 2, `panel cetak ${JSON.stringify(c)}`);
      // Dialog Windows tetap tersedia untuk pengaturan lanjutan.
      const jumlahCetak = () => app.evaluate(() => globalThis.__cetak.length);
      const sebelumDialog = await jumlahCetak();
      await page.getByRole("button", { name: "Cetak", exact: true }).click();
      await panelCetak.waitFor();
      await panelCetak.getByRole("button", { name: "Buka dialog cetak Windows" }).click();
      for (let i = 0; i < 100 && (await jumlahCetak()) === sebelumDialog; i++) await page.waitForTimeout(100);
      c = await cetakTerakhir();
      assert(c.silent === false && c.pageSize === "A5" && c.copies === 1, `dialog windows ${JSON.stringify(c)}`);

      const langsung = await page.evaluate(
        (j) => window.brinadental.dokumen.cetakLangsung(j, "x.pdf"),
        `/dokumen/pembayaran/${keduaPemeriksaanId}?ukuran=80`,
      );
      c = await cetakTerakhir();
      assert(
        langsung.ok &&
          c.silent === true &&
          c.pageSize.width === 72000 &&
          c.pageSize.height === 3276000 &&
          c.scaleFactor === 96,
        `langsung ${JSON.stringify(c)}`,
      );

      // Thermal: lebar cetak printer (48/72 mm), bukan lebar gulungan.
      const lebarPt = { 58: 136.1, 80: 204.1, a5: 419.5, a4: 595.3 };
      for (const u of ["58", "80", "a5", "a4"]) {
        const hasil = await page.evaluate(
          async ([jalur]) => {
            const r = await window.brinadental.dokumen.buat(jalur, "uji.pdf");
            await window.brinadental.dokumen.tutup(r.id);
            return { pdf: Array.from(r.pdf), halaman: r.halaman };
          },
          [`/dokumen/pembayaran/${keduaPemeriksaanId}?ukuran=${u}`],
        );
        const buf = Buffer.from(hasil.pdf);
        await writeFile(path.join(folderDok, `kuitansi-${u}.pdf`), buf);
        const m = /\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/.exec(buf.toString("latin1"));
        assert(m && Math.abs(Number(m[1]) - lebarPt[u]) < 1.5, `kuitansi ${u}: lebar ${m?.[1]}`);
        assert(hasil.halaman === 1, `kuitansi ${u}: ${hasil.halaman} halaman`);
        if (u === "58" || u === "80")
          assert(Number(m[2]) > 140 && Number(m[2]) < 700, `kuitansi ${u}: tinggi ${m[2]} pt tidak mengikuti isi`);
      }

      const [bayarSesudah] = await sql(
        app,
        "SELECT nominal::text, revisi, diubah_at FROM pembayaran WHERE pemeriksaan_id = $1",
        [keduaPemeriksaanId],
      );
      assert(JSON.stringify(bayarSesudah) === JSON.stringify(bayarSebelum), "pembayaran berubah karena dicetak");
      const [{ n: nCetak }] = await sql(
        app,
        "SELECT count(*)::int AS n FROM audit_log WHERE aksi = 'dokumen.cetak' AND ringkasan->>'jenis' = 'pembayaran'",
      );
      assert(nCetak >= 1, "cetak kuitansi tidak diaudit");
    } finally {
      await page.evaluate(() =>
        window.brinadental.printer.simpan({ perangkat: null, ukuran: "80", salinan: 1, otomatis: false }),
      );
      await app.evaluate(({ webContents }) => {
        Object.getPrototypeOf(webContents.getAllWebContents()[0]).print = globalThis.__cetakAsli;
      });
    }

    const ditolak = await page.evaluate(() =>
      window.brinadental.dokumen.buat("/dashboard", "x.pdf").then(
        () => false,
        () => true,
      ),
    );
    assert(ditolak, "jalur selain dokumen tidak ditolak");

    await page.goto(`${origin}/dokumen/rekam-medis/${pemeriksaanId}`);
    await page.locator('[data-dokumen-status="DRAF"]').waitFor();
    await page.getByText("Draf — belum disahkan").waitFor();
    await page.goto(`${origin}/dokumen/rekam-medis/${keduaPemeriksaanId}?versi=1`);
    await page.locator('[data-dokumen-status="DIGANTIKAN"]').waitFor();
    await page.goto(`${origin}/dokumen/rekam-medis/${keduaPemeriksaanId}`);
    await page.locator('[data-dokumen-status="FINAL"]').waitFor();
    await page.getByText(/Disahkan secara elektronik di BrinaDental ERM/).waitFor();
    await page.goto(`${origin}/dashboard`);
  });

  await step("ekspor: CSV riwayat, data pasien dengan konfirmasi, dan satu pasien tanpa draf (E1–E3)", async () => {
    const folder = await mkdtemp(path.join(os.tmpdir(), "bd-e2e-ekspor-"));
    const pasang = (f) =>
      app.evaluate(({ dialog }, f) => {
        globalThis.__bdNamaAwal = null;
        dialog.showSaveDialog = async (...a) => {
          globalThis.__bdNamaAwal = (a.at(-1) ?? {}).defaultPath ?? null;
          return { canceled: false, filePath: f };
        };
      }, f);
    const jumlahSiap = () =>
      page.waitForFunction(() => {
        const el = document.querySelector("[data-jumlah-ekspor]");
        return el && !/Menghitung/.test(el.textContent ?? "");
      });
    const baca = async (f) => {
      const isi = await readFile(f, "utf8");
      assert(isi.startsWith("\uFEFF"), "CSV tanpa BOM UTF-8");
      assert(isi.endsWith("\r\n"), "CSV tidak diakhiri CRLF");
      return isi.slice(1).split("\r\n").filter(Boolean);
    };

    // Riwayat: dataset tindakan, mengikuti filter daftar.
    await page.goto(`${origin}/riwayat`);
    await page.getByRole("button", { name: "Ekspor", exact: true }).click();
    const dialog = page.locator("[data-dialog-ekspor]");
    await dialog.waitFor();
    await jumlahSiap();
    await page.screenshot({ path: path.join(evidence, "ekspor-dialog.png") });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(evidence, "ekspor-dialog-gelap.png") });
    await page.emulateMedia({ colorScheme: null });
    await dialog.getByRole("radio", { name: /^Tindakan/ }).click();
    await jumlahSiap();
    assert(!(await dialog.locator("[data-konfirmasi-sensitif]").count()), "konfirmasi diminta tanpa kolom sensitif");
    assert(await dialog.getByRole("radio", { name: /^Excel/ }).isChecked(), "format bawaan bukan Excel");
    const fTindakan = path.join(folder, "tindakan.xlsx");
    await pasang(fTindakan);
    await dialog.getByRole("button", { name: /Simpan sebagai/ }).click();
    await page.getByText("Excel tersimpan").first().waitFor();
    const xlsx = await readFile(fTindakan);
    assert(xlsx.subarray(0, 2).toString() === "PK" && xlsx.length > 2000, "berkas Excel tidak valid");
    const namaAwal = await app.evaluate(() => globalThis.__bdNamaAwal);
    assert(/Riwayat-Tindakan_\d{4}-\d{2}-\d{2}\.xlsx$/.test(namaAwal ?? ""), `nama berkas bawaan: ${namaAwal}`);

    // Data pasien dengan kolom sensitif lintas pasien wajib dikonfirmasi; tidak ada kata sandi ulang.
    await page.goto(`${origin}/pasien`);
    await page.getByRole("button", { name: "Ekspor", exact: true }).click();
    await dialog.waitFor();
    await jumlahSiap();
    await dialog.getByRole("radio", { name: /^CSV/ }).click();
    await dialog.getByRole("checkbox", { name: /^Kontak/ }).check();
    const konfirmasi = dialog.locator("[data-konfirmasi-sensitif] input[type=checkbox]");
    await konfirmasi.waitFor();
    assert(!(await dialog.getByLabel(/Kata sandi/).count()), "ekspor masih meminta kata sandi");
    const simpan = dialog.getByRole("button", { name: /Simpan sebagai/ });
    assert(await simpan.isDisabled(), "ekspor sensitif dapat disimpan tanpa konfirmasi");
    const fPasien = path.join(folder, "pasien.csv");
    await pasang(fPasien);
    await konfirmasi.check();
    await simpan.click();
    await page.getByText("CSV tersimpan").first().waitFor();
    const pasien = await baca(fPasien);
    assert(pasien[0].split(";").includes("Kontak"), `kolom Kontak tidak ada: ${pasien[0]}`);
    assert(!pasien[0].split(";").includes("NIK"), "NIK ikut tanpa dipilih");

    // Satu pasien dari Detail Pasien: kolom klinis tanpa konfirmasi tambahan, draf tidak ikut.
    const [{ pasien_id: idPasien }] = await sql(app, "SELECT pasien_id FROM pemeriksaan WHERE id = $1", [
      keduaPemeriksaanId,
    ]);
    await page.goto(`${origin}/pasien/${idPasien}`);
    await page.getByRole("button", { name: "Dokumen" }).click();
    await page.getByRole("menuitem", { name: /^Ekspor riwayat/ }).click();
    await dialog.waitFor();
    await jumlahSiap();
    await dialog.getByRole("radio", { name: /^CSV/ }).click();
    await dialog.getByRole("checkbox", { name: /^Subjektif/ }).check();
    assert(!(await dialog.locator("[data-konfirmasi-sensitif]").count()), "konfirmasi diminta untuk satu pasien");
    const fSatu = path.join(folder, "satu.csv");
    await pasang(fSatu);
    await dialog.getByRole("button", { name: /Simpan sebagai/ }).click();
    await page.getByText("CSV tersimpan").first().waitFor();
    const satu = await baca(fSatu);
    const [{ n }] = await sql(
      app,
      "SELECT count(*)::int AS n FROM pemeriksaan WHERE pasien_id = $1 AND status IN ('FINAL', 'BATAL')",
      [idPasien],
    );
    assert(satu.length - 1 === n, `baris CSV ${satu.length - 1}, kunjungan final/batal ${n}`);
    const namaSatu = await app.evaluate(() => globalThis.__bdNamaAwal);
    assert(/Riwayat-Kunjungan_[A-Za-z0-9-]+_\d{4}-\d{2}-\d{2}\.csv$/.test(namaSatu ?? ""), `nama berkas: ${namaSatu}`);

    const log = await sql(
      app,
      "SELECT aksi, ringkasan FROM audit_log WHERE aksi IN ('ekspor.csv', 'ekspor.xlsx') ORDER BY seq",
    );
    const urutan = log.map((r) => r.aksi).join(",");
    assert(urutan === "ekspor.xlsx,ekspor.csv,ekspor.csv", `audit ekspor ${urutan}`);
    const namaPasien = (await sql(app, "SELECT nama FROM pasien")).map((r) => r.nama);
    for (const r of log) {
      assert(/^[0-9a-f]{64}$/.test(r.ringkasan.sha256 ?? ""), "audit tanpa SHA-256");
      const t = JSON.stringify(r.ringkasan);
      assert(!namaPasien.some((x) => t.includes(x)), "audit ekspor memuat nama pasien");
    }
    const gagal = await sql(app, "SELECT count(*)::int AS n FROM audit_log WHERE aksi = 'ekspor.autentikasi_gagal'");
    assert(gagal[0].n === 0, "ekspor masih memverifikasi kata sandi");
    await rm(folder, { recursive: true, force: true });
    await page.goto(`${origin}/dashboard`);
  });

  await step("laporan periode: rentang tanggal di filter dan PDF laporan lanskap (E4–E5)", async () => {
    const folder = await mkdtemp(path.join(os.tmpdir(), "bd-e2e-laporan-"));
    const kunci = (d) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    const hari = kunci(new Date());
    const awal = kunci(new Date(Date.now() - 400 * 86_400_000));
    const tampil = (iso) => iso.split("-").reverse().join("/");

    // Rentang bebas: memilih "Pilih tanggal" baru memunculkan kolom tanggal, daftar berubah setelah tanggal diisi.
    await page.goto(`${origin}/riwayat`);
    await page.getByRole("combobox", { name: "Periode" }).click();
    await page.getByRole("option", { name: "Pilih tanggal" }).click();
    const rentang = page.locator("[data-rentang-tanggal]");
    await rentang.waitFor();
    assert(!/periode=/.test(page.url()), "periode rentang tanpa tanggal masuk ke URL");
    await page.getByLabel("Dari tanggal").fill(tampil(awal));
    await page.getByLabel("Dari tanggal").press("Enter");
    await page.waitForURL(new RegExp(`periode=rentang&dari=${awal}`));
    await page.getByLabel("Sampai tanggal").fill(tampil(hari));
    await page.getByLabel("Sampai tanggal").press("Enter");
    await page.waitForURL(new RegExp(`sampai=${hari}`));
    await page.locator("[data-riwayat]").first().waitFor();
    await page.screenshot({ path: path.join(evidence, "riwayat-rentang.png") });
    // Rentang di masa depan mengosongkan daftar; keterangan ekspor menyebut rentangnya.
    await page.goto(`${origin}/riwayat?periode=rentang&dari=2099-01-01&sampai=2099-01-31`);
    await page.getByText("Tidak ada riwayat yang cocok").waitFor();
    await page.goto(`${origin}/rekam-medis?periode=bulanIni`);
    await page.getByRole("combobox", { name: "Periode" }).getByText("Bulan ini").waitFor();

    // Laporan PDF dari dialog Ekspor, mengikuti rentang daftar.
    await page.goto(`${origin}/riwayat?periode=rentang&dari=${awal}&sampai=${hari}`);
    await page.getByRole("button", { name: "Ekspor", exact: true }).click();
    const dialog = page.locator("[data-dialog-ekspor]");
    await dialog.waitFor();
    await dialog.getByText(new RegExp(`Mengikuti filter daftar: .*${Number(hari.slice(8))}`)).waitFor();
    await page.waitForFunction(() => {
      const el = document.querySelector("[data-jumlah-ekspor]");
      return el && !/Menghitung/.test(el.textContent ?? "");
    });
    await dialog.getByRole("radio", { name: /^PDF laporan/ }).click();
    await page.screenshot({ path: path.join(evidence, "ekspor-dialog-pdf.png") });
    await dialog.getByRole("button", { name: "Buka pratinjau" }).click();
    await page.waitForURL(/\/cetak\?jenis=laporan&id=/);
    await page.locator('[data-pratinjau-dokumen="siap"]').waitFor({ timeout: 60_000 });
    await page.locator('canvas[data-halaman="1"][data-siap="1"]').waitFor({ timeout: 30_000 });
    await page.getByRole("heading", { name: "Laporan Kunjungan" }).waitFor();
    const tangkap = await app.evaluate(async ({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.isVisible());
      return (await w.webContents.capturePage()).toPNG().toString("base64");
    });
    await writeFile(path.join(evidence, "laporan-pratinjau.png"), Buffer.from(tangkap, "base64"));

    const fPdf = path.join(folder, "laporan.pdf");
    await app.evaluate(({ dialog }, f) => {
      globalThis.__bdNamaAwal = null;
      dialog.showSaveDialog = async (...a) => {
        globalThis.__bdNamaAwal = (a.at(-1) ?? {}).defaultPath ?? null;
        return { canceled: false, filePath: f };
      };
    }, fPdf);
    await page.getByRole("button", { name: "Simpan PDF" }).click();
    await page.getByText("PDF tersimpan").first().waitFor();
    const pdf = await readFile(fPdf);
    assert(pdf.subarray(0, 5).toString() === "%PDF-", "laporan bukan PDF");
    const kotak = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf.toString("latin1"));
    assert(kotak && Number(kotak[1]) > Number(kotak[2]), `laporan bukan lanskap: ${kotak?.[0]}`);
    const namaAwal = await app.evaluate(() => globalThis.__bdNamaAwal);
    assert((namaAwal ?? "").endsWith(`Laporan-Kunjungan_${awal}_${hari}.pdf`), `nama berkas laporan: ${namaAwal}`);

    const log = await sql(
      app,
      "SELECT aksi, ringkasan FROM audit_log WHERE aksi IN ('ekspor.pratinjau', 'ekspor.pdf') ORDER BY seq",
    );
    assert(
      log.map((r) => r.aksi).join(",") === "ekspor.pratinjau,ekspor.pdf",
      `audit laporan ${log.map((r) => r.aksi)}`,
    );
    const r = log.at(-1).ringkasan;
    assert(
      r.format === "pdf" && r.rentang?.dari === awal && r.rentang?.sampai === hari && r.baris > 0,
      JSON.stringify(r),
    );
    const namaPasien = (await sql(app, "SELECT nama FROM pasien")).map((x) => x.nama);
    assert(!namaPasien.some((x) => JSON.stringify(r).includes(x)), "audit laporan memuat nama pasien");
    await rm(folder, { recursive: true, force: true });
    await page.goto(`${origin}/dashboard`);
  });

  await step("ekspor terpilih dan salinan rekam medis lengkap (E6–E7)", async () => {
    const folder = await mkdtemp(path.join(os.tmpdir(), "bd-e2e-terpilih-"));
    const pasang = (f) =>
      app.evaluate(({ dialog }, f) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: f });
      }, f);

    // Data Pasien: pilih dua baris, bilah muncul, ekspor CSV hanya berisi dua pasien itu.
    await page.goto(`${origin}/pasien?status=semua`);
    const kotak = page.locator("[data-pilih-baris]");
    assert((await kotak.count()) >= 2, "kurang dari dua pasien untuk dipilih");
    await kotak.nth(0).check();
    await kotak.nth(1).check();
    const bilah = page.locator("[data-bilah-pilihan]");
    await bilah.getByText("2 pasien dipilih").waitFor();
    await page.screenshot({ path: path.join(evidence, "pasien-terpilih.png") });
    await bilah.getByRole("button", { name: /Ekspor terpilih \(2\)/ }).click();
    const dialog = page.locator("[data-dialog-ekspor]");
    await dialog.waitFor();
    await page.waitForFunction(() =>
      /^2 pasien/.test(document.querySelector("[data-jumlah-ekspor]")?.textContent ?? ""),
    );
    await dialog.getByRole("radio", { name: /^CSV/ }).click();
    const fCsv = path.join(folder, "terpilih.csv");
    await pasang(fCsv);
    await dialog.getByRole("button", { name: /Simpan sebagai/ }).click();
    await page.getByText("CSV tersimpan").first().waitFor();
    const baris = (await readFile(fCsv, "utf8")).slice(1).split("\r\n").filter(Boolean);
    assert(baris.length === 3, `CSV terpilih ${baris.length - 1} baris`);
    // Batalkan pilihan menyembunyikan bilah.
    await bilah.getByRole("button", { name: "Batalkan pilihan" }).click();
    await bilah.waitFor({ state: "detached" });
    const [log] = await sql(app, "SELECT ringkasan FROM audit_log WHERE aksi = 'ekspor.csv' ORDER BY seq DESC LIMIT 1");
    assert(log.ringkasan.filter?.terpilih === 2, `audit terpilih: ${JSON.stringify(log.ringkasan.filter)}`);

    // Salinan rekam medis lengkap dari menu Dokumen di Detail Pasien.
    const [{ pasien_id: idPasien }] = await sql(
      app,
      "SELECT pasien_id FROM pemeriksaan WHERE status = 'FINAL' GROUP BY pasien_id ORDER BY count(*) DESC LIMIT 1",
    );
    await page.goto(`${origin}/pasien/${idPasien}`);
    await page.getByRole("button", { name: "Dokumen" }).click();
    await page.getByRole("menuitem", { name: /^Salinan rekam medis/ }).click();
    await page.waitForURL(/\/cetak\?jenis=salinan&id=/);
    await page.locator('[data-pratinjau-dokumen="siap"]').waitFor({ timeout: 60_000 });
    await page.locator('canvas[data-halaman="1"][data-siap="1"]').waitFor({ timeout: 30_000 });
    const tangkap = await app.evaluate(async ({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.isVisible());
      return (await w.webContents.capturePage()).toPNG().toString("base64");
    });
    await writeFile(path.join(evidence, "salinan-pratinjau.png"), Buffer.from(tangkap, "base64"));
    const fPdf = path.join(folder, "salinan.pdf");
    await pasang(fPdf);
    await page.getByRole("button", { name: "Simpan PDF" }).click();
    await page.getByText("PDF tersimpan").first().waitFor();
    const pdf = await readFile(fPdf);
    assert(pdf.subarray(0, 5).toString() === "%PDF-", "salinan bukan PDF");
    const [{ n: final }] = await sql(
      app,
      "SELECT count(*)::int AS n FROM pemeriksaan WHERE pasien_id = $1 AND status = 'FINAL'",
      [idPasien],
    );
    const halaman = (pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
    assert(halaman >= 1 + final, `salinan ${halaman} halaman untuk ${final} kunjungan final`);
    const aksi = (
      await sql(
        app,
        "SELECT aksi FROM audit_log WHERE entitas_id = $1 AND ringkasan->>'jenis' = 'salinan' ORDER BY seq",
        [idPasien],
      )
    ).map((r) => r.aksi);
    assert(aksi.join(",") === "dokumen.pratinjau,dokumen.pdf", `audit salinan ${aksi}`);
    await rm(folder, { recursive: true, force: true });
    await page.goto(`${origin}/dashboard`);
  });

  await step("master: tindakan, kondisi gigi, dan impor ICD-10 tanpa mengubah histori", async () => {
    await page.goto(`${origin}/master?tab=tindakan`);
    await page.getByRole("button", { name: "Tambah tindakan" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Nama tindakan\*?$/).fill("Tindakan master E2E (data uji)");
    await dialog.getByRole("radio", { name: "Tidak perlu consent" }).click();
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await page.locator('[data-master-tindakan="Tindakan master E2E (data uji)"]').waitFor();
    await page.getByRole("button", { name: "Ubah Tindakan sintetis C (data uji)" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Aktif dan dapat dipilih").uncheck();
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await page.locator('[data-master-tindakan="Tindakan sintetis C (data uji)"]').getByText("Nonaktif").waitFor();

    const csvTindakan = path.join(os.tmpdir(), `bd-tindakan-${Date.now()}.csv`);
    await writeFile(
      csvTindakan,
      [
        "kode;nama;tarif",
        "SIN.81;Tindakan impor E2E (data uji);150.000",
        "SIN.82;Tindakan master E2E (data uji);",
        ";;",
        ";Tarif rusak E2E (data uji);12,5",
      ].join("\n"),
    );
    await page.getByRole("button", { name: "Impor CSV" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Berkas CSV").setInputFiles(csvTindakan);
    const pratinjauTindakan = dialog.locator("[data-pratinjau-tindakan]");
    await pratinjauTindakan.getByText("1 baru").waitFor();
    await pratinjauTindakan.getByText(/1 diperbarui/).waitFor();
    await pratinjauTindakan.getByText(/Baris 5: Tarif "12,5"/).waitFor();
    await dialog.getByRole("button", { name: "Impor", exact: true }).click();
    const barisImpor = page.locator('[data-master-tindakan="Tindakan impor E2E (data uji)"]');
    await barisImpor.getByText("Perlu consent").waitFor();
    assert((await barisImpor.getByText("SIN.81").count()) === 1, "kode tindakan hasil impor tidak tampil");
    await page.locator('[data-master-tindakan="Tindakan master E2E (data uji)"]').getByText("SIN.82").waitFor();
    await rm(csvTindakan, { force: true });

    await page.getByRole("tab", { name: "Kondisi gigi" }).click();
    await page.getByRole("button", { name: "Tambah kondisi" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Kode\*?$/).fill("SIN-E2E");
    await dialog.getByLabel(/^Nama kondisi\*?$/).fill("Kondisi E2E (data uji)");
    await dialog.getByLabel(/^Cakupan\*?$/).click();
    await page.getByRole("option", { name: "Seluruh gigi" }).click();
    await dialog.getByLabel(/^Simbol\*?$/).click();
    await page.getByRole("option", { name: "Segitiga" }).click();
    await dialog.getByLabel(/^Warna\*?$/).click();
    await page.getByRole("option", { name: "Biru" }).click();
    await dialog.getByLabel(/^Singkatan\*?$/).fill("E");
    await dialog.getByText("Pratinjau simbol").waitFor();
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await page.locator('[data-master-kondisi="SIN-E2E"]').waitFor();

    const sebelum = await sql(app, "SELECT nama FROM tindakan ORDER BY id");
    await page.getByRole("tab", { name: "Diagnosis" }).click();
    await page.locator("[data-icd-aktif]").getByText("Data sintetis — bukan daftar resmi").waitFor();
    await page.locator("#cari-icd-master").fill("gingiva");
    await page.locator("[data-hasil-icd] li").first().waitFor();
    const csv = path.join(os.tmpdir(), `bd-icd-${Date.now()}.csv`);
    await writeFile(
      csv,
      // Tiga kolom tanpa judul, seperti berkas pengguna yang menyimpan versi di kolom ketiga (A-05).
      'SIN.951,Kondisi impor E2E A (data uji),ICD10_UJI\nSIN.952,"Kondisi impor E2E B, berkoma (data uji)",ICD10_UJI\nSIN.953,Kondisi impor E2E C (data uji),ICD10_UJI\n',
    );
    await page.getByLabel("Berkas CSV").setInputFiles(csv);
    await page.getByLabel(/^Nama sumber\*?$/).fill("Sintetis impor E2E (data uji)");
    await page.getByLabel(/^Versi\*?$/).fill("e2e-1");
    await page.getByRole("button", { name: "Periksa berkas" }).click();
    await page.locator("[data-pratinjau-icd]").getByText("3 kode").waitFor();
    const pilihKolom = page.locator("[data-pilih-kolom-icd]");
    await pilihKolom.getByText("Berkas berisi 3 kolom", { exact: false }).waitFor();
    await page.locator("[data-pratinjau-icd]").getByText("Kondisi impor E2E B, berkoma (data uji)").waitFor();
    await page.screenshot({ path: path.join(evidence, "master-impor-kolom.png") });
    await page.getByRole("button", { name: "Impor sebagai referensi aktif" }).click();
    await page.locator("[data-icd-aktif]").getByText("Sintetis impor E2E (data uji)").waitFor();
    await rm(csv, { force: true });
    const namaImpor = (await sql(app, "SELECT nama FROM icd10 WHERE kode LIKE 'SIN.95%' ORDER BY kode")).map(
      (r) => r.nama,
    );
    assert(
      JSON.stringify(namaImpor) ===
        JSON.stringify([
          "Kondisi impor E2E A (data uji)",
          "Kondisi impor E2E B, berkoma (data uji)",
          "Kondisi impor E2E C (data uji)",
        ]),
      `nama diagnosis terimpor ${JSON.stringify(namaImpor)}`,
    );
    const sumber = await sql(app, "SELECT nama, aktif FROM icd10_sumber ORDER BY id");
    assert(sumber.length === 2 && !sumber[0].aktif && sumber[1].aktif, `sumber ${JSON.stringify(sumber)}`);
    assert(
      JSON.stringify(await sql(app, "SELECT nama FROM tindakan ORDER BY id")) === JSON.stringify(sebelum),
      "histori tindakan berubah",
    );
    await page.screenshot({ path: path.join(evidence, "t8-master.png") });
    await page.goto(`${origin}/riwayat/${keduaPemeriksaanId}`);
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    await page.getByText("SIN.013").waitFor();
    const aksi = (
      await sql(app, "SELECT DISTINCT aksi FROM audit_log WHERE aksi LIKE 'master.%' OR aksi = 'icd10.impor'")
    ).map((r) => r.aksi);
    for (const x of ["master.tindakan_buat", "master.tindakan_ubah", "master.kondisi_buat", "icd10.impor"])
      assert(aksi.includes(x), `aksi ${x} tidak tercatat`);
  });

  const stubDialog = (nilai) =>
    app.evaluate(({ dialog }, v) => {
      dialog.showOpenDialog = async () => ({ canceled: !v, filePaths: v ? [v] : [] });
    }, nilai);
  const folderBackup = path.join(dirA, "..", `bd-e2e-backup-${Date.now()}`);

  // Dipakai skenario berikutnya; diisi di luar langkah backup agar kegagalan backup tidak ikut menjatuhkan mereka.
  keduaIdGlobal = keduaPemeriksaanId;

  await step("backup: manual terenkripsi ke folder pilihan dengan peringatan drive sama", async () => {
    await page.goto(`${origin}/pengaturan?bagian=backup`);
    await page.locator("[data-status-backup]").waitFor();
    await stubDialog(folderBackup);
    await page.getByRole("button", { name: "Pilih folder" }).click();
    await page.locator("[data-lokasi-backup]").getByText(folderBackup).waitFor();
    await page.getByText("Backup berada di drive yang sama dengan data").waitFor();
    await page.getByRole("button", { name: "Simpan pengaturan backup" }).click();
    await page.getByText("Pengaturan backup disimpan").waitFor();
    await page.getByRole("button", { name: "Cadangkan sekarang" }).click();
    await page.getByText(/^Backup tersimpan: BrinaDental-manual-/).waitFor({ timeout: 60_000 });
    await page.locator('[data-riwayat-backup="BERHASIL"]').first().waitFor();
    // Backup harian otomatis boleh ikut tertulis ke folder yang sama bila jadwalnya kebetulan jatuh saat ini.
    const berkas = (await readdir(folderBackup)).filter((f) => /^BrinaDental-manual-.*\.bdbak$/.test(f));
    assert(berkas.length === 1, `berkas backup ${berkas.join(", ")}`);
    berkasBackupA = path.join(folderBackup, berkas[0]);
    const isi = await readFile(berkasBackupA);
    assert(!isi.includes(Buffer.from("Rina Sintetis Uji")), "nama pasien terbaca di berkas backup");
    [isiBackupA] = await sql(
      app,
      `SELECT (SELECT count(*)::int FROM pasien) AS pasien, (SELECT count(*)::int FROM pemeriksaan) AS pemeriksaan,
              (SELECT count(*)::int FROM consent WHERE tanda_tangan_png IS NOT NULL) AS ttd,
              (SELECT count(*)::int FROM pembayaran) AS pembayaran`,
    );
    const [r] = await sql(
      app,
      "SELECT status::text, lokasi FROM backup_riwayat WHERE jenis = 'MANUAL' ORDER BY selesai_at DESC LIMIT 1",
    );
    assert(r.status === "BERHASIL" && r.lokasi === berkasBackupA, `riwayat ${JSON.stringify(r)}`);
    await page.screenshot({ path: path.join(evidence, "t9-backup.png") });
  });

  await step("restore: berkas rusak ditolak tanpa menyentuh data aktif", async () => {
    const rusak = path.join(folderBackup, "rusak.bdbak");
    const isi = await readFile(berkasBackupA);
    await writeFile(rusak, isi.subarray(0, isi.length - 4096));
    await stubDialog(rusak);
    const panel = page.locator("[data-panel-restore]");
    await panel.getByRole("button", { name: "Pilih berkas backup" }).click();
    await panel.locator("[data-berkas-restore]").getByText("rusak.bdbak").waitFor();
    await panel.getByRole("button", { name: "Periksa backup" }).click();
    await panel.getByText("Berkas backup rusak atau tidak lengkap.").waitFor({ timeout: 60_000 });
    const [{ n }] = await sql(app, "SELECT count(*)::int AS n FROM pasien");
    assert(n === isiBackupA.pasien, "data aktif berubah");
    const dbs = await sql(app, "SELECT datname FROM pg_database WHERE datname = 'brinadental_restore'");
    assert(dbs.length === 0, "database pemulihan sementara tertinggal");
    await rm(rusak, { force: true });
  });

  await step("audit: daftar terfilter dan verifikasi rantai utuh (AC-26)", async () => {
    await page.goto(`${origin}/pengaturan/audit?kategori=backup`);
    await page.locator('[data-audit="backup.berhasil"]').first().waitFor();
    const aksi = await page
      .locator("tbody tr[data-audit]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-audit")));
    assert(
      aksi.every((a) => /^(backup|restore|audit)\./.test(a)),
      `filter kategori ${aksi.join(", ")}`,
    );
    await page.getByRole("button", { name: "Periksa keutuhan" }).click();
    await page.getByText("Catatan audit utuh").waitFor({ timeout: 30_000 });
    await page.screenshot({ path: path.join(evidence, "t9-audit.png") });
  });

  if (!OFFLINE)
    await step("satusehat: konfigurasi sandbox, tes koneksi, kirim, dan status per pemeriksaan (T11)", async () => {
      await page.goto(`${origin}/riwayat/${keduaIdGlobal}`);
      await page.locator('[data-status-satusehat="BELUM_DIKONFIGURASI"]').waitFor();
      const [ps] = await sql(
        app,
        "SELECT ps.id, ps.nik FROM pemeriksaan p JOIN pasien ps ON ps.id = p.pasien_id WHERE p.id = $1",
        [keduaIdGlobal],
      );
      let nik = ps.nik;
      if (!nik) {
        nik = "9900000000011101";
        await sql(app, "UPDATE pasien SET nik = $1 WHERE id = $2", [nik, ps.id]);
      }
      pasienFhir[nik] = "P-E2E-0001";
      await page.goto(`${origin}/pengaturan?bagian=satusehat`);
      const panel = page.locator('[data-panel-satusehat="belum"]');
      await panel.waitFor();
      await page.getByLabel(/^Organization ID/).fill("ORG-UJI-1");
      await page.getByLabel(/^Location ID/).fill("LOK-UJI-1");
      await page.getByLabel(/^IHS number dokter/).fill("PRAK-UJI-1");
      await page.getByLabel(/^Client ID/).fill("klien-uji");
      await page.getByLabel(/^Client secret/).fill(rahasia.satusehat);
      await page.getByRole("button", { name: "Simpan konfigurasi" }).click();
      await page.locator('[data-panel-satusehat="terkonfigurasi"]').waitFor();
      await page.getByRole("button", { name: "Tes koneksi" }).click();
      await page.locator('[data-hasil-uji-satusehat="ok"]').waitFor({ timeout: 30_000 });
      await page.getByRole("button", { name: "Kirim sekarang" }).click();
      await page
        .locator("[data-antrean-satusehat]")
        .getByText(/[1-9]d* terkirim/)
        .waitFor({ timeout: 60_000 });
      await page.screenshot({ path: path.join(evidence, "t11-pengaturan.png") });
      const enc = [...fhir.simpanan.Encounter.values()].filter((e) => e.identifier[0].value === keduaIdGlobal);
      assert(enc.length === 1 && enc[0].status === "finished", `encounter ${enc.length} ${enc[0]?.status}`);
      assert(enc[0].subject.reference === "Patient/P-E2E-0001", "IHS pasien tidak dipakai");
      await page.goto(`${origin}/riwayat/${keduaIdGlobal}`);
      const status = page.locator("[data-status-satusehat]");
      await status.waitFor();
      const st = await status.getAttribute("data-status-satusehat");
      assert(st === "BERHASIL" || st === "PERLU_TINJAUAN", `status ${st}`);
      if (st === "PERLU_TINJAUAN") {
        await status.getByText("kamus data uji", { exact: false }).first().waitFor();
        const posts = fhir.permintaan.filter((r) => r.metode === "POST" && r.jalur.endsWith("/Encounter")).length;
        await status.getByRole("button", { name: "Kirim ulang" }).click();
        await page.getByText("Pengiriman ulang diproses").waitFor({ timeout: 30_000 });
        const sesudah = fhir.permintaan.filter((r) => r.metode === "POST" && r.jalur.endsWith("/Encounter")).length;
        assert(sesudah === posts, "kirim ulang membuat Encounter baru");
      }
      await page.screenshot({ path: path.join(evidence, "t11-status.png") });
      const audit = await sql(app, "SELECT ringkasan::text AS r FROM audit_log WHERE aksi LIKE 'satusehat.%'");
      assert(audit.length >= 3, `audit satusehat ${audit.length}`);
      assert(!audit.some((x) => x.r.includes(rahasia.satusehat)), "client secret masuk audit");
      const [cfg] = await sql(app, "SELECT client_secret_terenkripsi AS s FROM satusehat_config");
      assert(!cfg.s.includes(rahasia.satusehat), "client secret tersimpan polos");
    });

  // T12/AC-25: semua halaman utama, termasuk halaman dengan data, pada setiap ukuran dan skala.
  // Jika skenario sebelumnya gagal, data contoh tidak ada. Rute tetap diuji (dan gagal tercatat) agar ringkasan hasil
  // tetap tercetak, bukan skrip berhenti dengan TypeError.
  const [contoh = { id: "tidak-tersedia", pasien_id: "tidak-tersedia" }] = keduaIdGlobal
    ? await sql(app, "SELECT id, pasien_id FROM pemeriksaan WHERE id = $1", [keduaIdGlobal])
    : [];
  const RUTE_TATA_LETAK = [
    "/dashboard",
    "/pasien",
    "/pasien/baru",
    `/pasien/${contoh.pasien_id}`,
    `/pasien/${contoh.pasien_id}/ubah`,
    "/rekam-medis",
    "/rekam-medis/baru",
    `/rekam-medis/${contoh.id}`,
    "/riwayat",
    `/riwayat/${contoh.id}`,
    "/master",
    "/master?tab=kondisi",
    "/master?tab=icd10",
    ...["profil", "tampilan", "keamanan", "printer", "backup", "database", "audit", "satusehat", "tentang"].map(
      (b) => `/pengaturan?bagian=${b}`,
    ),
    "/pengaturan/audit",
    "/dev/komponen",
  ];
  const keluarLayar = [];
  for (const size of SIZES) {
    await step(`tata letak ${size.label} (${size.w}×${size.h} logis)`, async () => {
      // Jendela dicari dari URL halaman uji, bukan jendela terlihat pertama (bisa jendela lain).
      const aturUkuran = () =>
        app.evaluate(
          async ({ BrowserWindow }, { s, asal }) => {
            // Windows menerapkan unmaximize dan setContentSize secara asinkron. Tanpa menunggu, ukuran bisa tertahan
            // di area kerja (1536×816 pada skala 125%) dan tata letak diuji di ukuran yang salah.
            const tunggu = (cek) =>
              new Promise((resolve) => {
                const mulai = Date.now();
                const tick = () => (cek() || Date.now() - mulai > 3000 ? resolve() : setTimeout(tick, 50));
                tick();
              });
            const w = BrowserWindow.getAllWindows().find(
              (x) => !x.isDestroyed() && x.webContents.getURL().startsWith(asal),
            );
            if (w.isKiosk()) w.setKiosk(false);
            if (w.isFullScreen()) w.setFullScreen(false);
            if (w.isMaximized()) {
              w.unmaximize();
              await tunggu(() => !w.isMaximized());
            }
            w.setMinimumSize(400, 300);
            w.setContentSize(s.w, s.h);
            await tunggu(() => {
              const [cw, ch] = w.getContentSize();
              return Math.abs(cw - s.w) <= 2 && Math.abs(ch - s.h) <= 2;
            });
          },
          { s: size, asal: origin },
        );
      await aturUkuran();
      const ukuranPas = (timeout) =>
        page.waitForFunction(
          (s) => Math.abs(window.innerWidth - s.w) <= 2 && Math.abs(window.innerHeight - s.h) <= 2,
          size,
          { timeout },
        );
      for (const route of RUTE_TATA_LETAK) {
        await page.goto(`${origin}${route}`);
        await page.locator("main h1").first().waitFor();
        // Jendela uji tampil di desktop dan bisa dimaksimalkan dari luar aplikasi (Windows, klik pengguna). Ukuran
        // diterapkan ulang sekali sebelum dinyatakan gagal.
        await ukuranPas(5_000)
          .catch(async () => {
            await aturUkuran();
            await ukuranPas(5_000);
          })
          .catch(async () => {
            const ukuran = await page.evaluate(() => `${window.innerWidth}×${window.innerHeight}`);
            throw new Error(`${route}: ukuran jendela ${ukuran}, diharapkan ${size.w}×${size.h}`);
          });
        const m = await page.evaluate(() => {
          const vis = (sel) => {
            const r = document.querySelector(sel)?.getBoundingClientRect();
            return (
              !!r &&
              r.width > 0 &&
              r.top >= 0 &&
              r.bottom <= window.innerHeight + 0.5 &&
              r.right <= window.innerWidth + 0.5
            );
          };
          // Elemen terlihat yang melewati tepi kanan jendela tanpa wadah gulir/klip yang menahannya.
          const lewat = [];
          for (const el of document.querySelectorAll("main *")) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0 || r.right <= window.innerWidth + 1) continue;
            if (getComputedStyle(el).visibility === "hidden") continue;
            let tertahan = false;
            for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
              const ox = getComputedStyle(a).overflowX;
              if (ox !== "visible" && a.getBoundingClientRect().right <= window.innerWidth + 1) {
                tertahan = true;
                break;
              }
            }
            if (!tertahan) lewat.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]}`);
          }
          return {
            hScroll: document.documentElement.scrollWidth > window.innerWidth,
            ok: vis("footer[role=status]") && vis("header") && vis("main h1"),
            lewat: lewat.slice(0, 3),
          };
        });
        assert(!m.hScroll, `${route}: scroll horizontal global`);
        assert(m.ok, `${route}: elemen utama terpotong`);
        if (m.lewat.length) keluarLayar.push(`${size.label} ${route}: ${m.lewat.join(", ")}`);
      }
      await page.goto(`${origin}/pengaturan`);
      await page.screenshot({ path: path.join(evidence, `t2-${size.label}.png`) });
      await page.goto(`${origin}/rekam-medis/${contoh.id}`);
      await page.locator("main h1").first().waitFor();
      await page.screenshot({ path: path.join(evidence, `t12-workspace-${size.label}.png`) });
    });
  }
  await step(`tata letak: tidak ada elemen keluar jendela pada ${RUTE_TATA_LETAK.length} halaman`, async () => {
    assert(keluarLayar.length === 0, keluarLayar.slice(0, 6).join(" | "));
  });

  await step("keyboard: Tab mencapai kontrol dengan cincin fokus dan nama yang dapat dibaca (AC-25)", async () => {
    const masalah = [];
    let total = 0;
    for (const route of [
      "/dashboard",
      "/pasien/baru",
      `/rekam-medis/${contoh.id}`,
      `/riwayat/${contoh.id}`,
      "/master",
      "/pengaturan?bagian=backup",
    ]) {
      await page.goto(`${origin}${route}`);
      await page.locator("main h1").first().waitFor();
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
      const dilihat = new Set();
      for (let i = 0; i < 80; i++) {
        await page.keyboard.press("Tab");
        const f = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          const cincin =
            (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) ||
            cs.boxShadow !== "none" ||
            !!el.querySelector(".focus-ring-target") ||
            (el.parentElement &&
              getComputedStyle(el.parentElement).outlineStyle !== "none" &&
              parseFloat(getComputedStyle(el.parentElement).outlineWidth) > 0);
          const label = el.getAttribute("aria-labelledby")
            ? document.getElementById(el.getAttribute("aria-labelledby").split(" ")[0])?.textContent
            : null;
          const nama = (
            el.getAttribute("aria-label") ||
            label ||
            (el.labels?.[0]?.textContent ?? "") ||
            el.textContent ||
            el.getAttribute("title") ||
            el.getAttribute("placeholder") ||
            ""
          ).trim();
          return {
            kunci: `${el.tagName}|${el.id}|${nama.slice(0, 40)}|${Math.round(r.top + window.scrollY)}|${Math.round(r.left)}`,
            ket: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} "${nama.slice(0, 30)}"`,
            cincin,
            nama: nama.length > 0,
            terlihat: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight,
          };
        });
        if (!f || dilihat.has(f.kunci)) break;
        dilihat.add(f.kunci);
        total++;
        if (!f.cincin) masalah.push(`${route} ${f.ket}: tanpa cincin fokus`);
        if (!f.nama) masalah.push(`${route} ${f.ket}: tanpa nama`);
        if (!f.terlihat) {
          // Beri waktu gulir otomatis selesai sebelum dianggap di luar layar.
          await page.waitForTimeout(400);
          const posisi = await page.evaluate(() => {
            const r = document.activeElement?.getBoundingClientRect();
            return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), h: window.innerHeight } : null;
          });
          if (!posisi || posisi.bottom <= 0 || posisi.top >= posisi.h)
            masalah.push(`${route} ${f.ket}: fokus di luar layar ${JSON.stringify(posisi)}`);
        }
      }
    }
    console.log(`  info  ${total} kontrol dicapai dengan Tab`);
    assert(total > 40, `hanya ${total} kontrol dapat dicapai dengan Tab`);
    assert(masalah.length === 0, masalah.slice(0, 8).join(" | "));
  });

  await step("pembaca layar: kontrol, gambar, dan popup bernama di pohon aksesibilitas (F-19)", async () => {
    // NVDA dan Narrator membaca pohon aksesibilitas yang dihitung Chromium, bukan DOM. Pohon itu dibaca lewat CDP.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Accessibility.enable");
    const INTERAKTIF = new Set([
      "button",
      "link",
      "textbox",
      "searchbox",
      "combobox",
      "checkbox",
      "radio",
      "switch",
      "tab",
      "menuitem",
      "menuitemcheckbox",
      "menuitemradio",
      "option",
      "slider",
      "spinbutton",
    ]);
    const masalah = [];
    let total = 0;
    async function periksaPohon(label) {
      const { nodes } = await cdp.send("Accessibility.getFullAXTree");
      const peran = (n) => n.role?.value ?? "";
      const nama = (n) => String(n.name?.value ?? "").trim();
      const hidup = nodes.filter((n) => !n.ignored);
      for (const n of hidup) {
        const r = peran(n);
        if (INTERAKTIF.has(r)) {
          total++;
          if (!nama(n)) masalah.push(`${label}: ${r} tanpa nama`);
        }
        if ((r === "image" || r === "img") && !nama(n)) masalah.push(`${label}: gambar tanpa teks alternatif`);
        if ((r === "dialog" || r === "alertdialog") && !nama(n)) masalah.push(`${label}: popup tanpa judul`);
      }
      return hidup;
    }
    for (const route of [
      "/dashboard",
      "/pasien",
      "/pasien/baru",
      `/rekam-medis/${contoh.id}`,
      `/riwayat/${contoh.id}`,
      "/riwayat",
      "/master",
      "/pengaturan?bagian=backup",
      "/panduan",
    ]) {
      await page.goto(`${origin}${route}`);
      await page.locator("main h1").first().waitFor();
      await page.waitForTimeout(300);
      const hidup = await periksaPohon(route);
      const peran = new Set(hidup.map((n) => n.role?.value));
      // Popup modal (mis. /pasien/baru) menyembunyikan halaman di belakangnya dari pembaca layar; itu perilaku yang benar.
      // Popup itu sendiri sudah diperiksa harus bernama.
      if (peran.has("dialog") || peran.has("alertdialog")) continue;
      if (!peran.has("main")) masalah.push(`${route}: tanpa landmark main`);
      if (!peran.has("navigation")) masalah.push(`${route}: tanpa landmark navigasi`);
      if (!hidup.some((n) => n.role?.value === "heading" && String(n.name?.value ?? "").trim()))
        masalah.push(`${route}: tanpa judul halaman`);
    }
    // Popup formulir yang sering dipakai.
    await page.goto(`${origin}/master`);
    await page.locator("main h1").first().waitFor();
    await page.getByRole("tab", { name: "Tindakan" }).click();
    await page.getByRole("button", { name: "Tambah tindakan" }).click();
    await page.getByRole("dialog").waitFor();
    await periksaPohon("popup Tambah tindakan");
    await page.keyboard.press("Escape");
    await cdp.detach();
    console.log(`  info  ${total} kontrol interaktif di pohon aksesibilitas`);
    assert(total > 100, `hanya ${total} kontrol interaktif terbaca`);
    assert(masalah.length === 0, [...new Set(masalah)].slice(0, 10).join(" | "));
  });

  await step("reduced motion: tidak ada animasi berjalan saat pengguna meminta gerak dikurangi (AC-25)", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const masalah = [];
    for (const route of ["/dashboard", "/pasien", `/riwayat/${contoh.id}`, `/rekam-medis/${contoh.id}`]) {
      await page.goto(`${origin}${route}`);
      await page.locator("main h1").first().waitFor();
      await page.waitForTimeout(300);
      const aktif = await page.evaluate(() =>
        document
          .getAnimations()
          .filter((a) => a.playState === "running" && Number(a.effect?.getTiming().duration) > 50)
          .map((a) => {
            const t = a.effect?.target;
            return `${a.animationName ?? a.constructor.name} pada ${t?.tagName?.toLowerCase()}.${String(t?.className).split(" ")[0]}`;
          }),
      );
      if (aktif.length) masalah.push(`${route}: ${aktif.slice(0, 3).join(", ")}`);
    }
    await page.emulateMedia({ reducedMotion: null });
    assert(masalah.length === 0, masalah.join(" | "));
  });

  await step("alur sederhana: pasien baru, tindakan, bayar, struk, dan PDF tanpa finalisasi", async () => {
    // Pasien baru lewat popup di Data Pasien, hanya isian wajib.
    await page.goto(`${origin}/pasien`);
    await page.getByRole("button", { name: "Tambah pasien", exact: true }).first().click();
    const dlg = page.getByRole("dialog", { name: "Tambah pasien" });
    await dlg.getByLabel(/Nama lengkap/).fill("Alur Sederhana Sintetis");
    await isiTanggal(dlg, "02/03/1985");
    await dlg.getByRole("button", { name: "Simpan pasien" }).dblclick();
    await page.waitForURL(/\/pasien\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    const [{ n: nPasien }] = await sql(
      app,
      "SELECT count(*)::int AS n FROM pasien WHERE nama = 'Alur Sederhana Sintetis'",
    );
    assert(nPasien === 1, `klik ganda Simpan pasien membuat ${nPasien} pasien`);
    // Kunjungan langsung ke tindakan, tanpa anamnesis, diagnosis, atau odontogram.
    await page.getByRole("link", { name: "Pemeriksaan baru" }).click();
    await page.waitForURL(/\/rekam-medis\/baru\?pasien=/);
    await page.getByRole("button", { name: "Mulai pemeriksaan" }).click();
    await page.waitForURL(/\/rekam-medis\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    const idPeriksa = pathnameOf(page).split("/").pop();
    await page.getByRole("tab", { name: "Tindakan" }).click();
    await page.getByRole("button", { name: "Tambah tindakan manual" }).click();
    const dt = page.getByRole("dialog");
    await dt.getByLabel(/^Nama tindakan\*?$/).fill("Scaling sederhana (data uji)");
    await dt.locator("#consent-tindakan").click();
    await page.getByRole("option", { name: "Tidak perlu" }).click();
    await dt.getByRole("button", { name: "Simpan" }).click();
    await dt.waitFor({ state: "detached" });
    // Tindakan baru tersimpan otomatis ±1,5 detik kemudian; sebelum itu penjaga perubahan memang menahan perpindahan.
    await tunggaTersimpan();
    // Tagihan dan pembayaran tunai.
    const panel = page.locator("[data-pembayaran]");
    await panel.getByRole("button", { name: "Buat tagihan" }).click();
    const editor = page.locator("[data-editor-tagihan]");
    await editor.getByLabel("Tarif Scaling sederhana (data uji)").fill("150000");
    await editor.locator("[data-total]").getByText("Rp150.000").waitFor();
    await editor.getByLabel("Uang diterima").fill("200000");
    await editor.locator("[data-kembalian]").getByText("Rp50.000").waitFor();
    await editor.getByRole("button", { name: "Simpan pembayaran" }).dblclick();
    await panel.locator('[data-status-bayar="LUNAS"]').waitFor();
    const bayar = await sql(
      app,
      `SELECT b.nominal::int, p.status::text AS status FROM pembayaran b JOIN pemeriksaan p ON p.id = b.pemeriksaan_id
        WHERE b.pemeriksaan_id = $1`,
      [idPeriksa],
    );
    assert(
      bayar.length === 1 && bayar[0].nominal === 150000 && bayar[0].status === "DRAF",
      `pembayaran ${JSON.stringify(bayar)}`,
    );
    // Struk dibuka dari tombol di panel pembayaran, dicetak dan disimpan sebagai PDF selagi pemeriksaan masih draf.
    await app.evaluate(({ webContents }) => {
      const proto = Object.getPrototypeOf(webContents.getAllWebContents()[0]);
      globalThis.__cetakAsliSederhana = proto.print;
      globalThis.__cetakSederhana = [];
      proto.print = function (opsi, cb) {
        globalThis.__cetakSederhana.push(opsi);
        cb?.(true, "");
      };
    });
    const berkas = path.join(os.tmpdir(), `bd-e2e-struk-${Date.now()}.pdf`);
    try {
      await panel.getByRole("link", { name: "Lihat & cetak struk" }).click();
      await page.waitForURL(/\/cetak\?/);
      await page.locator('canvas[data-halaman="1"][data-siap="1"]').waitFor({ timeout: 30_000 });
      await page.getByText(/1 halaman Thermal 80 mm/).waitFor();
      await page.getByRole("button", { name: "Cetak", exact: true }).click();
      await page.locator("[data-panel-cetak]").getByRole("button", { name: "Cetak sekarang" }).click();
      await page.getByText("Dokumen dikirim ke printer").first().waitFor();
      const c = await app.evaluate(() => globalThis.__cetakSederhana.at(-1));
      assert(c?.silent === true && c.pageSize?.width === 72000, `cetak struk ${JSON.stringify(c)}`);
      await app.evaluate(({ dialog }, f) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: f });
      }, berkas);
      await page.getByRole("button", { name: "Simpan PDF" }).click();
      await page.getByText("PDF tersimpan").first().waitFor();
      const buf = await readFile(berkas);
      assert(buf.subarray(0, 5).toString() === "%PDF-", "struk PDF bukan PDF");
    } finally {
      await rm(berkas, { force: true });
      await app.evaluate(({ webContents }) => {
        Object.getPrototypeOf(webContents.getAllWebContents()[0]).print = globalThis.__cetakAsliSederhana;
      });
    }
    const [{ status }] = await sql(app, "SELECT status::text AS status FROM pemeriksaan WHERE id = $1", [idPeriksa]);
    assert(status === "DRAF", `status pemeriksaan berubah menjadi ${status} karena struk`);
    const aksi = (
      await sql(app, "SELECT aksi FROM audit_log WHERE entitas_id = $1 AND aksi LIKE 'dokumen.%' ORDER BY seq", [
        idPeriksa,
      ])
    ).map((r) => r.aksi);
    for (const x of ["dokumen.cetak", "dokumen.pdf"]) assert(aksi.includes(x), `${x} struk tidak diaudit`);
  });

  await step("audit mencatat aktivitas sesi dan keamanan", async () => {
    const aksi = (await sql(app, "SELECT DISTINCT aksi FROM audit_log")).map((r) => r.aksi);
    for (const x of [
      "setup.selesai",
      "sesi.mulai",
      "sesi.kunci",
      "sesi.buka",
      "sesi.akhir",
      "login.gagal",
      "sesi.buka_gagal",
      "pemulihan.berhasil",
      "pemulihan.gagal",
      "profil.ubah",
      "keamanan.ubah_idle",
    ]) {
      assert(aksi.includes(x), `aksi ${x} tidak tercatat`);
    }
  });

  console.log(`Boot instalasi A: ${bootA} ms`);

  await step("pemeriksaan: isian terakhir tersimpan sebelum aplikasi dimatikan paksa", async () => {
    await page.goto(`${origin}/rekam-medis/${pemeriksaanId}`);
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    await page.getByLabel("Objektif").fill("Temuan terakhir sebelum mati paksa (sintetis)");
    await tunggaTersimpan();
    app.process().kill();
    await new Promise((r) => setTimeout(r, 1500));
  });
  await app.close().catch(() => {});

  await step("mulai ulang aplikasi mewajibkan login", async () => {
    a = await launch(dirA);
    ({ app, page, origin } = a);
    assert(pathnameOf(page) === "/login", `halaman setelah mulai ulang ${pathnameOf(page)}`);
    await masuk(page, "dokter.uji", rahasia.loginBaru);
    await waitPath(page, "/dashboard");
    const rows = await sql(app, "SELECT count(*)::int AS n FROM sesi WHERE alasan_berakhir = 'aplikasi_dimulai'");
    assert(rows[0].n >= 1, "sesi lama tidak diakhiri saat mulai");
  });

  await step("pemeriksaan: draf dilanjutkan dari daftar setelah aplikasi dimulai ulang (AC-06, AC-13)", async () => {
    await page.goto(`${origin}/rekam-medis?status=DRAF`);
    await page.locator(`a[href="/rekam-medis/${pemeriksaanId}"]`).click();
    await page.waitForURL(new RegExp(`/rekam-medis/${pemeriksaanId}$`));
    await page.getByRole("tab", { name: "Anamnesis" }).click();
    assert(
      (await page.getByLabel("Subjektif").inputValue()).startsWith("Gigi belakang kanan"),
      "subjektif hilang setelah mulai ulang",
    );
    assert(
      (await page.getByLabel("Objektif").inputValue()) === "Temuan terakhir sebelum mati paksa (sintetis)",
      "isian terakhir hilang setelah mati paksa",
    );
    assert((await page.locator("[data-daftar-diagnosis] > li").count()) === 2, "diagnosis hilang setelah mulai ulang");
    await tunggaTersimpan();
  });
  const pgCtl = (args) =>
    execFileSync(path.join(root, "vendor", "pgsql", "bin", "pg_ctl.exe"), args, { stdio: "ignore" });
  const logA = () => readFile(path.join(dirA, "logs", "main.log"), "utf8").catch(() => "");
  await step("database: mati saat aplikasi berjalan lalu pulih otomatis tanpa memuat ulang (AC-18)", async () => {
    const [{ n: sebelum }] = await sql(app, "SELECT count(*)::int AS n FROM pasien");
    const urlSebelum = page.url();
    const panjangLog = (await logA()).length;
    pgCtl(["stop", "-D", path.join(dirA, "pgdata"), "-m", "immediate", "-w"]);
    const batas = Date.now() + 60_000;
    let isi = "";
    while (Date.now() < batas) {
      isi = (await logA()).slice(panjangLog);
      if (isi.includes("database pulih otomatis") || isi.includes("pemulihan otomatis gagal")) break;
      await page.waitForTimeout(500);
    }
    assert(
      isi.includes("database pulih otomatis"),
      `database tidak pulih otomatis:
${isi.slice(-800)}`,
    );
    assert(isi.includes("pg_ctl status kode"), "diagnosis database tidak tercatat di log");
    assert(page.url() === urlSebelum, `halaman dimuat ulang: ${page.url()}`);
    // Layar galat boleh sempat tampil selama database mati, tetapi harus hilang sendiri setelah pulih.
    const tetap = await page
      .getByText("Database lokal tidak terhubung")
      .waitFor({ state: "detached", timeout: 10_000 })
      .then(() => false)
      .catch(() => true);
    assert(!tetap, "layar galat tetap muncul");
    const [{ n: sesudah }] = await sql(app, "SELECT count(*)::int AS n FROM pasien");
    assert(sesudah === sebelum, `pasien ${sebelum} → ${sesudah}`);
  });
  await step("database: gagal dipulihkan otomatis menampilkan layar galat lalu pulih dengan Coba lagi", async () => {
    const [{ n: sebelum }] = await sql(app, "SELECT count(*)::int AS n FROM pasien");
    const data = path.join(dirA, "pgdata");
    const sementara = path.join(dirA, "pgdata-uji");
    pgCtl(["stop", "-D", data, "-m", "immediate", "-w"]);
    // Folder data dipindahkan sementara agar pemulihan otomatis tidak mungkin berhasil.
    const pindah = async (dari, ke) => {
      for (let i = 0; ; i++) {
        try {
          await rename(dari, ke);
          return;
        } catch (err) {
          if (i > 40) throw err;
          await page.waitForTimeout(250);
        }
      }
    };
    await pindah(data, sementara);
    try {
      await page.getByText("Database lokal tidak terhubung").waitFor({ timeout: 60_000 });
      await page.getByText("tidak ada yang direset").waitFor();
      const fokus = await page.evaluate(() => document.activeElement?.tagName ?? "");
      assert(fokus !== "BUTTON", "tombol pada layar galat langsung terfokus");
      await page.screenshot({ path: path.join(evidence, "t9-database-terputus.png") });
    } finally {
      await pindah(sementara, data);
    }
    await page.getByRole("button", { name: "Coba lagi" }).click();
    await page.waitForURL(/\/login$/, { timeout: 120_000 });
    await masuk(page, "dokter.uji", rahasia.loginBaru);
    await waitPath(page, "/dashboard");
    const [{ n: sesudah }] = await sql(app, "SELECT count(*)::int AS n FROM pasien");
    assert(sesudah === sebelum, `pasien ${sebelum} → ${sesudah}`);
  });
  await app.close();
} finally {
  await a.app.close().catch(() => {});
}

await step("instalasi B terpisah: tidak membawa akun A", async () => {
  const b = await launch(dirB);
  try {
    assert(pathnameOf(b.page) === "/setup", `instalasi B membuka ${pathnameOf(b.page)}`);
    const rows = await sql(b.app, "SELECT count(*)::int AS n FROM akun_dokter");
    assert(rows[0].n === 0, "instalasi B sudah memiliki akun");
  } finally {
    await b.app.close();
  }
});

await step("restore: backup instalasi A dipulihkan ke instalasi baru B dengan kata sandi backup (AC-19)", async () => {
  assert(berkasBackupA, "berkas backup A tidak tersedia");
  const b = await launch(dirB);
  try {
    const p = b.page;
    await p.getByRole("link", { name: "Sudah punya backup? Pulihkan data dari backup" }).click();
    await p.waitForURL(/\/setup\/pulihkan$/);
    await b.app.evaluate(({ dialog }, v) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [v] });
    }, berkasBackupA);
    await p.getByRole("button", { name: "Pilih berkas backup" }).click();
    await p.getByRole("button", { name: "Periksa backup" }).click();
    await p.getByText("Masukkan kata sandi backup.").first().waitFor();
    await p.getByLabel("Kata sandi backup").fill("sandi-yang-salah");
    await p.getByRole("button", { name: "Periksa backup" }).click();
    await p.getByText("Kata sandi backup tidak sesuai.").first().waitFor({ timeout: 60_000 });
    await p.getByLabel("Kata sandi backup").fill(rahasia.backup);
    await p.getByRole("button", { name: "Periksa backup" }).click();
    await p.locator("[data-dampak-restore]").waitFor({ timeout: 120_000 });
    const pasienBackup = Number(await p.locator('[data-isi-backup="pasien"]').innerText());
    assert(pasienBackup === isiBackupA.pasien, `pasien di backup ${pasienBackup}`);
    await p.getByLabel("Ketik PULIHKAN untuk mengonfirmasi").fill("PULIHKAN");
    await p.screenshot({ path: path.join(evidence, "t9-restore.png") });
    await p.getByRole("button", { name: "Pulihkan data" }).click();
    await p.waitForURL(/\/login$/, { timeout: 180_000 });
    await masuk(p, "dokter.uji", rahasia.loginBaru);
    await waitPath(p, "/dashboard");
    const [isi] = await sql(
      b.app,
      `SELECT (SELECT count(*)::int FROM pasien) AS pasien, (SELECT count(*)::int FROM pemeriksaan) AS pemeriksaan,
              (SELECT count(*)::int FROM consent WHERE tanda_tangan_png IS NOT NULL) AS ttd,
              (SELECT count(*)::int FROM pembayaran) AS pembayaran`,
    );
    assert(
      JSON.stringify(isi) === JSON.stringify(isiBackupA),
      `isi B ${JSON.stringify(isi)} vs A ${JSON.stringify(isiBackupA)}`,
    );
    assert(isi.ttd >= 2 && isi.pembayaran >= 1, `tanda tangan ${isi.ttd}, pembayaran ${isi.pembayaran}`);
    const aksi = (await sql(b.app, "SELECT aksi FROM audit_log WHERE aksi = 'restore.selesai'")).length;
    assert(aksi === 1, "pemulihan tidak tercatat di audit");
    await p.goto(`${new URL(p.url()).origin}/pengaturan?bagian=audit`);
    await p.getByRole("button", { name: "Periksa keutuhan" }).click();
    await p.getByText("Catatan audit utuh").waitFor({ timeout: 30_000 });
    await p.goto(`${new URL(p.url()).origin}/riwayat/${keduaIdGlobal}`);
    await p.getByRole("tab", { name: "Informed Consent" }).click();
    await p.getByText("Setuju", { exact: false }).first().waitFor();
  } finally {
    await b.app.close();
  }
});

await step("versi aplikasi lebih lama dari data menawarkan pembaruan tanpa mengubah data", async () => {
  const b = await launch(dirB);
  try {
    const palsu = "29991231000000_dari_versi_lebih_baru";
    await sql(
      b.app,
      `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, applied_steps_count)
       VALUES (gen_random_uuid()::text, 'uji', now(), $1, 1)`,
      [palsu],
    );
    const [{ n: sebelum }] = await sql(b.app, "SELECT count(*)::int AS n FROM pasien");
    void b.page.evaluate(() => window.brinadental.retry()).catch(() => {});
    await b.page.getByText("Versi aplikasi lebih lama dari data").waitFor({ timeout: 120_000 });
    const tombol = b.page.getByRole("button", { name: "Periksa pembaruan" });
    await tombol.waitFor();
    assert(
      (await b.page.evaluate(() => document.activeElement?.tagName ?? "")) !== "BUTTON",
      "tombol pada layar versi lama langsung terfokus",
    );
    // Screenshot hanya bukti visual; kadang macet di layar data: pada mesin yang sibuk. Fungsi layar tetap diuji di bawah.
    await b.page
      .screenshot({ path: path.join(evidence, "t10-versi-lama.png"), timeout: 10_000 })
      .catch((err) =>
        console.log(
          `  info  screenshot versi lama dilewati (${b.page.url().slice(0, 40)}): ${err.message.split("\n")[0]}`,
        ),
      );
    await tombol.click();
    // Build pengembangan tidak terhubung ke server pembaruan; build terpasang mengunduh dari GitHub Releases.
    await b.page.getByText("Pembaruan otomatis belum tersedia").waitFor({ timeout: 30_000 });
    await b.page.getByRole("button", { name: "Periksa pembaruan" }).waitFor();
    await sql(b.app, `DELETE FROM "_prisma_migrations" WHERE migration_name = $1`, [palsu]);
    await b.page.getByRole("button", { name: "Coba lagi" }).click();
    await b.page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\//, { timeout: 120_000 });
    const [{ n: sesudah }] = await sql(b.app, "SELECT count(*)::int AS n FROM pasien");
    assert(sesudah === sebelum, `pasien ${sebelum} → ${sesudah}`);
  } finally {
    await b.app.close().catch(() => {});
  }
});

await step("log dan konfigurasi bebas kata sandi, kode, dan token", async () => {
  const bocor = [];
  const terlarang = [
    rahasia.login,
    rahasia.loginBaru,
    rahasia.backup,
    rahasia.satusehat,
    ...rahasia.kode,
    ...rahasia.kode.map((k) => k.replace(/-/g, "")),
  ];
  for (const dir of [dirA, dirB]) {
    for (const sub of ["logs", "config"]) {
      const folder = path.join(dir, sub);
      for (const f of await readdir(folder).catch(() => [])) {
        const isi = await readFile(path.join(folder, f), "utf8").catch(() => "");
        for (const t of terlarang) if (isi.includes(t)) bocor.push(`${sub}/${f}`);
      }
    }
    const pglog = await readFile(path.join(dir, "logs", "postgres.log"), "utf8").catch(() => "");
    assert(
      !/password|kata sandi/i.test(pglog.replace(/password authentication/gi, "")),
      "log PostgreSQL memuat kata sandi",
    );
  }
  assert(bocor.length === 0, `rahasia ditemukan di: ${[...new Set(bocor)].join(", ")}`);
});

await fhir.tutup();
await rm(dirA, { recursive: true, force: true, maxRetries: 5 });
await rm(dirB, { recursive: true, force: true, maxRetries: 5 });

// A-06: setiap halaman aplikasi membawa CSP bernonce dan tidak ada sumber yang diblokir.
if (halamanBerCsp === 0 || pelanggaranCsp.length) {
  failed++;
  const contoh = [...new Set(pelanggaranCsp)].slice(0, 5).join(" | ");
  results.push(
    `  GAGAL keamanan: CSP pada ${halamanBerCsp} halaman, ${pelanggaranCsp.length} pelanggaran${contoh ? ` | ${contoh}` : ""}`,
  );
} else results.push(`  ok    keamanan: CSP bernonce pada ${halamanBerCsp} halaman tanpa pelanggaran`);

console.log(results.join("\n"));
console.log(failed ? `\n${failed} skenario GAGAL` : "\nSemua skenario lulus");
process.exit(failed ? 1 : 0);
