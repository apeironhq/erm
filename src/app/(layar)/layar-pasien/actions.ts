"use server";

import { z } from "zod";
import { gagal, type ActionState } from "@/lib/action-state";
import { keputusanSchema, tandaTanganSchema } from "@/lib/schemas/consent";
import { sesiLayarPasien } from "@/server/auth/guard";
import { catatKeputusan, selesaiLayarPasien } from "@/server/consent/service";
import { aturLayarPasien } from "@/server/main-bridge";

const id = z.string().uuid();

export async function aksiKeputusanPasien(
  consentId: string,
  revisi: number,
  input: { keputusan: string },
  tandaTangan: unknown,
): Promise<ActionState & { diputuskanAt?: string }> {
  try {
    await sesiLayarPasien(id.parse(consentId));
    const ttd = tandaTangan === null ? null : tandaTanganSchema.parse(tandaTangan);
    const hasil = await catatKeputusan(
      consentId,
      z.number().int().positive().parse(revisi),
      keputusanSchema.parse({ keputusan: input.keputusan, alasan: "" }),
      "LAYAR_PASIEN",
      ttd
        ? {
            png: Buffer.from(ttd.png.slice("data:image/png;base64,".length), "base64"),
            strokes: ttd.strokes,
            lebar: ttd.lebar,
            tinggi: ttd.tinggi,
          }
        : null,
    );
    return { ok: true, diputuskanAt: hasil.diputuskanAt ?? undefined };
  } catch (err) {
    return gagal(err);
  }
}

/**
 * Mengakhiri layar pasien dan kembali ke rekam medis. Otorisasinya sesi login dokter yang masih aktif (sesi ini
 * sedang dalam mode layar pasien untuk consent tersebut); tidak ada kata sandi ulang. Tercatat di audit.
 */
export async function aksiKembaliKeDokter(consentId: string): Promise<ActionState & { pemeriksaanId?: string }> {
  try {
    const s = await sesiLayarPasien(id.parse(consentId));
    const pemeriksaanId = await selesaiLayarPasien(s.id);
    await aturLayarPasien(false).catch(() => false);
    return { ok: true, pemeriksaanId: pemeriksaanId ?? undefined };
  } catch (err) {
    return gagal(err);
  }
}
