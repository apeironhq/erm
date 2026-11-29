import { safeStorage } from "electron";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { paths } from "../paths";

const file = path.join(paths.config, "secrets.json");

function readAll(): Record<string, string> {
  if (!existsSync(file)) return {};
  return JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
}

function writeAll(data: Record<string, string>) {
  mkdirSync(paths.config, { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2));
  renameSync(tmp, file);
}

export function getOrCreateSecret(name: string, create: () => string): string {
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Penyimpanan rahasia Windows (DPAPI) tidak tersedia");
  const all = readAll();
  const stored = all[name];
  if (stored) return safeStorage.decryptString(Buffer.from(stored, "base64"));
  const value = create();
  all[name] = safeStorage.encryptString(value).toString("base64");
  writeAll(all);
  return value;
}
