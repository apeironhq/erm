import "server-only";
import { DomainError } from "@/lib/errors";

export class MainRpcError extends Error {
  constructor(
    public kode: string | null,
    message: string,
  ) {
    super(message);
    this.name = "MainRpcError";
  }
}

async function call<T>(method: string, params: Record<string, unknown>, timeoutMs = 10_000): Promise<T> {
  const url = process.env.BD_MAIN_RPC_URL;
  const token = process.env.BD_MAIN_RPC_TOKEN;
  if (!url || !token) throw new MainRpcError(null, "Saluran ke proses utama tidak tersedia");
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = (await res.json()) as { result?: T; error?: string; kode?: string };
  if (!res.ok || body.result === undefined)
    throw new MainRpcError(body.kode ?? null, body.error ?? "Proses utama menolak permintaan");
  return body.result;
}

export function keDomain(err: unknown): never {
  if (err instanceof MainRpcError && err.kode) {
    const field = err.kode === "PERLU_SANDI" || err.kode === "KUNCI_SALAH" ? { sandiBackup: err.message } : undefined;
    throw new DomainError("VALIDASI", err.message, field);
  }
  throw err;
}

export function dpapiEncrypt(text: string) {
  return call<string>("dpapi.encrypt", { text });
}

export function dpapiDecrypt(data: string) {
  return call<string>("dpapi.decrypt", { data });
}

export function aturLayarPasien(aktif: boolean) {
  return call<boolean>("layar.pasien", { aktif });
}

export type JenisBackup = "HARIAN" | "MANUAL" | "PRE_RESTORE" | "PRE_UPDATE";

export type HasilBackupMain = {
  lokasi: string;
  ukuran: number;
  checksum: string;
  schemaVersion: string;
  dimulaiAt: string;
};

export type InfoBackupMain = {
  folderBawaan: string;
  folder: string;
  ruangKosong: number | null;
  satuDriveDenganData: boolean;
};

export type RestoreSiapMain = {
  database: string;
  header: { appVersion: string; schemaVersion: string; createdAt: string; jenis: JenisBackup; instalasiSama: boolean };
};

export type PerlindunganDiskMain = { drive: string; aktif: boolean | null };

/** Status BitLocker drive tempat data aplikasi disimpan (B-05). */
export function perlindunganDisk() {
  return call<PerlindunganDiskMain>("disk.perlindungan", {}, 20_000);
}

export type RuangDiskMain = { drive: string; bebas: number };

/** Ruang kosong drive data aplikasi, untuk peringatan di status bar (A-11). */
export function ruangDiskData() {
  return call<RuangDiskMain>("disk.ruang", {}, 10_000);
}

export function infoBackup(folder: string | null) {
  return call<InfoBackupMain>("backup.info", { folder });
}

export function buatBackupMain(jenis: JenisBackup, folder: string | null) {
  return call<HasilBackupMain>("backup.buat", { jenis, folder }, 30 * 60_000);
}

export function hapusBerkasBackup(berkas: string) {
  return call<boolean>("backup.hapus", { berkas });
}

export function siapkanRestoreMain(berkas: string, sandi: string | null) {
  return call<RestoreSiapMain>("restore.siapkan", { berkas, sandi }, 60 * 60_000);
}

export function batalRestoreMain() {
  return call<boolean>("restore.batal", {}, 60_000);
}

export function mulaiPraktikBaruMain(sandi: string) {
  return call<{ mulai: boolean }>("praktik.mulai", { sandi }, 60_000);
}

export function terapkanRestoreMain(preRestore: boolean) {
  return call<{ preRestore: HasilBackupMain | null }>("restore.terapkan", { preRestore }, 30 * 60_000);
}
