import path from "node:path";
import { describe, expect, it } from "vitest";
import { dilindungiDariHapus } from "../../electron/services/backup";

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
});
