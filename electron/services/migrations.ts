import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";

export class MigrationError extends Error {
  constructor(
    public code: "CHECKSUM_MISMATCH" | "SCHEMA_NEWER" | "FAILED",
    message: string,
  ) {
    super(message);
  }
}

const TABLE = `CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id" VARCHAR(36) PRIMARY KEY NOT NULL,
  "checksum" VARCHAR(64) NOT NULL,
  "finished_at" TIMESTAMPTZ,
  "migration_name" VARCHAR(255) NOT NULL,
  "logs" TEXT,
  "rolled_back_at" TIMESTAMPTZ,
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
)`;

type Migration = { name: string; sql: string; checksum: string };

async function readMigrations(dir: string): Promise<Migration[]> {
  if (!existsSync(dir)) return [];
  const entries = (await readdir(dir, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  const result: Migration[] = [];
  for (const name of entries) {
    const file = path.join(dir, name, "migration.sql");
    if (!existsSync(file)) continue;
    const buf = await readFile(file);
    result.push({ name, sql: buf.toString("utf8"), checksum: createHash("sha256").update(buf).digest("hex") });
  }
  return result;
}

export async function applyMigrations(connectionString: string, dir: string, log: (m: string) => void) {
  const migrations = await readMigrations(dir);
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(TABLE);
    const applied = await client.query<{ migration_name: string; checksum: string }>(
      `SELECT migration_name, checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
    );
    const known = new Map(migrations.map((m) => [m.name, m]));
    for (const row of applied.rows) {
      const local = known.get(row.migration_name);
      if (!local) throw new MigrationError("SCHEMA_NEWER", "Database berasal dari versi aplikasi yang lebih baru");
      if (local.checksum !== row.checksum) {
        throw new MigrationError(
          "CHECKSUM_MISMATCH",
          `Migrasi ${row.migration_name} berbeda dari yang pernah diterapkan`,
        );
      }
    }
    const done = new Set(applied.rows.map((r) => r.migration_name));
    const pending = migrations.filter((m) => !done.has(m.name));
    if (pending.length === 0) return [];
    await client.query("BEGIN");
    try {
      for (const m of pending) {
        await client.query(m.sql);
        await client.query(
          `INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count) VALUES ($1, $2, $3, now(), 1)`,
          [randomUUID(), m.checksum, m.name],
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw new MigrationError(
        "FAILED",
        `Migrasi gagal dan dibatalkan: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    log(`migrasi diterapkan: ${pending.map((m) => m.name).join(", ")}`);
    return pending.map((m) => m.name);
  } finally {
    await client.end();
  }
}

export async function statusMigrasi(connectionString: string, dir: string) {
  const migrations = await readMigrations(dir);
  const client = new Client({ connectionString });
  await client.connect();
  try {
    const ada = await client.query<{ n: string | null }>(`SELECT to_regclass('"_prisma_migrations"')::text AS n`);
    const applied = ada.rows[0]?.n
      ? await client.query<{ migration_name: string }>(
          `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
        )
      : { rows: [] as { migration_name: string }[] };
    const done = new Set(applied.rows.map((r) => r.migration_name));
    const known = new Set(migrations.map((m) => m.name));
    const terbaru = [...done].sort().at(-1) ?? null;
    return {
      terbaru,
      tertunda: migrations.filter((m) => !done.has(m.name)).map((m) => m.name),
      lebihBaru: [...done].some((n) => !known.has(n)),
    };
  } finally {
    await client.end();
  }
}
