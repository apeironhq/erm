import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { dilindungiDariHapus, hapusBerkasBackup } from "../../electron/services/backup";

describe("perlindungan arsip praktik dari penghapusan (T4)", () => {
  const root = path.resolve("C:/data/BrinaDental");

  it("menolak berkas di dalam folder arsip-praktik", () => {
    expect(dilindungiDariHapus(path.join(root, "arsip-praktik", "dokter-a", "a.bdbak"), root)).toBe(true);
    expect(dilindungiDariHapus(path.join(root, "ARSIP-PRAKTIK", "x.bdbak"), root)).toBe(true);
  });

  it("tidak menolak backup biasa, termasuk di folder backups", () => {
    expect(dilindungiDariHapus(path.join(root, "backups", "harian.bdbak"), root)).toBe(false);
    expect(dilindungiDariHapus(path.join("D:/Backup", "harian.bdbak"), root)).toBe(false);
  });

  it("tidak menganggap nama folder yang hanya berawalan sama sebagai arsip", () => {
    expect(dilindungiDariHapus(path.join(root, "arsip-praktik-lama", "x.bdbak"), root)).toBe(false);
  });

  it("tidak tertipu jalur yang memutar lewat '..'", () => {
    expect(dilindungiDariHapus(path.join(root, "backups", "..", "arsip-praktik", "x.bdbak"), root)).toBe(true);
  });
});

describe("hapus berkas backup (jalur yang dipakai IPC backup.hapus)", () => {
  it("menolak menghapus arsip praktik dan berkasnya tetap ada", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "bd-hapus-"));
    try {
      await mkdir(path.join(dir, "arsip-praktik"), { recursive: true });
      await mkdir(path.join(dir, "backups"), { recursive: true });
      const arsip = path.join(dir, "arsip-praktik", "arsip.bdbak");
      const biasa = path.join(dir, "backups", "harian.bdbak");
      await writeFile(arsip, "x");
      await writeFile(biasa, "x");

      await expect(hapusBerkasBackup(arsip, dir)).rejects.toMatchObject({ kode: "DILINDUNGI" });
      expect(existsSync(arsip)).toBe(true);

      await hapusBerkasBackup(biasa, dir);
      expect(existsSync(biasa)).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
