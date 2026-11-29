import path from "node:path";
import { Client } from "pg";
import { inject } from "vitest";
import { applyMigrations } from "../../electron/services/migrations";

export async function siapkanDatabase(nama: string) {
  const server = inject("databaseUrl");
  const admin = new Client({ connectionString: server });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${nama}"`);
    await admin.query(`CREATE DATABASE "${nama}" TEMPLATE template0 ENCODING 'UTF8'`);
  } finally {
    await admin.end();
  }
  const url = server.replace(/\/[^/]+$/, `/${nama}`);
  await applyMigrations(url, path.resolve(import.meta.dirname, "..", "..", "prisma", "migrations"), () => {});
  process.env.DATABASE_URL = url;
  return url;
}
