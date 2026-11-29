import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import electronPath from "electron";
import pg from "pg";
import { _electron as electron } from "playwright";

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
};

async function step(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push(`  ok    ${name} (${Date.now() - t0} ms)`);
  } catch (err) {
    failed++;
    results.push(`  GAGAL ${name}: ${err instanceof Error ? err.message.split("\n")[0] : err}`);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function launch(dataDir) {
  const t0 = Date.now();
  const app = await electron.launch({
    executablePath: electronPath,
    args: ["."],
    cwd: root,
    timeout: 120_000,
    env: { ...process.env, BD_DATA_DIR: dataDir, BD_NEXT_MODE: "standalone", BD_NODE: process.execPath },
  });
  const page = await app.firstWindow();
  await page.emulateMedia({ colorScheme: null });
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\//, { timeout: 120_000 });
  await page.waitForLoadState("domcontentloaded");
  return { app, page, origin: new URL(page.url()).origin, bootMs: Date.now() - t0 };
}

const pathnameOf = (page) => new URL(page.url()).pathname;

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

const dirA = await mkdtemp(path.join(os.tmpdir(), "bd-e2e-a-"));
const dirB = await mkdtemp(path.join(os.tmpdir(), "bd-e2e-b-"));
let a = await launch(dirA);
const bootA = a.bootMs;

try {
  let { app, page, origin } = a;

  await step("instalasi baru membuka setup", async () => {
    assert(pathnameOf(page) === "/setup", `halaman awal ${pathnameOf(page)}`);
    await page.getByRole("heading", { name: "Profil dokter" }).waitFor();
  });

  await step("setup: validasi langkah menolak isian kosong", async () => {
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByText("Nama lengkap dokter wajib diisi").waitFor();
  });

  await step("setup: tujuh langkah sampai dashboard", async () => {
    await page.getByLabel(/Nama lengkap dan gelar/).fill("drg. Dokter Sintetis");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel(/Nama tempat praktik/).fill("Praktik Gigi Sintetis");
    await page.getByLabel(/Alamat praktik/).fill("Jalan Contoh No. 1");
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByText("Nomor RM pasien pertama").waitFor();
    await page.getByText("RM-000001").waitFor();
    await page.getByRole("button", { name: "Lanjut" }).click();
    await page.getByLabel(/^Username/).fill("dokter.uji");
    await page.locator("#passwordAkun").fill(rahasia.login);
    await page.locator("#konfirmasiAkun").fill(rahasia.login);
    await page.getByRole("button", { name: "Lanjut" }).click();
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
    const title = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
    assert(title === "BrinaDental ERM", `judul jendela: ${title}`);
  });

  await step("sidebar ringkas tersimpan setelah muat ulang", async () => {
    await page.getByRole("button", { name: "Ciutkan sidebar" }).click();
    await page.waitForFunction(() => document.querySelector("aside")?.getBoundingClientRect().width === 64);
    await page.reload();
    const w = await page.locator("aside").evaluate((el) => el.getBoundingClientRect().width);
    assert(w === 64, `lebar sidebar ${w}`);
    await page.getByRole("button", { name: "Perluas sidebar" }).click();
    await page.waitForFunction(() => document.querySelector("aside")?.getBoundingClientRect().width === 224);
  });

  await step("tema gelap dan terang", async () => {
    await page.goto(`${origin}/pengaturan`);
    await page.getByRole("radio", { name: /Gelap/ }).click();
    await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === "rgb(12, 14, 15)");
    await page.screenshot({ path: path.join(evidence, "t2-pengaturan-dark.png") });
    await page.getByRole("radio", { name: /Terang/ }).click();
    await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === "rgb(244, 247, 247)");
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
    assert(await trigger.evaluate((el) => el === document.activeElement), "fokus tidak kembali");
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
    await page.getByText("Kata sandi tidak sesuai.").waitFor();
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
    await page.getByText("Username atau kata sandi tidak sesuai.").waitFor();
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
    await page.getByText("Username atau kata sandi tidak sesuai.").waitFor();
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
    await page.getByText("Username atau kode pemulihan tidak sesuai.").waitFor();
    await sql(app, "UPDATE akun_dokter SET gagal_login = 0, terkunci_sampai = NULL");
    await page.goto(`${origin}/login`);
    await masuk(page, "dokter.uji", rahasia.loginBaru);
    await waitPath(page, "/dashboard");
  });

  for (const size of SIZES) {
    await step(`tata letak ${size.label} (${size.w}×${size.h} logis)`, async () => {
      await app.evaluate(({ BrowserWindow }, s) => {
        const w = BrowserWindow.getAllWindows()[0];
        if (w.isMaximized()) w.unmaximize();
        w.setMinimumSize(400, 300);
        w.setContentSize(s.w, s.h);
      }, size);
      for (const route of ["/dashboard", "/pengaturan", "/dev/komponen"]) {
        await page.goto(`${origin}${route}`);
        await page.waitForFunction(
          (s) => Math.abs(window.innerWidth - s.w) <= 2 && Math.abs(window.innerHeight - s.h) <= 2,
          size,
          { timeout: 5_000 },
        );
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
          return {
            hScroll: document.documentElement.scrollWidth > window.innerWidth,
            ok: vis("footer[role=status]") && vis("header") && vis("main h1"),
          };
        });
        assert(!m.hScroll, `${route}: scroll horizontal global`);
        assert(m.ok, `${route}: elemen utama terpotong`);
      }
      await page.goto(`${origin}/pengaturan`);
      await page.screenshot({ path: path.join(evidence, `t2-${size.label}.png`) });
    });
  }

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
  await app.close();

  await step("mulai ulang aplikasi mewajibkan login", async () => {
    a = await launch(dirA);
    ({ app, page, origin } = a);
    assert(pathnameOf(page) === "/login", `halaman setelah mulai ulang ${pathnameOf(page)}`);
    await masuk(page, "dokter.uji", rahasia.loginBaru);
    await waitPath(page, "/dashboard");
    const rows = await sql(app, "SELECT count(*)::int AS n FROM sesi WHERE alasan_berakhir = 'aplikasi_dimulai'");
    assert(rows[0].n >= 1, "sesi lama tidak diakhiri saat mulai");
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

await step("log dan konfigurasi bebas kata sandi, kode, dan token", async () => {
  const bocor = [];
  const terlarang = [
    rahasia.login,
    rahasia.loginBaru,
    rahasia.backup,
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

await rm(dirA, { recursive: true, force: true, maxRetries: 5 });
await rm(dirB, { recursive: true, force: true, maxRetries: 5 });

console.log(results.join("\n"));
console.log(failed ? `\n${failed} skenario GAGAL` : "\nSemua skenario lulus");
process.exit(failed ? 1 : 0);
