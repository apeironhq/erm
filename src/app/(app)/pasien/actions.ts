"use server";

import { revalidatePath } from "next/cache";
import { gagal, type ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { pasienSchema } from "@/lib/schemas/pasien";
import { sesiAksi } from "@/server/auth/guard";
import { buatPasien, DuplikatError, ubahPasien, ubahStatusAktif, type KandidatDuplikat } from "@/server/pasien/service";

export type SimpanPasienState = ActionState & { duplikat?: KandidatDuplikat[]; id?: string };

export type SimpanPasienInput = {
  mode: "buat" | "ubah";
  id?: string;
  revisi?: number;
  alasan?: string;
  konfirmasiDuplikat: boolean;
  nilai: Record<string, string>;
};

export async function aksiSimpanPasien(input: SimpanPasienInput): Promise<SimpanPasienState> {
  try {
    await sesiAksi();
    const data = pasienSchema.parse(input.nilai);
    if (input.mode === "buat") {
      const p = await buatPasien(data, { konfirmasiDuplikat: input.konfirmasiDuplikat });
      revalidatePath("/pasien");
      return { ok: true, id: p.id };
    }
    if (!input.id || !input.revisi) throw new DomainError("TIDAK_DITEMUKAN");
    await ubahPasien(input.id, input.revisi, data, {
      alasan: input.alasan?.trim() || null,
      konfirmasiDuplikat: input.konfirmasiDuplikat,
    });
    revalidatePath("/pasien");
    revalidatePath(`/pasien/${input.id}`);
    return { ok: true, id: input.id };
  } catch (err) {
    if (err instanceof DuplikatError) return { error: err.message, duplikat: err.kandidat };
    return gagal(err);
  }
}

export async function aksiUbahStatusPasien(id: string, aktif: boolean, alasan: string): Promise<ActionState> {
  try {
    await sesiAksi();
    await ubahStatusAktif(id, aktif, alasan || null);
    revalidatePath("/pasien");
    revalidatePath(`/pasien/${id}`);
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}
