"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { gagal, type ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/errors";
import { pasienSchema, STATUS_INFO, type StatusInfo } from "@/lib/schemas/pasien";
import { drafSchema, type DrafInput } from "@/lib/schemas/pemeriksaan";
import { sesiAksi } from "@/server/auth/guard";
import { ambilPasien, ubahPasien } from "@/server/pasien/service";
import { buatPemeriksaan, simpanDraf } from "@/server/pemeriksaan/service";

export async function aksiBuatPemeriksaan(pasienId: string, clientRequestId: string): Promise<ActionState> {
  let id: string;
  try {
    await sesiAksi();
    ({ id } = await buatPemeriksaan(pasienId, clientRequestId));
  } catch (err) {
    return gagal(err);
  }
  revalidatePath("/rekam-medis");
  redirect(`/rekam-medis/${id}`);
}

export type HasilSimpanDraf = ActionState & { revisi?: number; disimpanAt?: string; konflik?: boolean };

export async function aksiSimpanDraf(
  pemeriksaanId: string,
  revisi: number,
  input: DrafInput,
): Promise<HasilSimpanDraf> {
  try {
    await sesiAksi();
    const data = drafSchema.parse(input);
    const r = await simpanDraf(pemeriksaanId, revisi, data);
    return { ok: true, ...r };
  } catch (err) {
    if (err instanceof DomainError && err.code === "KONFLIK_REVISI") return { error: err.message, konflik: true };
    return gagal(err);
  }
}

export type RiwayatPatch = {
  alergiStatus: StatusInfo;
  alergi: string;
  riwayatPenyakitStatus: StatusInfo;
  riwayatPenyakit: string;
};

export async function aksiPerbaruiRiwayatPasien(
  pemeriksaanId: string,
  pasienId: string,
  revisiPasien: number,
  patch: RiwayatPatch,
): Promise<ActionState & { revisi?: number }> {
  try {
    await sesiAksi();
    if (!STATUS_INFO.includes(patch.alergiStatus) || !STATUS_INFO.includes(patch.riwayatPenyakitStatus)) {
      throw new DomainError("VALIDASI");
    }
    const p = await ambilPasien(pasienId);
    if (!p) throw new DomainError("TIDAK_DITEMUKAN");
    const data = pasienSchema.parse({
      nama: p.nama,
      nomorRmManual: "",
      nik: p.nik ?? "",
      tempatLahir: p.tempatLahir ?? "",
      tanggalLahir: p.tanggalLahir,
      jenisKelamin: p.jenisKelamin ?? "",
      alamat: p.alamat ?? "",
      agama: p.agama ?? "",
      pekerjaan: p.pekerjaan ?? "",
      statusPernikahan: p.statusPernikahan ?? "",
      kontak: p.kontak ?? "",
      jenisPasienId: String(p.jenisPasienId),
      ...patch,
    });
    await ubahPasien(pasienId, revisiPasien, data, {
      alasan: "Diperbarui saat pemeriksaan",
      konfirmasiDuplikat: true,
      sumber: "WORKSPACE",
      pemeriksaanId,
    });
    const baru = await ambilPasien(pasienId);
    revalidatePath(`/pasien/${pasienId}`);
    return { ok: true, revisi: baru?.revisi };
  } catch (err) {
    return gagal(err);
  }
}
