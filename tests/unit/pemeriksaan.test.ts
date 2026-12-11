import { describe, expect, it } from "vitest";
import { drafSchema } from "@/lib/schemas/pemeriksaan";
import { awalHari, keIsoZona, parseJamInput, pecahZona } from "@/lib/time";
import { entriSintetis, parseCsv } from "../../scripts/icd10.mjs";

const draf = {
  waktuKunjungan: "2026-11-29T02:30:00.000Z",
  subjektif: "  ",
  objektif: "Temuan sintetis",
  rencanaPerawatan: "",
  riwayatDikonfirmasi: false,
  diagnosis: [],
  tindakLanjut: { tidakAda: false, instruksi: "", tanggalKontrol: "" },
  tindakan: [],
};

describe("waktu kunjungan di zona praktik", () => {
  it("konversi tanggal dan jam lokal ke UTC", () => {
    expect(keIsoZona("2026-11-29", "09:30", "Asia/Jakarta")).toBe("2026-11-29T02:30:00.000Z");
    expect(keIsoZona("2026-11-29", "09:30", "Asia/Jayapura")).toBe("2026-11-29T00:30:00.000Z");
    expect(keIsoZona("2026-02-30", "09:30", "Asia/Jakarta")).toBeNull();
    expect(keIsoZona("2026-11-29", "24:00", "Asia/Jakarta")).toBeNull();
  });

  it("pecah kembali sama dengan masukan", () => {
    expect(pecahZona(new Date("2026-11-29T02:30:00Z"), "Asia/Jakarta")).toEqual({
      tanggal: "2026-11-29",
      jam: "09:30",
    });
    expect(pecahZona(new Date("2026-11-29T16:30:00Z"), "Asia/Makassar")).toEqual({
      tanggal: "2026-11-30",
      jam: "00:30",
    });
  });

  it("awal hari dan input jam", () => {
    expect(awalHari("2026-11-29", "Asia/Jakarta").toISOString()).toBe("2026-11-28T17:00:00.000Z");
    expect(parseJamInput("9.05")).toBe("09:05");
    expect(parseJamInput("13:45")).toBe("13:45");
    expect(parseJamInput("25.00")).toBeNull();
    expect(parseJamInput("930")).toBeNull();
  });
});

describe("skema draf pemeriksaan", () => {
  it("teks kosong disimpan sebagai null, isi dipertahankan apa adanya", () => {
    const r = drafSchema.parse(draf);
    expect(r.subjektif).toBeNull();
    expect(r.objektif).toBe("Temuan sintetis");
  });

  it("tidak ada tindak lanjut mengosongkan instruksi dan tanggal", () => {
    const r = drafSchema.parse({
      ...draf,
      tindakLanjut: { tidakAda: true, instruksi: "sisa", tanggalKontrol: "2026-12-01" },
    });
    expect(r.tindakLanjut).toEqual({ tidakAda: true, instruksi: null, tanggalKontrol: null });
  });

  it("menolak diagnosis ganda, dua diagnosis utama, dan tanggal kontrol tidak valid", () => {
    expect(
      drafSchema.safeParse({
        ...draf,
        diagnosis: [
          { icdId: 1, peran: "UTAMA" },
          { icdId: 1, peran: "SEKUNDER" },
        ],
      }).success,
    ).toBe(false);
    expect(
      drafSchema.safeParse({
        ...draf,
        diagnosis: [
          { icdId: 1, peran: "UTAMA" },
          { icdId: 2, peran: "UTAMA" },
        ],
      }).success,
    ).toBe(false);
    expect(
      drafSchema.safeParse({ ...draf, tindakLanjut: { tidakAda: false, instruksi: "", tanggalKontrol: "2026-02-30" } })
        .success,
    ).toBe(false);
  });

  it("tanggal kontrol tidak boleh sebelum tanggal kunjungan", () => {
    const dengan = (tanggalKontrol: string) =>
      drafSchema.safeParse({ ...draf, tindakLanjut: { tidakAda: false, instruksi: "", tanggalKontrol } });
    const r = dengan("2026-11-28");
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["tindakLanjut", "tanggalKontrol"]);
    // Kunjungan 2026-11-29 09.30 WIB: kontrol pada hari yang sama dan sesudahnya diterima.
    expect(dengan("2026-11-29").success).toBe(true);
    expect(dengan("2026-12-06").success).toBe(true);
    // Kunjungan dini hari WIB (masih tanggal sebelumnya di UTC) tidak menolak kontrol hari itu.
    expect(
      drafSchema.safeParse({
        ...draf,
        waktuKunjungan: "2026-11-29T18:30:00.000Z",
        tindakLanjut: { tidakAda: false, instruksi: "", tanggalKontrol: "2026-11-30" },
      }).success,
    ).toBe(true);
  });
});

describe("importer ICD-10", () => {
  it("data sintetis berkode SIN dan bertanda uji", () => {
    const e = entriSintetis();
    expect(e.length).toBe(36);
    expect(
      e.every((x: { kode: string; nama: string }) => x.kode.startsWith("SIN.") && x.nama.includes("(data uji)")),
    ).toBe(true);
  });

  it("CSV dengan header dan berbagai pemisah", () => {
    expect(parseCsv('kode;nama\nX01.1;Nama satu\nX01.2;"Nama; dua"')).toEqual([
      { kode: "X01.1", nama: "Nama satu" },
      { kode: "X01.2", nama: "Nama; dua" },
    ]);
    expect(() => parseCsv("X01;A\nX01;B")).toThrow(/ganda/);
    expect(() => parseCsv("")).toThrow(/tidak berisi/);
  });
});
