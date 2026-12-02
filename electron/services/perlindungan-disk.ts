import { execFile } from "node:child_process";
import path from "node:path";

/** Status BitLocker drive data: true aktif, false mati, null tidak dapat dipastikan. */
export type PerlindunganDisk = { drive: string; aktif: boolean | null };

const SIMPAN_MS = 10 * 60_000;
let simpanan: { nilai: PerlindunganDisk; at: number } | null = null;

/**
 * Membaca properti Shell `System.Volume.BitLockerProtection` tanpa hak administrator
 * (manage-bde dan Get-BitLockerVolume memerlukannya). Nilai 1 berarti aktif dan 2 berarti mati;
 * nilai lain (misalnya drive yang tidak mendukung BitLocker) tidak dianggap selesai maupun gagal.
 */
export async function perlindunganDisk(folderData: string): Promise<PerlindunganDisk> {
  if (simpanan && Date.now() - simpanan.at < SIMPAN_MS) return simpanan.nilai;
  const drive = path.parse(path.resolve(folderData)).root;
  let aktif: boolean | null = null;
  if (process.platform === "win32" && /^[A-Za-z]:\\$/.test(drive)) {
    const keluaran = await new Promise<string | null>((resolve) => {
      execFile(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `(New-Object -ComObject Shell.Application).NameSpace('${drive}').Self.ExtendedProperty('System.Volume.BitLockerProtection')`,
        ],
        { windowsHide: true, timeout: 15_000 },
        (err, stdout) => resolve(err ? null : stdout.trim()),
      );
    });
    aktif = keluaran === "1" ? true : keluaran === "2" ? false : null;
  }
  const nilai = { drive: drive.replace(/\\$/, ""), aktif };
  simpanan = { nilai, at: Date.now() };
  return nilai;
}
