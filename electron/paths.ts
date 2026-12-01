import { app } from "electron";
import path from "node:path";

const isPackaged = app.isPackaged;
const appRoot = app.getAppPath();
const resources = isPackaged ? process.resourcesPath : appRoot;

const dataRoot =
  process.env.BD_DATA_DIR ?? path.join(process.env.LOCALAPPDATA ?? app.getPath("appData"), "BrinaDental");

export const paths = {
  isPackaged,
  appRoot,
  nextMode: isPackaged ? "standalone" : process.env.BD_NEXT_MODE === "standalone" ? "standalone" : "dev",
  pgBin: path.join(resources, isPackaged ? "pgsql" : path.join("vendor", "pgsql"), "bin"),
  migrations: path.join(resources, isPackaged ? "migrations" : path.join("prisma", "migrations")),
  // Ikon jendela/taskbar; tanpa ini Windows menampilkan logo Electron saat aplikasi berjalan.
  icon: path.join(resources, isPackaged ? "icon.ico" : path.join("build", "icon.ico")),
  serverDir: isPackaged ? path.join(resources, "app-server") : path.join(appRoot, ".next", "standalone"),
  dataRoot,
  pgData: path.join(dataRoot, "pgdata"),
  config: path.join(dataRoot, "config"),
  logs: path.join(dataRoot, "logs"),
  electronData: path.join(dataRoot, "electron"),
} as const;
