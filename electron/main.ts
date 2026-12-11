import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeTheme,
  powerMonitor,
  safeStorage,
  session,
  shell,
  type IpcMainInvokeEvent,
  type WebContents,
} from "electron";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { autoUpdater, type ProgressInfo } from "electron-updater";
import path from "node:path";
import { Client } from "pg";
import { errorMessage, log } from "./log";
import { paths } from "./paths";
import { errorScreen, pesanScreen, splashScreen } from "./screens";
import { BackupError, hapusBerkasBackup, layananBackup, ruangKosong, type HasilBackup } from "./services/backup";
import type { JenisBackup } from "./services/bdbak";
import { PRINTER_BAWAAN, rapikanPengaturanPrinter } from "../src/lib/kuitansi";
import { gantiInstalasiId, readConfig, updateConfig, type ThemePref } from "./services/config";
import { panaskanFolder } from "./services/panaskan";
import { pesanSebabDatabase, sebabDatabase } from "./services/sebab-database";
import { watchInternet, type Internet } from "./services/connectivity";
import { DokumenError, layananDokumen } from "./services/dokumen";
import { EksporError, layananEkspor } from "./services/ekspor";
import { RpcError, startMainRpc, type Handler, type MainRpc } from "./services/main-rpc";
import { MigrationError, applyMigrations, statusMigrasi } from "./services/migrations";
import { cekSandiBackup, mulaiPraktikBaru, pulihkanPeralihan, type KontekPraktik } from "./services/praktik-baru";
import { Pembaruan } from "./services/pembaruan";
import { perlindunganDisk } from "./services/perlindungan-disk";
import { freePort } from "./services/net";
import { startNextServer, type NextServer } from "./services/next-server";
import { PostgresError, PostgresService } from "./services/postgres";
import { getOrCreateSecret } from "./services/secrets";
import { applyWindowColors, initTheme, resolvedTheme, setThemePref, windowColors } from "./services/theme";
import { initialBounds, minimumSize, trackWindowState } from "./services/window-state";

// userData dipindah dulu agar kunci satu instance berlaku per folder data: instalasi yang sama tetap satu jendela,
// sedangkan uji dengan BD_DATA_DIR terpisah tidak tertolak oleh aplikasi terpasang yang sedang berjalan.
app.setPath("userData", paths.electronData);

if (!app.requestSingleInstanceLock()) {
  app.exit(0);
}
app.setAppUserModelId("id.brinadental.erm");

let win: BrowserWindow | null = null;
let pg: PostgresService | null = null;
let server: NextServer | null = null;
let internet: ReturnType<typeof watchInternet> | null = null;
let rpc: MainRpc | null = null;
let launchToken = "";
const internalToken = randomBytes(32).toString("base64url");
let booting = false;
let dirty = false;
let closeConfirmed = false;
let quitting = false;
let layarPasien = false;
let backup: ReturnType<typeof layananBackup> | null = null;
let memulihkan = false;
let dbGagal = false;
let gagalBeruntun = 0;
let memeriksaDb = false;
// Pengawas database dijeda selama sleep dan sesaat setelah bangun, saat koneksi lokal belum tentu siap.
let awasDijedaSampai = 0;
let restoreSelesai: Record<string, unknown> | null = null;
let pembaruan: Pembaruan | null = null;
let feedUji = false;
let jadwalPembaruan = false;

function urlUpdateUji() {
  const u = process.env.BD_UPDATE_URL;
  return u && /^http:\/\/127\.0\.0\.1:\d+\/?$/.test(u) ? u : null;
}

/**
 * Nama penerbit dari app-update.yml build ini. Feed uji tetap memeriksa tanda tangan seperti produksi; tanpa nama
 * penerbit, electron-updater melewati pemeriksaan tanda tangan.
 */
function penerbitTerpasang() {
  try {
    const teks = readFileSync(path.join(process.resourcesPath, "app-update.yml"), "utf8");
    const m = teks.match(/^publisherName:\r?\n(?:[ \t]+-[^\r\n]*\r?\n?)+/m);
    return m ? `${m[0].trimEnd()}\n` : "";
  } catch {
    return "";
  }
}

function updaterTerkonfigurasi() {
  if (!app.isPackaged) return false;
  return feedUji || existsSync(path.join(process.resourcesPath, "app-update.yml"));
}

async function sha512Berkas(berkas: string) {
  const h = createHash("sha512");
  await pipeline(createReadStream(berkas), h);
  return h.digest("base64");
}

function catatanRilis(n: unknown) {
  const teks =
    typeof n === "string"
      ? n
      : Array.isArray(n)
        ? n.map((x: { note?: unknown }) => (typeof x?.note === "string" ? x.note : "")).join("\n")
        : "";
  return teks
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function siapkanPembaruan() {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.logger = {
    info: (m: unknown) => log("update", String(m)),
    warn: (m: unknown) => log("update", String(m)),
    error: (m: unknown) => log("update", String(m)),
    debug: () => {},
  };
  const uji = urlUpdateUji();
  if (uji && app.isPackaged) {
    const konfig = path.join(paths.config, "app-update-uji.yml");
    mkdirSync(paths.config, { recursive: true });
    writeFileSync(
      konfig,
      `provider: generic\nurl: ${uji}\nupdaterCacheDirName: brinadental-updater\n${penerbitTerpasang()}`,
    );
    autoUpdater.updateConfigPath = konfig;
    autoUpdater.setFeedURL({ provider: "generic", url: uji });
    feedUji = true;
  }
  pembaruan = new Pembaruan({
    terkonfigurasi: updaterTerkonfigurasi,
    online: () => internet?.current() !== "offline",
    periksa: async () => {
      const r = await autoUpdater.checkForUpdates();
      if (!r || !r.isUpdateAvailable) return null;
      const f = r.updateInfo.files[0];
      return {
        versi: r.updateInfo.version,
        catatan: catatanRilis(r.updateInfo.releaseNotes),
        ukuran: f?.size ?? null,
        sha512: f?.sha512 ?? r.updateInfo.sha512 ?? "",
      };
    },
    unduh: async (progres) => {
      const h = (p: ProgressInfo) =>
        progres({ persen: p.percent, diterima: p.transferred, total: p.total, kecepatan: p.bytesPerSecond });
      autoUpdater.on("download-progress", h);
      try {
        const berkas = await autoUpdater.downloadUpdate();
        if (!berkas[0]) throw new Error("Berkas pembaruan tidak ditemukan");
        return berkas[0];
      } finally {
        autoUpdater.off("download-progress", h);
      }
    },
    adaPerubahan: () => dirty,
    ruangKosong: () => ruangKosong(paths.dataRoot),
    verifikasiBerkas: async (b, sha) => existsSync(b) && !!sha && (await sha512Berkas(b)) === sha,
    hapusBerkas: (b) => rm(b, { force: true }),
    backupPraUpdate: async () => {
      const ke = pembaruan && "versi" in pembaruan.status ? String(pembaruan.status.versi) : "";
      try {
        const h = await layanan().backupPraUpdate();
        await panggilInternal("/api/internal/pembaruan", { aksi: "backup", hasil: h, ke }).catch(() => null);
        return h.lokasi;
      } catch (err) {
        throw new Error(err instanceof Error ? err.message : String(err));
      }
    },
    pasang: async (info, backup) => {
      updateConfig({
        pembaruan: {
          dari: app.getVersion(),
          ke: info.versi,
          catatan: info.catatan,
          backup,
          waktu: new Date().toISOString(),
        },
      });
      quitting = true;
      internet?.stop();
      await stopServices();
      await rpc?.close();
      rpc = null;
      log("update", `memasang versi ${info.versi}`);
      autoUpdater.quitAndInstall(true, true);
    },
    kirim: (s) => {
      if (win && !win.isDestroyed()) win.webContents.send("update:status", s);
    },
    sekarang: () => new Date(),
  });
}

async function sudahSetupDb(url: string) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    const t = await c.query<{ n: string | null }>(`SELECT to_regclass('kunci_backup')::text AS n`);
    if (!t.rows[0]?.n) return false;
    return ((await c.query(`SELECT 1 FROM kunci_backup WHERE id = 1`)).rowCount ?? 0) > 0;
  } finally {
    await c.end();
  }
}

async function laporkanPembaruan(diterapkan: string[]) {
  const m = readConfig().pembaruan;
  if (!m) return;
  updateConfig({ pembaruan: undefined });
  if (app.getVersion() === m.ke) {
    await panggilInternal("/api/internal/pembaruan", {
      aksi: "selesai",
      dari: m.dari,
      ke: m.ke,
      migrasi: diterapkan,
    }).catch(() => null);
    pembaruan?.laporkan({ jenis: "berhasil", versi: m.ke, catatan: m.catatan });
  } else {
    await panggilInternal("/api/internal/pembaruan", {
      aksi: "gagal",
      dari: m.dari,
      ke: m.ke,
      versiTerpasang: app.getVersion(),
    }).catch(() => null);
    pembaruan?.laporkan({
      jenis: "gagal",
      versi: m.ke,
      pesan: `Pembaruan ke versi ${m.ke} belum terpasang. Aplikasi masih versi ${app.getVersion()} dan data tidak berubah. Backup sebelum pembaruan tersimpan di ${m.backup}.`,
    });
  }
}
const JENIS_BACKUP: JenisBackup[] = ["HARIAN", "MANUAL", "PRE_RESTORE", "PRE_UPDATE"];

function instalasiId() {
  return readConfig().instalasiId ?? updateConfig({ instalasiId: randomUUID() }).instalasiId!;
}

function pathMutlak(v: unknown, akhiran?: string) {
  if (typeof v !== "string" || !path.isAbsolute(v) || v.includes("\0")) return null;
  if (akhiran && !v.toLowerCase().endsWith(akhiran)) return null;
  return v;
}

function aman(fn: Handler): Handler {
  return async (params) => {
    try {
      return await fn(params);
    } catch (err) {
      if (err instanceof BackupError) throw new RpcError(err.kode, err.message);
      throw err;
    }
  };
}

function layanan() {
  if (!backup) throw new RpcError("TIDAK_SIAP", "Layanan backup belum siap.");
  return backup;
}

function konteksPraktik(): KontekPraktik {
  return {
    dataRoot: paths.dataRoot,
    migrationsDir: paths.migrations,
    urlDb: (nama) => {
      if (!pg) throw new RpcError("TIDAK_SIAP", "Database belum siap.");
      return pg.url(nama);
    },
    backup: layanan(),
    gantiInstalasi: () => {
      gantiInstalasiId();
    },
    log: (m) => log("praktik", m),
  };
}

/** Mulai Praktik Baru berjalan di latar belakang; hasilnya dicatat di log dan aplikasi dimulai ulang bila berhasil. */
async function jalankanPraktikBaru(sandi: string) {
  memulihkan = true;
  let berhasil = false;
  try {
    await win?.loadURL(splashScreen("Menyiapkan praktik baru…"));
    const s = server;
    server = null;
    if (s) await s.stop();
    await mulaiPraktikBaru(konteksPraktik(), sandi);
    berhasil = true;
  } catch (err) {
    log("praktik", `mulai praktik baru gagal, data praktik lama dikembalikan: ${errorMessage(err)}`);
  } finally {
    memulihkan = false;
    if (berhasil) {
      app.relaunch();
      app.exit(0);
    } else {
      await boot();
    }
  }
}

async function panggilInternal(jalur: string, body?: unknown) {
  if (!server) return null;
  return fetch(`${server.origin}${jalur}`, {
    method: "POST",
    headers: { "x-bd-launch": launchToken, "x-bd-internal": internalToken, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function jalankanPemulihan(pre: HasilBackup | null) {
  memulihkan = true;
  try {
    await win?.loadURL(splashScreen("Memulihkan data…"));
    const s = server;
    server = null;
    if (s) await s.stop();
    const hasil = await layanan().tukarDatabase();
    restoreSelesai = {
      backup: {
        appVersion: hasil.header.appVersion,
        schemaVersion: hasil.header.schemaVersion,
        createdAt: hasil.header.createdAt,
        jenis: hasil.header.jenis,
      },
      databaseSebelumnya: hasil.databaseSebelumnya,
      preRestore: pre,
    };
  } catch (err) {
    log("backup", `pemulihan gagal, data aktif tidak diubah: ${errorMessage(err)}`);
    restoreSelesai = null;
  } finally {
    memulihkan = false;
    await boot();
  }
}

// Batas gagal beruntun sebelum pemulihan. Jika proses PostgreSQL masih hidup, kegagalan biasanya karena lambat
// (disk sibuk, antivirus, backup berjalan), jadi ditunggu jauh lebih lama sebelum layanan dinyalakan ulang.
const BATAS_GAGAL_PROSES_MATI = 2;
const BATAS_GAGAL_PROSES_HIDUP = 12;
const JEDA_AWAS_BANGUN_MS = 30_000;

async function cekDatabase(url: string) {
  const c = new Client({ connectionString: url, connectionTimeoutMillis: 5000, query_timeout: 5000 });
  c.on("error", () => {});
  try {
    await c.connect();
    await c.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    await c.end().catch(() => {});
  }
}

// Pemeriksaan berkala memakai satu koneksi tetap (PERFORMANCE_AUDIT P6). Membuka koneksi baru setiap 5 detik
// berarti PostgreSQL membuat proses dan autentikasi baru setiap kali. Koneksi yang gagal langsung dibuang,
// sehingga pemeriksaan berikutnya mencoba koneksi baru dan deteksi gangguan tetap sama seperti sebelumnya.
let klienAwas: { url: string; klien: Client; rusak: boolean } | null = null;

function tutupKlienAwas() {
  const k = klienAwas;
  klienAwas = null;
  if (k) void k.klien.end().catch(() => {});
}

async function cekDatabaseTetap(url: string) {
  if (klienAwas && (klienAwas.url !== url || klienAwas.rusak)) tutupKlienAwas();
  try {
    if (!klienAwas) {
      const klien = new Client({ connectionString: url, connectionTimeoutMillis: 5000, query_timeout: 5000 });
      const k = { url, klien, rusak: false };
      klien.on("error", () => {
        k.rusak = true;
      });
      klien.on("end", () => {
        k.rusak = true;
      });
      klienAwas = k;
      await klien.connect();
    }
    await klienAwas.klien.query("SELECT 1");
    return true;
  } catch {
    tutupKlienAwas();
    return false;
  }
}

async function awasiDatabase() {
  if (!server || !pg || booting || memulihkan || dbGagal || memeriksaDb) return;
  if (Date.now() < awasDijedaSampai) return;
  memeriksaDb = true;
  try {
    if (await cekDatabaseTetap(pg.url("postgres"))) {
      if (gagalBeruntun > 0) log("postgres", `database merespons lagi setelah ${gagalBeruntun} pemeriksaan gagal`);
      gagalBeruntun = 0;
      return;
    }
    if (!pg || Date.now() < awasDijedaSampai) return;
    gagalBeruntun++;
    const hidup = pg.prosesBerjalan();
    if (gagalBeruntun === 1) {
      // Penyebab dicatat sejak gangguan pertama, walaupun nanti pulih sendiri, agar gangguan sesaat bisa ditelusuri.
      const sebab = sebabDatabase(
        await pg.diagnosis().catch(() => ""),
        await ruangKosong(paths.pgData).catch(() => null),
      );
      log(
        "postgres",
        `pemeriksaan database gagal (proses ${hidup ? "hidup" : "tidak ditemukan"}${sebab ? `, dugaan penyebab: ${sebab}` : ""})`,
      );
    }
    if (gagalBeruntun < (hidup ? BATAS_GAGAL_PROSES_HIDUP : BATAS_GAGAL_PROSES_MATI)) return;
    await pulihkanDatabase();
  } finally {
    memeriksaDb = false;
  }
}

async function pulihkanDatabase() {
  if (!pg) return;
  dbGagal = true;
  tutupKlienAwas();
  const diagnosisAwal = await pg.diagnosis();
  log("postgres", `layanan database tidak merespons saat aplikasi berjalan; ${diagnosisAwal}`);
  // Coba pulihkan diam-diam di port yang sama; halaman yang terbuka tetap tersambung bila berhasil.
  for (let percobaan = 1; percobaan <= 2 && pg; percobaan++) {
    log("postgres", `pemulihan otomatis, percobaan ${percobaan}`);
    if ((await pg.pulihkan().catch(() => false)) && (await cekDatabase(pg.url("postgres")))) {
      log("postgres", "database pulih otomatis tanpa memuat ulang aplikasi");
      gagalBeruntun = 0;
      dbGagal = false;
      return;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  const diagnosisAkhir = pg ? await pg.diagnosis() : "layanan tidak tersedia";
  const sebab = sebabDatabase(`${diagnosisAwal} ${diagnosisAkhir}`, await ruangKosong(paths.pgData).catch(() => null));
  log("postgres", `pemulihan otomatis gagal${sebab ? ` (dugaan penyebab: ${sebab})` : ""}; ${diagnosisAkhir}`);
  const s = server;
  server = null;
  await s?.stop().catch(() => {});
  await win?.loadURL(errorScreen("Database lokal tidak terhubung", pesanSebabDatabase(sebab)));
}

async function cekBackupOtomatis() {
  if (!server || booting || memulihkan || dbGagal) return;
  try {
    const res = await panggilInternal("/api/internal/backup-otomatis");
    if (res && !res.ok) log("backup", `pemeriksaan backup otomatis: ${res.status}`);
  } catch (err) {
    log("backup", `pemeriksaan backup otomatis gagal: ${errorMessage(err)}`);
  }
}

function satusehatUji() {
  const u = process.env.BD_SATUSEHAT_URL;
  return u && /^http:\/\/127\.0\.0\.1:\d+\/?$/.test(u) ? u : null;
}

async function prosesSatusehat() {
  if (!server || booting || memulihkan || dbGagal) return;
  if (internet?.current() === "offline") return;
  try {
    const res = await panggilInternal("/api/internal/satusehat");
    if (res && !res.ok) log("satusehat", `pemrosesan antrean: ${res.status}`);
  } catch (err) {
    log("satusehat", `pemrosesan antrean gagal: ${errorMessage(err)}`);
  }
}

function isOwnOrigin(url: string) {
  return !!server && (url === server.origin || url.startsWith(`${server.origin}/`));
}

function trusted(event: IpcMainInvokeEvent) {
  const url = event.senderFrame?.url ?? "";
  return event.sender === win?.webContents && (url.startsWith("data:") || isOwnOrigin(url));
}

function handle<T extends unknown[], R>(channel: string, fn: (...args: T) => R) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!trusted(event)) throw new Error("Akses ditolak");
    return fn(...(args as T));
  });
}

function harden(contents: WebContents) {
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event, url) => {
    if (!isOwnOrigin(url)) event.preventDefault();
  });
  contents.on("will-attach-webview", (event) => event.preventDefault());
}

function createWindow() {
  const { bounds, maximized } = initialBounds();
  const min = minimumSize();
  const colors = windowColors();
  win = new BrowserWindow({
    ...bounds,
    minWidth: min.width,
    minHeight: min.height,
    show: false,
    title: "BrinaDental ERM",
    icon: paths.icon,
    titleBarStyle: "hidden",
    titleBarOverlay: colors.titleBarOverlay,
    backgroundColor: colors.backgroundColor,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.removeMenu();
  win.on("page-title-updated", (e) => e.preventDefault());
  win.once("ready-to-show", () => {
    if (maximized) win?.maximize();
    win?.show();
  });
  win.on("close", (event) => {
    if (layarPasien && !quitting) {
      event.preventDefault();
      return;
    }
    if (!dirty || closeConfirmed) return;
    event.preventDefault();
    const target = win!;
    void dialog
      .showMessageBox(target, {
        type: "question",
        buttons: ["Tetap di aplikasi", "Tutup tanpa menyimpan"],
        defaultId: 0,
        cancelId: 0,
        title: "Perubahan belum disimpan",
        message: "Ada perubahan yang belum disimpan.",
        detail: "Jika aplikasi ditutup sekarang, perubahan pada formulir tidak akan tersimpan.",
        noLink: true,
      })
      .then(({ response }) => {
        if (response !== 1) return;
        closeConfirmed = true;
        target.close();
      });
  });
  win.webContents.on("did-navigate", () => {
    dirty = false;
    dokumen.tutupSemua();
  });
  win.on("closed", () => (win = null));
  trackWindowState(win);
  harden(win.webContents);
}

function describe(err: unknown): [string, string] {
  if (err instanceof PostgresError) {
    if (err.code === "DATA_DIR_INVALID")
      return ["Folder data tidak dikenali", "Data tidak diubah. Hubungi bantuan pemulihan sebelum melanjutkan."];
    return ["Database lokal belum tersedia", "Layanan database tidak dapat dijalankan. Data Anda tidak diubah."];
  }
  if (err instanceof MigrationError) {
    if (err.code === "SCHEMA_NEWER")
      return [
        "Versi aplikasi lebih lama dari data",
        "Data dibuat oleh versi aplikasi yang lebih baru dan tidak diubah. Pilih Periksa pembaruan untuk mengunduh versi terbaru, atau pasang installer versi yang sama atau lebih baru.",
      ];
    return [
      "Pembaruan belum berhasil",
      "Perubahan struktur data dibatalkan dan data tetap seperti sebelum pembaruan. Pasang kembali installer versi sebelumnya, atau pulihkan backup sebelum pembaruan dari folder backups\\pre-update melalui Pengaturan. Buka folder log untuk rincian.",
    ];
  }
  if (err instanceof BackupError)
    return [
      "Pembaruan ditunda",
      `Backup sebelum pembaruan belum berhasil dibuat, sehingga struktur data belum diubah. ${err.message}`,
    ];
  return ["Aplikasi belum dapat dibuka", "Terjadi kendala saat menyiapkan aplikasi. Data Anda tidak diubah."];
}

async function stopServices() {
  tutupKlienAwas();
  const s = server;
  server = null;
  if (s) await s.stop();
  const p = pg;
  pg = null;
  if (p) await p.stop();
}

async function setUiCookies(origin: string) {
  await session.defaultSession.cookies.set({
    url: origin,
    name: "bd_sidebar",
    value: readConfig().sidebarCollapsed ? "1" : "0",
    sameSite: "strict",
  });
}

async function boot() {
  if (booting) return;
  booting = true;
  // Durasi tiap tahap dicatat agar keluhan "lama saat dibuka" bisa dilacak dari log.
  const mulaiBoot = performance.now();
  let akhirTahap = mulaiBoot;
  const tahap: string[] = [`proses ${Math.round(process.uptime() * 1000)} ms`];
  const catatTahap = (nama: string) => {
    const kini = performance.now();
    tahap.push(`${nama} ${Math.round(kini - akhirTahap)} ms`);
    akhirTahap = kini;
  };
  try {
    if (!win) createWindow();
    await win!.loadURL(splashScreen("Menyiapkan database lokal…"));
    await stopServices();
    // Berkas server dibaca paralel selagi database disiapkan; lihat panaskanFolder.
    const pemanasan = paths.nextMode === "standalone" ? panaskanFolder(paths.serverDir) : null;

    const password = getOrCreateSecret("pgPassword", () => randomBytes(32).toString("base64url"));
    pg = new PostgresService({
      binDir: paths.pgBin,
      dataDir: paths.pgData,
      logFile: path.join(paths.logs, "postgres.log"),
      password,
      log: (m) => log("postgres", m),
    });
    backup = layananBackup({
      pgBin: paths.pgBin,
      dataRoot: paths.dataRoot,
      migrationsDir: paths.migrations,
      appVersion: app.getVersion(),
      instalasiId,
      urlDb: (nama) => pg!.url(nama),
      dpapiEnkripsi: (teks) => safeStorage.encryptString(teks).toString("base64"),
      dpapiDekripsi: (data) => safeStorage.decryptString(Buffer.from(data, "base64")),
      log: (m) => log("backup", m),
    });
    await pg.start();
    // Peralihan praktik yang terhenti dikembalikan sebelum database dibuka (ensureDatabase bisa membuat database baru).
    await pulihkanPeralihan(konteksPraktik());
    await pg.ensureDatabase("brinadental");
    catatTahap("database");

    const databaseUrl = pg.url("brinadental");
    if (!paths.isPackaged) Object.assign(globalThis, { __bd: { databaseUrl } });

    await win?.loadURL(splashScreen("Memeriksa struktur data…"));
    const statusSkema = await statusMigrasi(databaseUrl, paths.migrations);
    let backupMigrasi: HasilBackup | null = null;
    if (
      statusSkema.tertunda.length &&
      statusSkema.terbaru &&
      !statusSkema.lebihBaru &&
      (await sudahSetupDb(databaseUrl))
    ) {
      if (!(await backup.cariPraUpdate(statusSkema.terbaru))) {
        await win?.loadURL(splashScreen("Mencadangkan data sebelum pembaruan…"));
        backupMigrasi = await backup.backupPraUpdate();
      }
      await win?.loadURL(splashScreen("Menyiapkan data dan membuka aplikasi…"));
    }
    const diterapkan = await applyMigrations(databaseUrl, paths.migrations, (m) => log("migrasi", m));
    catatTahap("migrasi");

    await win?.loadURL(splashScreen("Membuka aplikasi…"));
    const token = randomBytes(32).toString("base64url");
    launchToken = token;
    rpc ??= await startMainRpc((m) => log("rpc", m), {
      "layar.pasien": ({ aktif }) => {
        if (typeof aktif !== "boolean") throw new Error("Parameter tidak valid");
        layarPasien = aktif;
        if (win && !win.isDestroyed()) {
          win.setKiosk(aktif);
          if (aktif) win.focus();
        }
        log("main", aktif ? "layar pasien dimulai" : "layar pasien selesai");
        return true;
      },
      "backup.info": aman(({ folder }) => layanan().info(pathMutlak(folder) ?? undefined)),
      "disk.perlindungan": () => perlindunganDisk(paths.dataRoot),
      "disk.ruang": async () => {
        // Uji E2E dapat meniru ruang disk sempit; hanya di build pengembangan.
        const uji = paths.isPackaged ? undefined : (globalThis as { __bdUjiRuangBebas?: number }).__bdUjiRuangBebas;
        return {
          drive: path.parse(path.resolve(paths.dataRoot)).root.replace(/\\$/, ""),
          bebas: typeof uji === "number" ? uji : await ruangKosong(paths.dataRoot),
        };
      },
      "backup.buat": aman(({ jenis, folder }) => {
        if (!JENIS_BACKUP.includes(jenis as JenisBackup)) throw new RpcError("VALIDASI", "Jenis backup tidak dikenal.");
        return layanan().buat(jenis as JenisBackup, pathMutlak(folder) ?? undefined);
      }),
      "backup.hapus": aman(async ({ berkas }) => {
        const p = pathMutlak(berkas, ".bdbak");
        if (!p) throw new RpcError("VALIDASI", "Berkas backup tidak valid.");
        await hapusBerkasBackup(p, paths.dataRoot);
        return true;
      }),
      "restore.siapkan": aman(({ berkas, sandi }) => {
        const p = pathMutlak(berkas);
        if (!p) throw new RpcError("VALIDASI", "Pilih berkas backup.");
        return layanan().siapkanRestore(p, typeof sandi === "string" && sandi ? sandi : null);
      }),
      "restore.batal": aman(async () => {
        await layanan().batalRestore();
        return true;
      }),
      "praktik.mulai": aman(async ({ sandi }) => {
        if (typeof sandi !== "string" || !sandi) throw new RpcError("PERLU_SANDI", "Masukkan kata sandi backup.");
        if (memulihkan || booting) throw new RpcError("SIBUK", "Aplikasi sedang memproses data. Coba lagi sebentar.");
        await cekSandiBackup(konteksPraktik(), sandi);
        memulihkan = true;
        setTimeout(() => void jalankanPraktikBaru(sandi), 300);
        return { mulai: true };
      }),
      "restore.terapkan": aman(async ({ preRestore }) => {
        layanan().siapDipakai();
        const pre =
          preRestore === true
            ? await layanan().buat("PRE_RESTORE", path.join(layanan().folderBawaan, "pre-restore"))
            : null;
        setTimeout(() => void jalankanPemulihan(pre), 300);
        return { preRestore: pre };
      }),
    });
    if (pemanasan) {
      const h = await pemanasan;
      catatTahap(`pemanasan ${h.berkas} berkas ${h.ms} ms, tunggu`);
    }
    const port = await freePort();
    server = await startNextServer({
      mode: paths.nextMode,
      serverDir: paths.serverDir,
      projectRoot: paths.appRoot,
      port,
      env: {
        DATABASE_URL: databaseUrl,
        BD_LAUNCH_TOKEN: token,
        BD_APP_VERSION: app.getVersion(),
        BD_DEV_TOOLS: paths.isPackaged ? "0" : "1",
        BD_MAIN_RPC_URL: rpc.url,
        BD_MAIN_RPC_TOKEN: rpc.token,
        BD_INTERNAL_TOKEN: internalToken,
        ...(satusehatUji() ? { BD_SATUSEHAT_URL: satusehatUji()! } : {}),
      },
      log: (m) => log("server", m),
    });
    catatTahap("server");
    await session.defaultSession.cookies.remove(server.origin, "bd_sesi");
    await session.defaultSession.cookies.set({
      url: server.origin,
      name: "bd_launch",
      value: token,
      httpOnly: true,
      sameSite: "strict",
    });
    await setUiCookies(server.origin);
    dbGagal = false;
    gagalBeruntun = 0;
    if (restoreSelesai) {
      const info = restoreSelesai;
      restoreSelesai = null;
      const res = await panggilInternal("/api/internal/restore-selesai", info).catch(() => null);
      log("backup", `pencatatan pemulihan: ${res?.status ?? "gagal"}`);
    }
    if (backupMigrasi)
      await panggilInternal("/api/internal/pembaruan", {
        aksi: "backup",
        hasil: backupMigrasi,
        ke: app.getVersion(),
      }).catch(() => null);
    await laporkanPembaruan(diterapkan);
    await win?.loadURL(server.origin);
    catatTahap("halaman");
    log("main", `aplikasi siap dalam ${Math.round(performance.now() - mulaiBoot)} ms (${tahap.join(", ")})`);
    if (!jadwalPembaruan) {
      jadwalPembaruan = true;
      setTimeout(() => void pembaruan?.periksa(false), 30_000);
      setInterval(() => void pembaruan?.periksa(false), 6 * 60 * 60_000);
    }
    setTimeout(() => void cekBackupOtomatis(), 120_000);
  } catch (err) {
    log("main", `gagal memulai: ${errorMessage(err)}`);
    const [title, detail] = describe(err);
    const versiLama = err instanceof MigrationError && err.code === "SCHEMA_NEWER";
    await win?.loadURL(errorScreen(title, detail, { perbarui: versiLama }));
  } finally {
    booting = false;
  }
}

handle("app:retry", () => boot());
handle("app:perbarui-versi", () => perbaruiVersiLama());

let memperbaruiVersi = false;

/** Dari layar "versi aplikasi lebih lama dari data": unduh dan pasang versi terbaru tanpa menyentuh data. */
async function perbaruiVersiLama() {
  if (memperbaruiVersi || booting) return;
  memperbaruiVersi = true;
  const kembali = (judul: string, isi: string) => win?.loadURL(errorScreen(judul, isi, { perbarui: true }));
  try {
    if (!updaterTerkonfigurasi()) {
      await kembali(
        "Pembaruan otomatis belum tersedia",
        "Aplikasi ini tidak terhubung ke server pembaruan. Pasang installer versi terbaru secara manual. Data tidak diubah.",
      );
      return;
    }
    if (internet?.current() === "offline") {
      await kembali(
        "Tidak ada koneksi internet",
        "Sambungkan komputer ke internet lalu pilih Periksa pembaruan lagi, atau pasang installer versi terbaru secara manual. Data tidak diubah.",
      );
      return;
    }
    await win?.loadURL(pesanScreen("Memeriksa pembaruan…", "Mencari versi aplikasi yang lebih baru"));
    const r = await autoUpdater.checkForUpdates();
    if (!r?.isUpdateAvailable) {
      await kembali(
        "Belum ada versi yang lebih baru",
        `Server pembaruan belum memiliki versi yang lebih baru dari ${app.getVersion()}. Pasang installer dari versi yang dipakai sebelumnya. Data tidak diubah.`,
      );
      return;
    }
    const versi = r.updateInfo.version;
    let tampil = -1;
    const progres = (p: ProgressInfo) => {
      const persen = Math.floor(p.percent / 10) * 10;
      if (persen === tampil) return;
      tampil = persen;
      void win?.loadURL(
        pesanScreen(
          `Mengunduh versi ${versi}…`,
          `${persen}% dari ${Math.round(p.total / 1048576)} MB. Data tidak diubah.`,
        ),
      );
    };
    await win?.loadURL(pesanScreen(`Mengunduh versi ${versi}…`, "Menyiapkan unduhan"));
    autoUpdater.on("download-progress", progres);
    try {
      await autoUpdater.downloadUpdate();
    } finally {
      autoUpdater.off("download-progress", progres);
    }
    await win?.loadURL(
      pesanScreen(`Memasang versi ${versi}…`, "Aplikasi akan tertutup lalu terbuka kembali secara otomatis"),
    );
    log("update", `memasang versi ${versi} dari layar versi lama`);
    quitting = true;
    internet?.stop();
    await stopServices();
    await rpc?.close();
    rpc = null;
    autoUpdater.quitAndInstall(true, true);
  } catch (err) {
    log("update", `pembaruan dari layar versi lama gagal: ${errorMessage(err)}`);
    await kembali(
      "Pembaruan belum berhasil",
      "Unduhan atau pemasangan gagal. Data tidak diubah. Periksa koneksi lalu coba lagi, atau pasang installer versi terbaru secara manual.",
    );
  } finally {
    memperbaruiVersi = false;
  }
}
handle("update:status", () => pembaruan?.status ?? null);
handle("update:check", () => pembaruan?.periksa(true) ?? null);
handle("update:download", () => pembaruan?.unduh() ?? null);
handle("update:prepare", () => pembaruan?.siapkan() ?? null);
handle("update:install", () => pembaruan?.pasang() ?? null);
handle("update:later", () => pembaruan?.nanti() ?? null);
handle("backup:pilih-folder", async () => {
  if (!win) return null;
  const r = await dialog.showOpenDialog(win, {
    title: "Pilih folder backup",
    properties: ["openDirectory", "createDirectory"],
  });
  return r.canceled ? null : (r.filePaths[0] ?? null);
});
handle("backup:pilih-berkas", async () => {
  if (!win) return null;
  const r = await dialog.showOpenDialog(win, {
    title: "Pilih berkas backup",
    properties: ["openFile"],
    filters: [{ name: "Backup BrinaDental", extensions: ["bdbak"] }],
  });
  return r.canceled ? null : (r.filePaths[0] ?? null);
});

handle("app:open-logs", () => shell.openPath(paths.logs));
handle("app:info", () => {
  const cfg = readConfig();
  return {
    version: app.getVersion(),
    theme: cfg.theme,
    resolvedTheme: resolvedTheme(),
    sidebarCollapsed: cfg.sidebarCollapsed,
    internet: internet?.current() ?? "checking",
  };
});
handle("prefs:theme", (pref: ThemePref) => {
  if (pref !== "light" && pref !== "dark" && pref !== "system") throw new Error("Pilihan tema tidak dikenal");
  return setThemePref(pref);
});
handle("prefs:sidebar", async (collapsed: boolean) => {
  updateConfig({ sidebarCollapsed: !!collapsed });
  if (server) await setUiCookies(server.origin);
  return !!collapsed;
});
handle("status:recheck", () => internet?.recheck());
handle("guard:dirty", (value: boolean) => {
  dirty = !!value;
});
const dokumen = layananDokumen({ origin: () => server?.origin ?? null, induk: () => win });

function pesanDokumen(err: unknown): never {
  if (err instanceof DokumenError) throw new Error(err.message);
  log("dokumen", errorMessage(err));
  throw new Error("Dokumen gagal diproses.");
}

handle("dokumen:buat", (jalur: string, nama: string) => dokumen.buat(String(jalur), String(nama)).catch(pesanDokumen));
type PermintaanCetak = { pakaiPengaturan?: boolean; perangkat?: string | null; salinan?: number; langsung?: boolean };

handle("dokumen:cetak", async (id: string, opsiCetak?: PermintaanCetak) => {
  const p = pengaturanPrinter();
  if (opsiCetak?.langsung) {
    // Cetak langsung dari panel BrinaDental tanpa dialog Windows. Printer harus salah satu yang terpasang.
    const daftar = win ? await win.webContents.getPrintersAsync() : [];
    const nama = typeof opsiCetak.perangkat === "string" ? opsiCetak.perangkat : null;
    if (nama && !daftar.some((x) => x.name === nama)) return { ok: false, alasan: "Printer tidak ditemukan" };
    const salinan = Number.isInteger(opsiCetak.salinan) ? Math.min(Math.max(opsiCetak.salinan!, 1), 5) : 1;
    return dokumen
      .cetak(String(id), { perangkat: nama, salinan, senyap: true })
      .then((r) => ({ ...r, perangkat: nama }))
      .catch(pesanDokumen);
  }
  const o = opsiCetak?.pakaiPengaturan ? { perangkat: p.perangkat, salinan: p.salinan } : {};
  return dokumen.cetak(String(id), o).catch(pesanDokumen);
});
handle("dokumen:cetak-langsung", (jalur: string, nama: string) =>
  dokumen.cetakLangsung(String(jalur), String(nama), pengaturanPrinter()).catch(pesanDokumen),
);

function pengaturanPrinter() {
  return readConfig().printer ?? PRINTER_BAWAAN;
}

handle("printer:daftar", async () => {
  if (!win) return [];
  const daftar = await win.webContents.getPrintersAsync();
  return daftar.map((x) => ({
    nama: x.name,
    label: x.displayName || x.name,
    bawaan: (x.options as Record<string, string> | undefined)?.["is-default"] === "true",
  }));
});
handle("printer:pengaturan", () => pengaturanPrinter());
handle("printer:simpan", (nilai: unknown) => {
  const p = rapikanPengaturanPrinter(nilai);
  updateConfig({ printer: p });
  return p;
});
handle("printer:tes", (nilai: unknown) => dokumen.tesCetak(rapikanPengaturanPrinter(nilai)).catch(pesanDokumen));
handle("dokumen:simpan", (id: string) => dokumen.simpan(String(id)).catch(pesanDokumen));
handle("dokumen:tutup", (id: string) => dokumen.tutup(String(id)));
handle("dokumen:buka-folder", (berkas: string) => dokumen.bukaFolder(String(berkas)));

const ekspor = layananEkspor({ panggil: panggilInternal, induk: () => win });

handle("ekspor:simpan", (token: string, nama: string) =>
  ekspor.simpan(String(token), String(nama)).catch((err: unknown) => {
    if (err instanceof EksporError) throw new Error(err.message);
    log("ekspor", errorMessage(err));
    throw new Error("Ekspor gagal diproses.");
  }),
);
handle("ekspor:buka-folder", (berkas: string) => ekspor.bukaFolder(String(berkas)));

handle(
  "app:print",
  () =>
    new Promise<boolean>((resolve) => {
      if (!win) return resolve(false);
      win.webContents.print({ silent: false, printBackground: false }, (ok) => resolve(ok));
    }),
);

async function lockAllSessions(reason: string) {
  if (!server) return;
  try {
    const res = await fetch(`${server.origin}/api/internal/kunci-semua`, {
      method: "POST",
      headers: { "x-bd-launch": launchToken, "x-bd-internal": internalToken },
    });
    log("sesi", `kunci (${reason}): ${res.status}`);
  } catch (err) {
    log("sesi", `gagal mengunci (${reason}): ${errorMessage(err)}`);
  }
  win?.webContents.send("session:locked");
}

app.on("second-instance", () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.on("web-contents-created", (_e, contents) => harden(contents));

app.on("before-quit", (event) => {
  if (quitting) return;
  event.preventDefault();
  quitting = true;
  dokumen.tutupSemua();
  internet?.stop();
  void rpc?.close();
  stopServices()
    .catch((err) => log("main", `gagal menghentikan layanan: ${errorMessage(err)}`))
    .finally(() => app.exit(0));
});

app.on("window-all-closed", () => app.quit());

app.whenReady().then(() => {
  initTheme();
  nativeTheme.on("updated", () => {
    if (win) applyWindowColors(win);
  });
  powerMonitor.on("lock-screen", () => void lockAllSessions("lock-screen"));
  powerMonitor.on("suspend", () => {
    awasDijedaSampai = Number.MAX_SAFE_INTEGER;
    void lockAllSessions("suspend");
  });
  powerMonitor.on("resume", () => {
    gagalBeruntun = 0;
    awasDijedaSampai = Date.now() + JEDA_AWAS_BANGUN_MS;
  });
  setInterval(() => void awasiDatabase(), 5000);
  setInterval(() => void cekBackupOtomatis(), 10 * 60_000);
  setInterval(() => void prosesSatusehat(), 60_000);
  siapkanPembaruan();
  internet = watchInternet((state: Internet) => {
    win?.webContents.send("status:internet", state);
  });
  return boot();
});
