import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { paths } from "./paths";

let ready = false;
const file = path.join(paths.logs, "main.log");

export function log(scope: string, message: string) {
  if (!ready) {
    mkdirSync(paths.logs, { recursive: true });
    ready = true;
  }
  const line = `${new Date().toISOString()} [${scope}] ${message}\n`;
  try {
    appendFileSync(file, line);
  } catch {}
  if (!paths.isPackaged) process.stdout.write(line);
}

export function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}
