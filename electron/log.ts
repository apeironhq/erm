import { appendFileSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { paths } from "./paths";
import { putarLog } from "./services/putar-log";

let ready = false;
let galatTercatat = false;
const file = path.join(paths.logs, "main.log");
// Dipakai hanya jika main.log tidak bisa ditulis, supaya penyebabnya tetap meninggalkan jejak.
export const berkasGalatLog = path.join(os.tmpdir(), "BrinaDental-log-galat.log");

function catatGalatTulis(err: unknown, line: string) {
  const sekali = !galatTercatat;
  galatTercatat = true;
  const pesan = sekali
    ? `${new Date().toISOString()} [log] gagal menulis ${file} (pid ${process.pid}, argv ${process.argv.slice(1).join(" ")}): ${errorMessage(err)}\n${line}`
    : line;
  try {
    appendFileSync(berkasGalatLog, pesan);
  } catch {}
  if (sekali) process.stderr.write(pesan);
}

export function log(scope: string, message: string) {
  const line = `${new Date().toISOString()} [${scope}] ${message}\n`;
  try {
    if (!ready) {
      mkdirSync(paths.logs, { recursive: true });
      putarLog(file);
      ready = true;
    }
    appendFileSync(file, line);
  } catch (err) {
    catatGalatTulis(err, line);
  }
  if (!paths.isPackaged) process.stdout.write(line);
}

export function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}
