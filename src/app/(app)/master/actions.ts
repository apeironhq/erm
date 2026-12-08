"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { gagal, type ActionState } from "@/lib/action-state";
import {
  jenisPasienSchema,
  kondisiBaruSchema,
  kondisiUbahSchema,
  masterTindakanSchema,
  type KondisiBaruInput,
  type MasterTindakanInput,
} from "@/lib/schemas/master";
import { sesiAksi } from "@/server/auth/guard";
import {
  buatKondisi,
  imporMasterTindakan,
  simpanJenisPasien,
  simpanMasterTindakan,
  ubahKondisi,
} from "@/server/master/service";

const idOpsional = z.number().int().positive().nullable();

async function jalankan(fn: () => Promise<unknown>): Promise<ActionState> {
  try {
    await sesiAksi();
    await fn();
    revalidatePath("/master");
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiSimpanMasterTindakan(
  id: number | null,
  input: Omit<MasterTindakanInput, "memerlukanConsent"> & { memerlukanConsent: boolean | null },
) {
  return jalankan(() => simpanMasterTindakan(idOpsional.parse(id), masterTindakanSchema.parse(input)));
}

export async function aksiImporMasterTindakan(
  teks: string,
): Promise<ActionState & { hasil?: Awaited<ReturnType<typeof imporMasterTindakan>> }> {
  try {
    await sesiAksi();
    const hasil = await imporMasterTindakan(z.string().parse(teks));
    revalidatePath("/master");
    return { ok: true, hasil };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiBuatKondisi(input: KondisiBaruInput) {
  return jalankan(() => buatKondisi(kondisiBaruSchema.parse(input)));
}

export async function aksiUbahKondisi(id: number, input: { nama: string; aktif: boolean }) {
  return jalankan(() => ubahKondisi(z.number().int().positive().parse(id), kondisiUbahSchema.parse(input)));
}

export async function aksiSimpanJenisPasien(id: number | null, input: { nama: string; aktif: boolean }) {
  return jalankan(() => simpanJenisPasien(idOpsional.parse(id), jenisPasienSchema.parse(input)));
}
