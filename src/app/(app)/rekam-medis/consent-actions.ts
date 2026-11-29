"use server";

import { z } from "zod";
import { gagal, type ActionState } from "@/lib/action-state";
import { drafConsentSchema, keputusanSchema, type DrafConsentInput } from "@/lib/schemas/consent";
import { sesiAksi } from "@/server/auth/guard";
import {
  buatDrafConsent,
  buatPenarikan,
  catatKeputusan,
  daftarConsent,
  hapusDrafConsent,
  mulaiLayarPasien,
  simpanDrafConsent,
  type DataConsent,
} from "@/server/consent/service";
import { aturLayarPasien } from "@/server/main-bridge";

export type HasilConsent = ActionState & { daftar?: DataConsent[]; consentId?: string };

const id = z.string().uuid();

async function jalankan(pemeriksaanId: string, fn: () => Promise<string | void>): Promise<HasilConsent> {
  try {
    await sesiAksi();
    const consentId = (await fn()) ?? undefined;
    return { ok: true, consentId, daftar: await daftarConsent(id.parse(pemeriksaanId)) };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiBuatConsent(pemeriksaanId: string) {
  return jalankan(pemeriksaanId, async () => (await buatDrafConsent(id.parse(pemeriksaanId))).id);
}

export async function aksiSimpanConsent(
  pemeriksaanId: string,
  consentId: string,
  revisi: number,
  data: DrafConsentInput,
) {
  return jalankan(pemeriksaanId, async () => {
    await simpanDrafConsent(
      id.parse(consentId),
      z.number().int().positive().parse(revisi),
      drafConsentSchema.parse(data),
    );
  });
}

export async function aksiHapusConsent(pemeriksaanId: string, consentId: string) {
  return jalankan(pemeriksaanId, () => hapusDrafConsent(id.parse(consentId)));
}

export async function aksiBuatPenarikan(pemeriksaanId: string, consentId: string) {
  return jalankan(pemeriksaanId, async () => (await buatPenarikan(id.parse(consentId))).id);
}

export async function aksiCatatKeputusan(
  pemeriksaanId: string,
  consentId: string,
  revisi: number,
  input: { keputusan: string; alasan: string },
) {
  return jalankan(pemeriksaanId, async () => {
    await catatKeputusan(
      id.parse(consentId),
      z.number().int().positive().parse(revisi),
      keputusanSchema.parse(input),
      "WORKSPACE",
      null,
    );
  });
}

export async function aksiMulaiLayarPasien(consentId: string): Promise<ActionState> {
  try {
    const s = await sesiAksi();
    await mulaiLayarPasien(s.id, id.parse(consentId));
    await aturLayarPasien(true).catch(() => false);
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}
