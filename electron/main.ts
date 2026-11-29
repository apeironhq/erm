import { app, BrowserWindow, ipcMain, session, shell, type WebContents } from "electron";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { errorMessage, log } from "./log";
import { paths } from "./paths";
import { errorScreen, splashScreen } from "./screens";
import { MigrationError, applyMigrations } from "./services/migrations";
import { freePort } from "./services/net";
import { startNextServer, type NextServer } from "./services/next-server";
import { PostgresError, PostgresService } from "./services/postgres";
import { getOrCreateSecret } from "./services/secrets";

if (!app.requestSingleInstanceLock()) {
  app.exit(0);
}

app.setPath("userData", paths.electronData);
app.setAppUserModelId("id.brinadental.erm");

let win: BrowserWindow | null = null;
let pg: PostgresService | null = null;
let server: NextServer | null = null;
let booting = false;
let quitting = false;

function harden(contents: WebContents) {
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event, url) => {
    if (!server || !(url === server.origin || url.startsWith(`${server.origin}/`))) event.preventDefault();
  });
  contents.on("will-attach-webview", (event) => event.preventDefault());
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 560,
    show: false,
    title: "BrinaDental ERM",
    backgroundColor: "#F4F7F7",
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
  win.once("ready-to-show", () => win?.show());
  win.on("closed", () => (win = null));
  harden(win.webContents);
}

function describe(err: unknown): [string, string] {
  if (err instanceof PostgresError) {
    if (err.code === "DATA_DIR_INVALID") return ["Folder data tidak dikenali", "Data tidak diubah. Hubungi bantuan pemulihan sebelum melanjutkan."];
    return ["Database lokal belum tersedia", "Layanan database tidak dapat dijalankan. Data Anda tidak diubah."];
  }
  if (err instanceof MigrationError) {
    if (err.code === "SCHEMA_NEWER") return ["Versi aplikasi lebih lama dari data", "Pasang versi aplikasi yang sesuai. Data tidak diubah."];
    return ["Pembaruan data belum berhasil", "Perubahan dibatalkan dan data tetap pada kondisi sebelumnya."];
  }
  return ["Aplikasi belum dapat dibuka", "Terjadi kendala saat menyiapkan aplikasi. Data Anda tidak diubah."];
}

async function stopServices() {
  const s = server;
  server = null;
  if (s) await s.stop();
  const p = pg;
  pg = null;
  if (p) await p.stop();
}

async function boot() {
  if (booting) return;
  booting = true;
  try {
    if (!win) createWindow();
    await win!.loadURL(splashScreen("Menyiapkan database lokal…"));
    await stopServices();

    const password = getOrCreateSecret("pgPassword", () => randomBytes(32).toString("base64url"));
    pg = new PostgresService({
      binDir: paths.pgBin,
      dataDir: paths.pgData,
      logFile: path.join(paths.logs, "postgres.log"),
      password,
      log: (m) => log("postgres", m),
    });
    await pg.start();
    await pg.ensureDatabase("brinadental");
    const databaseUrl = pg.url("brinadental");

    await win?.loadURL(splashScreen("Memeriksa struktur data…"));
    await applyMigrations(databaseUrl, paths.migrations, (m) => log("migrasi", m));

    await win?.loadURL(splashScreen("Membuka aplikasi…"));
    const token = randomBytes(32).toString("base64url");
    const port = await freePort();
    server = await startNextServer({
      mode: paths.nextMode,
      serverDir: paths.serverDir,
      projectRoot: paths.appRoot,
      port,
      env: { DATABASE_URL: databaseUrl, BD_LAUNCH_TOKEN: token },
      log: (m) => log("server", m),
    });
    await session.defaultSession.cookies.set({
      url: server.origin,
      name: "bd_launch",
      value: token,
      httpOnly: true,
      sameSite: "strict",
    });
    await win?.loadURL(server.origin);
    log("main", "aplikasi siap");
  } catch (err) {
    log("main", `gagal memulai: ${errorMessage(err)}`);
    const [title, detail] = describe(err);
    await win?.loadURL(errorScreen(title, detail));
  } finally {
    booting = false;
  }
}

ipcMain.handle("app:retry", () => boot());
ipcMain.handle("app:open-logs", () => shell.openPath(paths.logs));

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
  stopServices()
    .catch((err) => log("main", `gagal menghentikan layanan: ${errorMessage(err)}`))
    .finally(() => app.exit(0));
});

app.on("window-all-closed", () => app.quit());

app.whenReady().then(boot);
