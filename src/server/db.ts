import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForDb = globalThis as unknown as { db?: PrismaClient };

function create() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL belum diatur");
  // keepAlive agar koneksi yang putus diam-diam (sleep, PostgreSQL dinyalakan ulang) cepat terdeteksi dan dibuang
  // dari pool, bukan dipakai ulang untuk kueri berikutnya.
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: 5, keepAlive: true, connectionTimeoutMillis: 15_000 }),
  });
}

export const db = globalForDb.db ?? create();

if (process.env.NODE_ENV !== "production") globalForDb.db = db;
