import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import type { TestProject } from "vitest/node";
import { applyMigrations } from "../../electron/services/migrations";

const root = path.resolve(import.meta.dirname, "..", "..");
const bin = path.join(root, "vendor", "pgsql", "bin");
const exe = (n: string) => path.join(bin, `${n}.exe`);

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const a = s.address();
      const p = typeof a === "object" && a ? a.port : 0;
      s.close(() => resolve(p));
    });
  });
}

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "bd-it-"));
  const data = path.join(dir, "pg");
  const pw = path.join(dir, "pw");
  writeFileSync(pw, "rahasia-uji");
  execFileSync(
    exe("initdb"),
    ["-D", data, "-U", "uji", "--auth=scram-sha-256", `--pwfile=${pw}`, "--encoding=UTF8", "--no-locale"],
    {
      stdio: "ignore",
    },
  );
  writeFileSync(path.join(data, "pg_hba.conf"), "host all all 127.0.0.1/32 scram-sha-256\n");
  const port = await freePort();
  appendFileSync(
    path.join(data, "postgresql.conf"),
    `\nlisten_addresses = '127.0.0.1'\nunix_socket_directories = ''\nport = ${port}\ntimezone = 'UTC'\n`,
  );
  const start = spawnSync(exe("pg_ctl"), ["start", "-D", data, "-l", path.join(dir, "pg.log"), "-w"], {
    stdio: "ignore",
  });
  if (start.status !== 0) throw new Error("PostgreSQL uji gagal dijalankan");
  const url = `postgresql://uji:rahasia-uji@127.0.0.1:${port}/postgres`;
  await applyMigrations(url, path.join(root, "prisma", "migrations"), () => {});
  project.provide("databaseUrl", url);
  return () => {
    spawnSync(exe("pg_ctl"), ["stop", "-D", data, "-m", "fast", "-w"], { stdio: "ignore" });
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  };
}
