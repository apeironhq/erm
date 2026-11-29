import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";

type Tx = Prisma.TransactionClient;

export type CatatanAudit = {
  aksi: string;
  entitas?: string;
  entitasId?: string;
  ringkasan?: Record<string, unknown>;
};

const LOCK_KEY = 727201;

function kanonik(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(kanonik);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, kanonik((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

export function hitungHashAudit(
  prevHash: string | null,
  waktu: Date,
  aksi: string,
  entitas: string | null,
  entitasId: string | null,
  ringkasan: unknown,
) {
  const payload = JSON.stringify([
    prevHash ?? "",
    waktu.toISOString(),
    aksi,
    entitas ?? "",
    entitasId ?? "",
    kanonik(ringkasan),
  ]);
  return createHash("sha256").update(payload).digest("hex");
}

export async function tulisAudit(tx: Tx, c: CatatanAudit) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
  const last = await tx.auditLog.findFirst({ orderBy: { seq: "desc" }, select: { hash: true } });
  const waktu = new Date();
  const ringkasan = c.ringkasan ?? {};
  const hash = hitungHashAudit(last?.hash ?? null, waktu, c.aksi, c.entitas ?? null, c.entitasId ?? null, ringkasan);
  await tx.auditLog.create({
    data: {
      waktu,
      aksi: c.aksi,
      entitas: c.entitas ?? null,
      entitasId: c.entitasId ?? null,
      ringkasan: ringkasan as Prisma.InputJsonValue,
      prevHash: last?.hash ?? null,
      hash,
    },
  });
}

export function catatAudit(c: CatatanAudit) {
  return db.$transaction((tx) => tulisAudit(tx, c));
}

type KlienAudit = Pick<typeof db, "auditLog">;

export async function verifikasiRantaiAudit(
  klien: KlienAudit = db,
): Promise<{ utuh: boolean; jumlah: number; rusakDiSeq?: string }> {
  let prev: string | null = null;
  let jumlah = 0;
  let cursor: bigint | undefined;
  for (;;) {
    const batch = await klien.auditLog.findMany({
      orderBy: { seq: "asc" },
      take: 1000,
      ...(cursor !== undefined ? { cursor: { seq: cursor }, skip: 1 } : {}),
    });
    if (batch.length === 0) break;
    for (const r of batch) {
      const expected = hitungHashAudit(prev, r.waktu, r.aksi, r.entitas, r.entitasId, r.ringkasan);
      if (r.prevHash !== prev || r.hash !== expected) return { utuh: false, jumlah, rusakDiSeq: r.seq.toString() };
      prev = r.hash;
      jumlah++;
    }
    cursor = batch[batch.length - 1].seq;
  }
  return { utuh: true, jumlah };
}
