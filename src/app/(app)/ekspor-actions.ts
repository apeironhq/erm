"use server";

import { gagal, type ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { perluKonfirmasi, permintaanEksporSchema } from "@/lib/ekspor";
import { sesiAksi } from "@/server/auth/guard";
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

/**
 * Menyetujui permintaan ekspor dengan sesi login dokter yang aktif. Berkas baru dibuat setelah pengguna memilih
 * lokasi simpan di jendela Windows. Data sensitif lintas pasien wajib dikonfirmasi, tanpa kata sandi ulang.
 */
export async function aksiSiapkanEkspor(
  input: unknown,
  dikonfirmasi: boolean,
): Promise<ActionState & { token?: string; nama?: string; laporan?: boolean }> {
  try {
    await sesiAksi();
    const p = urai(input);
    if (perluKonfirmasi(p) && dikonfirmasi !== true)
      throw new DomainError("VALIDASI", "Konfirmasi ekspor data sensitif terlebih dahulu.", {
        konfirmasi: "Centang konfirmasi untuk melanjutkan",
      });
    // Laporan PDF dibuka di pratinjau dokumen; berkas disimpan dari sana lewat dialog Windows.
    if (p.format === "pdf") return { ok: true, ...siapkanLaporan(p), laporan: true };
    return { ok: true, ...(await siapkanEkspor(p)) };
  } catch (err) {
    return gagal(err);
  }
}
