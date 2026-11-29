"use server";

import { z } from "zod";
import { gagal, type ActionState } from "@/lib/action-state";
import type { ItemKelengkapan } from "@/lib/kelengkapan";
import { alasanSchema, pembayaranSchema, type PembayaranInput } from "@/lib/schemas/pembayaran";
import { sesiAksi } from "@/server/auth/guard";
import { hapusPembayaran, simpanPembayaran, type DataPembayaran } from "@/server/pembayaran/service";
import {
  batalkanPemeriksaan,
  buangKoreksi,
  buatKoreksi,
  finalisasiPemeriksaan,
  kelengkapanPemeriksaan,
  perbandinganKoreksi,
  sahkanKoreksi,
  type PerubahanBagian,
} from "@/server/pemeriksaan/pengesahan";

const id = z.string().uuid();
const revisi = z.number().int().nonnegative();

function alasan(v: string) {
  const r = alasanSchema.safeParse(v);
  if (!r.success) throw new z.ZodError(r.error.issues.map((i) => ({ ...i, path: ["alasan"] })));
  return r.data;
}

export async function aksiTinjauPengesahan(
  pemeriksaanId: string,
): Promise<ActionState & { kelengkapan?: ItemKelengkapan[]; perubahan?: PerubahanBagian[] | null }> {
  try {
    await sesiAksi();
    const pid = id.parse(pemeriksaanId);
    const [kelengkapan, perubahan] = await Promise.all([kelengkapanPemeriksaan(pid), perbandinganKoreksi(pid)]);
    return { ok: true, kelengkapan: kelengkapan ?? [], perubahan };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiFinalisasi(pemeriksaanId: string, rev: number): Promise<ActionState> {
  try {
    await sesiAksi();
    await finalisasiPemeriksaan(id.parse(pemeriksaanId), revisi.parse(rev));
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiBuatKoreksi(pemeriksaanId: string, teks: string): Promise<ActionState> {
  try {
    await sesiAksi();
    await buatKoreksi(id.parse(pemeriksaanId), alasan(teks));
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiSahkanKoreksi(pemeriksaanId: string, rev: number): Promise<ActionState> {
  try {
    await sesiAksi();
    await sahkanKoreksi(id.parse(pemeriksaanId), revisi.parse(rev));
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiBuangKoreksi(pemeriksaanId: string): Promise<ActionState> {
  try {
    await sesiAksi();
    await buangKoreksi(id.parse(pemeriksaanId));
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiBatalkan(pemeriksaanId: string, teks: string): Promise<ActionState> {
  try {
    await sesiAksi();
    await batalkanPemeriksaan(id.parse(pemeriksaanId), alasan(teks));
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}

export async function aksiSimpanPembayaran(
  pemeriksaanId: string,
  rev: number,
  input: PembayaranInput,
  teksAlasan: string | null,
): Promise<ActionState & { pembayaran?: DataPembayaran; konflik?: boolean }> {
  try {
    await sesiAksi();
    const p = await simpanPembayaran(
      id.parse(pemeriksaanId),
      revisi.parse(rev),
      pembayaranSchema.parse(input),
      teksAlasan === null ? null : alasan(teksAlasan),
    );
    return { ok: true, pembayaran: p };
  } catch (err) {
    const r = gagal(err);
    return { ...r, konflik: r.error?.includes("diubah di tempat lain") };
  }
}

export async function aksiHapusPembayaran(
  pemeriksaanId: string,
  rev: number,
  teksAlasan: string | null,
): Promise<ActionState> {
  try {
    await sesiAksi();
    await hapusPembayaran(id.parse(pemeriksaanId), revisi.parse(rev), teksAlasan === null ? null : alasan(teksAlasan));
    return { ok: true };
  } catch (err) {
    return gagal(err);
  }
}
