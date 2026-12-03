import { describe, expect, it } from "vitest";
import { amankanTeks, angkaSebagaiTeks, selCsv, tulisCsv } from "@/lib/csv";
import { kolomBawaan, KOLOM_EKSPOR, namaBerkasEkspor, perluKonfirmasi, permintaanEksporSchema } from "@/lib/ekspor";

describe("penulis CSV", () => {
  it("BOM UTF-8, titik koma, CRLF, dan baris akhir", () => {
    const isi = tulisCsv(["A", "B"], [["x", 1]]);
    expect(isi.startsWith("﻿")).toBe(true);
    expect(isi).toBe("﻿A;B\r\nx;1\r\n");
    expect(tulisCsv(["A", "B"], [["x", 1]], "koma")).toBe("﻿A,B\r\nx,1\r\n");
  });

  it("mengutip pemisah, kutip, dan baris baru", () => {
    expect(selCsv("a;b", ";")).toBe('"a;b"');
    expect(selCsv("a,b", ";")).toBe("a,b");
    expect(selCsv("a,b", ",")).toBe('"a,b"');
    expect(selCsv('kata "kutip"', ";")).toBe('"kata ""kutip"""');
    expect(selCsv("baris\r\nbaru", ";")).toBe('"baris\r\nbaru"');
  });

  it("nilai kosong, angka, dan boolean", () => {
    expect(selCsv(null, ";")).toBe("");
    expect(selCsv(undefined, ";")).toBe("");
    expect(selCsv(150000, ";")).toBe("150000");
    expect(selCsv(Number.NaN, ";")).toBe("");
    expect(selCsv(true, ";")).toBe("Ya");
    expect(selCsv(false, ";")).toBe("Tidak");
  });

  it("isian berawalan karakter rumus tidak dijalankan Excel", () => {
    for (const s of ["=1+1", "+62812", "-5", "@SUM(A1)", "\tx", "\rx"]) expect(amankanTeks(s)).toBe(`'${s}`);
    expect(selCsv('=HYPERLINK("http://x";"klik")', ";")).toBe(`"'=HYPERLINK(""http://x"";""klik"")"`);
    expect(amankanTeks("Budi")).toBe("Budi");
  });

  it("NIK ditulis sebagai teks agar 16 digit utuh", () => {
    expect(selCsv(angkaSebagaiTeks("3201234567890123"), ";")).toBe('"=""3201234567890123"""');
    expect(angkaSebagaiTeks("")).toBeNull();
    expect(angkaSebagaiTeks("=1+1")).toBe("=1+1");
    expect(selCsv(angkaSebagaiTeks("=1+1"), ";")).toBe("'=1+1");
  });
});

describe("permintaan ekspor", () => {
  it("kolom bawaan tidak memuat kolom sensitif", () => {
    for (const data of Object.keys(KOLOM_EKSPOR) as (keyof typeof KOLOM_EKSPOR)[]) {
      const sensitif = KOLOM_EKSPOR[data].filter((k) => k.sensitif).map((k) => k.kode);
      expect(kolomBawaan(data).some((k) => sensitif.includes(k))).toBe(false);
      expect(sensitif).toContain("nik");
    }
  });

  it("menolak kolom dan status yang tidak dikenal", () => {
    expect(permintaanEksporSchema.safeParse({ data: "pasien", kolom: ["nomorRm", "passwordHash"] }).success).toBe(
      false,
    );
    expect(permintaanEksporSchema.safeParse({ data: "pasien", kolom: [] }).success).toBe(false);
    expect(permintaanEksporSchema.safeParse({ data: "pasien", kolom: ["nama"], status: "FINAL" }).success).toBe(false);
    expect(permintaanEksporSchema.safeParse({ data: "kunjungan", kolom: ["nama"], status: "DRAF" }).success).toBe(
      false,
    );
    expect(permintaanEksporSchema.safeParse({ data: "kunjungan", kolom: ["nama"], pasienId: "x" }).success).toBe(false);
    const ok = permintaanEksporSchema.parse({ data: "kunjungan", kolom: ["nama"], status: "BATAL" });
    expect(ok).toMatchObject({ pemisah: "titikkoma", nikLengkap: false, periode: "semua", pasienId: null });
  });

  it("konfirmasi hanya untuk kolom sensitif lintas pasien", () => {
    const id = "6f1c2a8e-4b4d-4f7e-9a51-0c2f3b4d5e6f";
    expect(perluKonfirmasi({ data: "pasien", kolom: kolomBawaan("pasien"), pasienId: null })).toBe(false);
    expect(perluKonfirmasi({ data: "pasien", kolom: ["nama", "kontak"], pasienId: null })).toBe(true);
    expect(perluKonfirmasi({ data: "kunjungan", kolom: ["nama", "subjektif"], pasienId: id })).toBe(false);
  });

  it("nama berkas tanpa nama pasien", () => {
    expect(namaBerkasEkspor({ data: "pasien" }, "2026-12-03")).toBe("Data-Pasien_2026-12-03.xlsx");
    expect(namaBerkasEkspor({ data: "pasien", format: "csv" }, "2026-12-03")).toBe("Data-Pasien_2026-12-03.csv");
    expect(namaBerkasEkspor({ data: "tindakan", format: "xlsx" }, "2026-12-03", "RM/00 12")).toBe(
      "Riwayat-Tindakan_RM-00-12_2026-12-03.xlsx",
    );
  });
});
