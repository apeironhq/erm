import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";

export const SESSION_COOKIE = "bd_sesi";
const TOUCH_MS = 30_000;

type Tx = Prisma.TransactionClient;

export type StatusSesi =
  | { status: "tidak-ada" }
  | { status: "terkunci"; id: string }
  | { status: "aktif"; id: string; idleMenit: number; modePasien: string | null };

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function buatSesi(tx: Tx) {
  const token = randomBytes(32).toString("base64url");
  await tx.sesi.updateMany({
    where: { berakhirAt: null },
    data: { berakhirAt: new Date(), alasanBerakhir: "digantikan" },
  });
  const sesi = await tx.sesi.create({ data: { tokenHash: hashToken(token) } });
  return { token, id: sesi.id };
}

export async function pasangCookieSesi(token: string) {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "strict", path: "/", secure: false });
}

export async function hapusCookieSesi() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function bacaSesi(): Promise<StatusSesi> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return { status: "tidak-ada" };
  const sesi = await db.sesi.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!sesi || sesi.berakhirAt) return { status: "tidak-ada" };
  if (sesi.dikunciAt) return { status: "terkunci", id: sesi.id };
  const profil = await db.profilPraktik.findUnique({ where: { id: 1 }, select: { idleMenit: true } });
  const idleMenit = profil?.idleMenit ?? 10;
  const now = Date.now();
  const diam = now - sesi.aktivitasTerakhirAt.getTime();
  if (diam > idleMenit * 60_000) {
    await db.sesi.update({ where: { id: sesi.id }, data: { dikunciAt: new Date(now) } });
    return { status: "terkunci", id: sesi.id };
  }
  if (diam > TOUCH_MS) {
    await db.sesi.update({ where: { id: sesi.id }, data: { aktivitasTerakhirAt: new Date(now) } });
  }
  return { status: "aktif", id: sesi.id, idleMenit, modePasien: sesi.modePasienConsentId };
}

export async function tandaiAktivitas(id: string) {
  await db.sesi.update({ where: { id }, data: { aktivitasTerakhirAt: new Date() } });
}
