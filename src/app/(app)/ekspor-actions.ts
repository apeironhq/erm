"use server";

import { gagal, type ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { perluSandi, permintaanEksporSchema } from "@/lib/ekspor";
import { sesiAksi } from "@/server/auth/guard";
import { resetGagal, verifikasiPasswordDokter } from "@/server/auth/service";
import { db } from "@/server/db";
import { siapkanLaporan } from "@/server/ekspor/laporan";
import { hitungEkspor, siapkanEkspor } from "@/server/ekspor/service";

function urai(input: unknown) {
  const p = permintaanEksporSchema.safeParse(input);
  if (!p.success) throw new DomainError("VALIDASI", p.error.issues[0]?.message ?? "Permintaan ekspor tidak valid.");
  return p.data;
}

export async function aksiHitungEkspor(input: unknown): Promise<ActionState & { baris?: number; pasien?: number }> {
  try {
    await sesiAksi();
    return { ok: true, ...(await hitungEkspor(urai(input))) };
  } catch (err) {
    return gagal(err);
  }
}

/** Menyetujui permintaan ekspor. Berkas baru dibuat setelah pengguna memilih lokasi simpan di jendela Windows. */
export async function aksiSiapkanEkspor(
  input: unknown,
  password: string,
): Promise<ActionState & { token?: string; nama?: string; laporan?: boolean }> {
  try {
    await sesiAksi();
    const p = urai(input);
    if (perluSandi(p)) {
      if (!password) throw new DomainError("KREDENSIAL", "Masukkan kata sandi.", { password: "Masukkan kata sandi" });
      await verifikasiPasswordDokter(password, "ekspor.autentikasi_gagal");
      await db.$transaction((tx) => resetGagal(tx));
    }
    // Laporan PDF dibuka di pratinjau dokumen; berkas disimpan dari sana lewat dialog Windows.
    if (p.format === "pdf") return { ok: true, ...siapkanLaporan(p), laporan: true };
    return { ok: true, ...(await siapkanEkspor(p)) };
  } catch (err) {
    return gagal(err);
  }
}
