"use server";

import { z } from "zod";
import { gagal, type ActionState } from "@/lib/action-state";
import { isFdiValid } from "@/lib/odontogram";
import { sesiAksi } from "@/server/auth/guard";
import {
  aturStatusGigi,
  hapusTemuan,
  pilihDentisi,
  salinBaseline,
  tambahTemuan,
  ubahCatatanTemuan,
  type DataOdontogram,
} from "@/server/pemeriksaan/odontogram";

export type HasilOdontogram = ActionState & { odontogram?: DataOdontogram };

const fdi = z.number().int().refine(isFdiValid, "Nomor gigi tidak valid");
const id = z.string().uuid();
const catatan = z
  .string()
  .max(500, "Catatan maksimal 500 karakter")
  .transform((v) => (v.trim() === "" ? null : v.trim()));

async function jalankan(fn: () => Promise<DataOdontogram>): Promise<HasilOdontogram> {
  try {
    await sesiAksi();
    return { ok: true, odontogram: await fn() };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiPilihDentisi(pemeriksaanId: string, dentisi: string) {
  return jalankan(() =>
    pilihDentisi(id.parse(pemeriksaanId), z.enum(["PERMANEN", "SULUNG", "CAMPURAN"]).parse(dentisi)),
  );
}

export async function aksiStatusGigi(pemeriksaanId: string, gigi: number, status: string) {
  return jalankan(() =>
    aturStatusGigi(
      id.parse(pemeriksaanId),
      fdi.parse(gigi),
      z.enum(["BELUM_DIPERIKSA", "NORMAL", "ADA_TEMUAN"]).parse(status),
    ),
  );
}

export async function aksiTambahTemuan(
  pemeriksaanId: string,
  input: { fdi: number; permukaan: string; kondisiId: number; catatan: string },
) {
  return jalankan(() =>
    tambahTemuan(id.parse(pemeriksaanId), {
      fdi: fdi.parse(input.fdi),
      permukaan: z.enum(["M", "D", "O_I", "B_L", "L_P", "UTUH"]).parse(input.permukaan),
      kondisiId: z.number().int().positive().parse(input.kondisiId),
      catatan: catatan.parse(input.catatan),
    }),
  );
}

export async function aksiUbahCatatanTemuan(pemeriksaanId: string, temuanId: string, teks: string) {
  return jalankan(() => ubahCatatanTemuan(id.parse(pemeriksaanId), id.parse(temuanId), catatan.parse(teks)));
}

export async function aksiHapusTemuan(pemeriksaanId: string, temuanId: string) {
  return jalankan(() => hapusTemuan(id.parse(pemeriksaanId), id.parse(temuanId)));
}

export async function aksiSalinBaseline(pemeriksaanId: string, dariVersiId: string) {
  return jalankan(() => salinBaseline(id.parse(pemeriksaanId), id.parse(dariVersiId)));
}
