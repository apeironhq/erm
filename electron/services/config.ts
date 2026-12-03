import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { rapikanPengaturanPrinter, type PengaturanPrinter } from "../../src/lib/kuitansi";
import { paths } from "../paths";

export type ThemePref = "light" | "dark" | "system";

export type WindowState = { x: number; y: number; width: number; height: number; maximized: boolean };

export type AppConfig = {
  theme: ThemePref;
  sidebarCollapsed: boolean;
  window?: WindowState;
  instalasiId?: string;
  pembaruan?: { dari: string; ke: string; catatan: string; backup: string; waktu: string };
  printer?: PengaturanPrinter;
};

const file = path.join(paths.config, "config.json");
const defaults: AppConfig = { theme: "light", sidebarCollapsed: false };

let cache: AppConfig | null = null;

function isTheme(v: unknown): v is ThemePref {
  return v === "light" || v === "dark" || v === "system";
}

export function readConfig(): AppConfig {
  if (cache) return cache;
  let raw: Partial<AppConfig> = {};
  if (existsSync(file)) {
    try {
      raw = JSON.parse(readFileSync(file, "utf8")) as Partial<AppConfig>;
    } catch {
      raw = {};
    }
  }
  cache = {
    theme: isTheme(raw.theme) ? raw.theme : defaults.theme,
    sidebarCollapsed: typeof raw.sidebarCollapsed === "boolean" ? raw.sidebarCollapsed : defaults.sidebarCollapsed,
    window: raw.window,
    instalasiId: typeof raw.instalasiId === "string" ? raw.instalasiId : undefined,
    pembaruan: raw.pembaruan,
    printer: raw.printer ? rapikanPengaturanPrinter(raw.printer) : undefined,
  };
  return cache;
}

export function updateConfig(patch: Partial<AppConfig>) {
  const next = { ...readConfig(), ...patch };
  mkdirSync(paths.config, { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2));
  renameSync(tmp, file);
  cache = next;
  return next;
}

/** Praktik baru memakai identitas instalasi baru; pengaturan lain (tema, jendela, printer) tetap. */
export function gantiInstalasiId() {
  return updateConfig({ instalasiId: randomUUID() }).instalasiId as string;
}
