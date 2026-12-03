import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { PostgresService } from "../../electron/services/postgres";

// Siklus hidup PostgreSQL tertanam: start, stop, start ulang, dan mati paksa. Memakai folder data sementara,
// tidak menyentuh database aplikasi yang sedang dipakai.
const binDir = path.resolve("vendor/pgsql/bin");
const dir = await mkdtemp(path.join(os.tmpdir(), "bd-pg-siklus-"));
const dataDir = path.join(dir, "pgdata");
const logDir = path.join(dir, "logs");
const password = "uji-siklus-" + Math.random().toString(36).slice(2);

function layanan() {
  return new PostgresService({
    binDir,
    dataDir,
    logFile: path.join(logDir, "postgres.log"),
    password,
    log: () => {},
  });
}

async function kueri(pg: PostgresService) {
  const client = new Client({ connectionString: pg.url("postgres") });
  await client.connect();
  try {
    const res = await client.query("SELECT 1 AS ok");
    return res.rows[0].ok as number;
  } finally {
    await client.end();
  }
}

function pidPostmaster() {
  return readFile(path.join(dataDir, "postmaster.pid"), "utf8").then((t) => Number(t.split(/\r?\n/)[0]));
}

const dihentikan: PostgresService[] = [];

afterAll(async () => {
  for (const pg of dihentikan) await pg.stop().catch(() => {});
  await rm(dir, { recursive: true, force: true });
});

describe("siklus hidup PostgreSQL", () => {
  it("start, kueri, dan stop berulang tanpa gagal", async () => {
    for (let i = 0; i < 3; i++) {
      const pg = layanan();
      dihentikan.push(pg);
      await pg.start();
      await pg.ensureDatabase("brinadental");
      expect(await kueri(pg)).toBe(1);
      await pg.stop();
    }
  }, 180_000);

  it("setelah mati paksa, start berikutnya tetap berhasil (postmaster.pid usang)", async () => {
    const pg = layanan();
    dihentikan.push(pg);
    await pg.start();
    expect(pg.prosesBerjalan()).toBe(true);
    const pid = await pidPostmaster();
    process.kill(pid, "SIGKILL");
    await new Promise((r) => setTimeout(r, 1500));
    expect(pg.prosesBerjalan()).toBe(false);

    const lagi = layanan();
    dihentikan.push(lagi);
    await lagi.start();
    expect(await kueri(lagi)).toBe(1);
    await lagi.stop();
  }, 120_000);

  it("pemulihan di tempat menyalakan ulang layanan yang mati", async () => {
    const pg = layanan();
    dihentikan.push(pg);
    await pg.start();
    process.kill(await pidPostmaster(), "SIGKILL");
    await new Promise((r) => setTimeout(r, 1500));
    expect(await pg.pulihkan()).toBe(true);
    expect(await kueri(pg)).toBe(1);
    await pg.stop();
  }, 120_000);
});
