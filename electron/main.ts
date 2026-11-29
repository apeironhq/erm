import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeTheme,
  powerMonitor,
  session,
  shell,
  type IpcMainInvokeEvent,
  type WebContents,
} from "electron";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { errorMessage, log } from "./log";
import { paths } from "./paths";
import { errorScreen, splashScreen } from "./screens";
import { readConfig, updateConfig, type ThemePref } from "./services/config";
import { watchInternet, type Internet } from "./services/connectivity";
import { startMainRpc, type MainRpc } from "./services/main-rpc";
import { MigrationError, applyMigrations } from "./services/migrations";
import { freePort } from "./services/net";
import { startNextServer, type NextServer } from "./services/next-server";
import { PostgresError, PostgresService } from "./services/postgres";
import { getOrCreateSecret } from "./services/secrets";
import { applyWindowColors, initTheme, resolvedTheme, setThemePref, windowColors } from "./services/theme";
import { initialBounds, minimumSize, trackWindowState } from "./services/window-state";

if (!app.requestSingleInstanceLock()) {
  app.exit(0);
}

app.setPath("userData", paths.electronData);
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
      return ["Versi aplikasi lebih lama dari data", "Pasang versi aplikasi yang sesuai. Data tidak diubah."];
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
    if (!paths.isPackaged) Object.assign(globalThis, { __bd: { databaseUrl } });

    await win?.loadURL(splashScreen("Memeriksa struktur data…"));
    await applyMigrations(databaseUrl, paths.migrations, (m) => log("migrasi", m));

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
    });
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
      },
      log: (m) => log("server", m),
    });
    await session.defaultSession.cookies.remove(server.origin, "bd_sesi");
    await session.defaultSession.cookies.set({
      url: server.origin,
      name: "bd_launch",
      value: token,
      httpOnly: true,
      sameSite: "strict",
    });
    await setUiCookies(server.origin);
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

handle("app:retry", () => boot());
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
  powerMonitor.on("suspend", () => void lockAllSessions("suspend"));
  internet = watchInternet((state: Internet) => {
    win?.webContents.send("status:internet", state);
  });
  return boot();
});
