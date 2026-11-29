import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import electronPath from "electron";
import { _electron as electron } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const evidence = path.join(root, "tests", "evidence");
const dataDir = await mkdtemp(path.join(os.tmpdir(), "bd-e2e-"));
await mkdir(evidence, { recursive: true });

const results = [];
let failed = 0;

async function step(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push(`  ok   ${name} (${Date.now() - t0} ms)`);
  } catch (err) {
    failed++;
    results.push(`  GAGAL ${name}: ${err instanceof Error ? err.message.split("\n")[0] : err}`);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

const NAV = [
  ["Dashboard", "Dashboard"],
  ["Data Pasien", "Data Pasien"],
  ["Rekam Medis", "Rekam Medis"],
  ["Riwayat Pemeriksaan", "Riwayat Pemeriksaan"],
  ["Data Master", "Data Master"],
  ["Pengaturan", "Pengaturan"],
];

const SIZES = [
  { label: "1366x768-100", w: 1366, h: 720 },
  { label: "1366x768-125", w: 1093, h: 576 },
  { label: "1366x768-150", w: 911, h: 480 },
  { label: "1920x1080-100", w: 1920, h: 1032 },
];

const t0 = Date.now();
const app = await electron.launch({
  executablePath: electronPath,
  args: ["."],
  cwd: root,
  timeout: 120_000,
  env: { ...process.env, BD_DATA_DIR: dataDir, BD_NEXT_MODE: "standalone", BD_NODE: process.execPath },
});

try {
  const page = await app.firstWindow();
  await page.emulateMedia({ colorScheme: null });
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/dashboard/, { timeout: 120_000 });
  const origin = new URL(page.url()).origin;
  const bootMs = Date.now() - t0;

  await step("boot ke dashboard", async () => {
    await page.getByRole("heading", { level: 1, name: "Dashboard" }).waitFor({ timeout: 10_000 });
  });

  await step("status bar: database terhubung dan versi nyata", async () => {
    await page.getByText("Database terhubung").waitFor({ timeout: 20_000 });
    const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
    await page.getByText(`v${pkg.version}`, { exact: true }).waitFor({ timeout: 5_000 });
  });

  await step("status bar: internet bukan status palsu", async () => {
    const text = await page.locator("footer[role=status]").innerText();
    assert(/Internet: (Online|Offline|memeriksa…)/.test(text), `teks internet tidak dikenali: ${text}`);
  });

  await step("navigasi enam menu sesuai PRD", async () => {
    const labels = await page.locator('nav[aria-label="Navigasi utama"] a').allInnerTexts();
    const utama = labels.filter((l) => l !== "Katalog komponen");
    assert(JSON.stringify(utama) === JSON.stringify(NAV.map((n) => n[0])), `urutan menu: ${utama.join(", ")}`);
    for (const [label, heading] of NAV) {
      await page.locator('nav[aria-label="Navigasi utama"]').getByRole("link", { name: label, exact: true }).click();
      await page.getByRole("heading", { level: 1, name: heading, exact: true }).waitFor({ timeout: 10_000 });
      const current = await page.locator('nav[aria-label="Navigasi utama"] a[aria-current="page"]').innerText();
      assert(current === label, `menu aktif ${current}, harusnya ${label}`);
    }
  });

  await step("judul jendela tetap generik", async () => {
    const title = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
    assert(title === "BrinaDental ERM", `judul jendela: ${title}`);
  });

  await step("sidebar ringkas tersimpan setelah muat ulang", async () => {
    const aside = page.locator("aside");
    await page.getByRole("button", { name: "Ciutkan sidebar" }).click();
    await page.waitForFunction(() => document.querySelector("aside")?.getBoundingClientRect().width === 64);
    await page.reload();
    await page.waitForLoadState("domcontentloaded");
    const w = await aside.evaluate((el) => el.getBoundingClientRect().width);
    assert(w === 64, `lebar sidebar setelah reload ${w}`);
    await page.getByRole("button", { name: "Perluas sidebar" }).click();
    await page.waitForFunction(() => document.querySelector("aside")?.getBoundingClientRect().width === 224);
  });

  await step("tema gelap dan terang berlaku tanpa muat ulang", async () => {
    await page.goto(`${origin}/pengaturan`);
    await page.getByRole("radio", { name: /Gelap/ }).click();
    await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === "rgb(12, 14, 15)");
    const overlay = await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource);
    assert(overlay === "dark", `themeSource ${overlay}`);
    await page.goto(`${origin}/dev/komponen`);
    await page.screenshot({ path: path.join(evidence, "t1-katalog-dark.png"), fullPage: false });
    await page.goto(`${origin}/pengaturan`);
    await page.getByRole("radio", { name: /Terang/ }).click();
    await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === "rgb(244, 247, 247)");
  });

  await step("dialog: fokus masuk dan kembali ke pemicu", async () => {
    await page.goto(`${origin}/dev/komponen`);
    const trigger = page.getByRole("button", { name: "Buka dialog" });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    const inside = await dialog.evaluate((el) => el.contains(document.activeElement));
    assert(inside, "fokus tidak berada di dalam dialog");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    const back = await trigger.evaluate((el) => el === document.activeElement);
    assert(back, "fokus tidak kembali ke tombol pemicu");
  });

  await step("proxy menolak akses tanpa token", async () => {
    const res = await fetch(`${origin}/dashboard`);
    assert(res.status === 403, `status ${res.status}`);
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
          const links = [...document.querySelectorAll('nav[aria-label="Navigasi utama"] a')];
          return {
            hScroll: document.documentElement.scrollWidth > window.innerWidth,
            status: vis("footer[role=status]"),
            title: vis("header"),
            h1: vis("main h1"),
            navAll: links.every((a) => {
              const r = a.getBoundingClientRect();
              return r.bottom <= window.innerHeight;
            }),
          };
        });
        assert(!m.hScroll, `${route}: ada scroll horizontal global`);
        assert(m.status && m.title && m.h1, `${route}: elemen utama terpotong ${JSON.stringify(m)}`);
        if (size.h >= 560) assert(m.navAll, `${route}: menu navigasi terpotong`);
      }
      await page.goto(`${origin}/dev/komponen`);
      await page.screenshot({ path: path.join(evidence, `t1-${size.label}.png`) });
    });
  }

  console.log(`Boot sampai dashboard: ${bootMs} ms`);
} finally {
  await app.close();
  const log = await readFile(path.join(dataDir, "logs", "main.log"), "utf8").catch(() => "");
  await step("penutupan bersih menghentikan PostgreSQL", async () => {
    assert(/\[postgres\] dihentikan \(kode 0\)/.test(log), "log penghentian PostgreSQL tidak ditemukan");
  });
  await rm(dataDir, { recursive: true, force: true, maxRetries: 5 });
}

console.log(results.join("\n"));
console.log(failed ? `\n${failed} skenario GAGAL` : "\nSemua skenario lulus");
process.exit(failed ? 1 : 0);
