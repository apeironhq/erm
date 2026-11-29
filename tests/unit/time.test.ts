import { describe, expect, it } from "vitest";
import {
  formatJam,
  formatTanggal,
  formatTanggalIso,
  formatUmur,
  hitungUmur,
  isTanggalValid,
  parseTanggalInput,
  tanggalKey,
  toInputTanggal,
} from "@/lib/time";

describe("format tanggal dan jam", () => {
  const t = new Date("2026-11-29T02:30:00Z");

  it("memakai zona praktik", () => {
    expect(formatJam(t, "Asia/Jakarta")).toBe("09.30 WIB");
    expect(formatJam(t, "Asia/Makassar")).toBe("10.30 WITA");
    expect(formatJam(t, "Asia/Jayapura")).toBe("11.30 WIT");
  });

  it("format panjang dan pendek", () => {
    expect(formatTanggal(t, "Asia/Jakarta")).toBe("29 November 2026");
    expect(formatTanggal(t, "Asia/Jakarta", "pendek")).toBe("29 Nov 2026");
  });

  it("kunci tanggal berubah di batas tengah malam sesuai zona", () => {
    const malam = new Date("2026-11-29T16:30:00Z");
    expect(tanggalKey(malam, "Asia/Jakarta")).toBe("2026-11-29");
    expect(tanggalKey(malam, "Asia/Jayapura")).toBe("2026-11-30");
  });

  it("format tanggal ISO tanpa jam tidak bergeser zona", () => {
    expect(formatTanggalIso("2026-01-01")).toBe("1 Januari 2026");
  });
});

describe("validasi dan parsing tanggal", () => {
  it("menolak tanggal yang tidak ada", () => {
    expect(isTanggalValid("2026-02-29")).toBe(false);
    expect(isTanggalValid("2024-02-29")).toBe(true);
    expect(isTanggalValid("2026-13-01")).toBe(false);
  });

  it("menerima ketikan dd/mm/yyyy", () => {
    expect(parseTanggalInput("9/3/2020")).toBe("2020-03-09");
    expect(parseTanggalInput("09-03-2020")).toBe("2020-03-09");
    expect(parseTanggalInput("31/04/2020")).toBeNull();
    expect(parseTanggalInput("abc")).toBeNull();
    expect(toInputTanggal("2020-03-09")).toBe("09/03/2020");
  });
});

describe("umur pada tanggal kunjungan", () => {
  const kunjungan = new Date("2026-11-29T03:00:00Z");

  it("belum berulang tahun", () => {
    expect(hitungUmur("1990-12-01", kunjungan, "Asia/Jakarta")).toEqual({ tahun: 35, bulan: 11 });
  });

  it("tepat berulang tahun", () => {
    expect(hitungUmur("1990-11-29", kunjungan, "Asia/Jakarta")).toEqual({ tahun: 36, bulan: 0 });
  });

  it("bayi dalam bulan", () => {
    const u = hitungUmur("2026-06-15", kunjungan, "Asia/Jakarta");
    expect(u).toEqual({ tahun: 0, bulan: 5 });
    expect(formatUmur(u)).toBe("5 bulan");
  });

  it("lahir 29 Februari", () => {
    expect(hitungUmur("2024-02-29", new Date("2025-02-28T03:00:00Z"), "Asia/Jakarta")).toEqual({ tahun: 0, bulan: 11 });
    expect(hitungUmur("2024-02-29", new Date("2025-03-01T03:00:00Z"), "Asia/Jakarta")).toEqual({ tahun: 1, bulan: 0 });
  });

  it("zona waktu menentukan hari kunjungan", () => {
    const malam = new Date("2026-11-29T16:30:00Z");
    expect(hitungUmur("2000-11-30", malam, "Asia/Jakarta")?.tahun).toBe(25);
    expect(hitungUmur("2000-11-30", malam, "Asia/Jayapura")?.tahun).toBe(26);
  });

  it("tanggal lahir di masa depan atau tidak valid", () => {
    expect(hitungUmur("2030-01-01", kunjungan, "Asia/Jakarta")).toBeNull();
    expect(hitungUmur("bukan", kunjungan, "Asia/Jakarta")).toBeNull();
    expect(formatUmur(null)).toBe("—");
  });
});
