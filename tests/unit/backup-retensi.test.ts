import { describe, expect, it } from "vitest";
import {
  AMBANG_RUANG_DISK,
  backupTerlambat,
  formatUkuran,
  perluBackupHarian,
  pilihPraPembaruanDihapus,
  pilihUntukDihapus,
  pesanRuangKurang,
  ruangDiskKritis,
  ruangDiskRendah,
  SIMPAN_PRA_PEMBARUAN,
  type BerkasRetensi,
} from "@/lib/backup";

const hari = (n: number) => new Date(Date.UTC(2026, 10, 29, 3) - n * 86_400_000);

describe("retensi backup", () => {
  it("menyimpan N harian terbaru dan satu per minggu untuk M minggu", () => {
    const daftar: BerkasRetensi[] = Array.from({ length: 60 }, (_, i) => ({
      id: `h${i}`,
      jenis: "HARIAN",
      waktu: hari(i),
    }));
    const hapus = new Set(pilihUntukDihapus(daftar, { harian: 14, mingguan: 8 }));
    const simpan = daftar.filter((b) => !hapus.has(b.id));
    expect(simpan.slice(0, 14).map((b) => b.id)).toEqual(daftar.slice(0, 14).map((b) => b.id));
    expect(simpan.length).toBeGreaterThanOrEqual(14);
    expect(simpan.length).toBeLessThanOrEqual(14 + 8);
    expect(simpan.some((b) => b.waktu.getTime() < hari(56).getTime())).toBe(false);
  });

  it("tidak pernah menghapus backup manual atau sebelum pemulihan", () => {
    const daftar: BerkasRetensi[] = [
      ...Array.from({ length: 5 }, (_, i) => ({ id: `h${i}`, jenis: "HARIAN" as const, waktu: hari(i) })),
      { id: "m1", jenis: "MANUAL", waktu: hari(100) },
      { id: "p1", jenis: "PRE_RESTORE", waktu: hari(200) },
    ];
    const hapus = pilihUntukDihapus(daftar, { harian: 1, mingguan: 0 });
    expect(hapus).toEqual(["h1", "h2", "h3", "h4"]);
  });
});

describe("retensi backup sebelum pembaruan (B-07)", () => {
  it("menyimpan lima terbaru dan tidak menyentuh jenis lain", () => {
    const daftar: BerkasRetensi[] = [
      ...Array.from({ length: 8 }, (_, i) => ({ id: `u${i}`, jenis: "PRE_UPDATE" as const, waktu: hari(i) })),
      { id: "h0", jenis: "HARIAN", waktu: hari(30) },
      { id: "m0", jenis: "MANUAL", waktu: hari(40) },
    ];
    expect(SIMPAN_PRA_PEMBARUAN).toBe(5);
    expect(pilihPraPembaruanDihapus([...daftar].reverse())).toEqual(["u5", "u6", "u7"]);
  });

  it("selalu menyisakan yang terbaru walau batasnya nol", () => {
    const daftar: BerkasRetensi[] = [
      { id: "lama", jenis: "PRE_UPDATE", waktu: hari(3) },
      { id: "baru", jenis: "PRE_UPDATE", waktu: hari(0) },
    ];
    expect(pilihPraPembaruanDihapus(daftar, 0)).toEqual(["lama"]);
  });
});

describe("jadwal dan peringatan", () => {
  it("ruang disk rendah di bawah 5 GB; nilai tidak diketahui tidak memicu peringatan (A-11)", () => {
    expect(AMBANG_RUANG_DISK).toBe(5 * 1024 ** 3);
    expect(ruangDiskRendah(2.2 * 1024 ** 3)).toBe(true);
    expect(ruangDiskRendah(AMBANG_RUANG_DISK)).toBe(false);
    expect(ruangDiskRendah(40 * 1024 ** 3)).toBe(false);
    expect(ruangDiskRendah(null)).toBe(false);
    expect(ruangDiskRendah(Number.NaN)).toBe(false);
  });

  it("ruang di bawah 2 GB dianggap kritis dan pesan kekurangan menyebut angkanya", () => {
    expect(ruangDiskKritis(1.5 * 1024 ** 3)).toBe(true);
    expect(ruangDiskKritis(2.2 * 1024 ** 3)).toBe(false);
    expect(ruangDiskKritis(null)).toBe(false);
    expect(pesanRuangKurang("Ruang tidak cukup.", 3 * 1024 ** 3, 512 * 1024 ** 2)).toBe(
      "Ruang tidak cukup. Perlu sekitar 3 GB, tersedia 512 MB.",
    );
  });

  it("backup harian dijalankan bila belum ada atau sudah lewat 20 jam", () => {
    const now = new Date("2026-11-29T10:00:00Z");
    expect(perluBackupHarian(null, now)).toBe(true);
    expect(perluBackupHarian(new Date("2026-11-29T00:00:00Z"), now)).toBe(false);
    expect(perluBackupHarian(new Date("2026-11-28T13:00:00Z"), now)).toBe(true);
  });

  it("terlambat bila lebih dari 24 jam sejak backup terakhir atau sejak setup", () => {
    const now = new Date("2026-11-29T10:00:00Z");
    expect(backupTerlambat(null, new Date("2026-11-29T01:00:00Z"), now)).toBe(false);
    expect(backupTerlambat(null, new Date("2026-11-27T01:00:00Z"), now)).toBe(true);
    expect(backupTerlambat(new Date("2026-11-28T11:00:00Z"), new Date("2026-01-01"), now)).toBe(false);
    expect(backupTerlambat(new Date("2026-11-28T09:00:00Z"), new Date("2026-01-01"), now)).toBe(true);
  });

  it("ukuran berkas mudah dibaca", () => {
    expect(formatUkuran(512)).toBe("512 B");
    expect(formatUkuran(1536)).toBe("1,5 KB");
    expect(formatUkuran(5 * 1024 * 1024)).toBe("5 MB");
  });
});
