import { describe, expect, it } from "vitest";
import {
  daftarGigi,
  dentisiDisarankan,
  gigiTetangga,
  gigiValid,
  isFdiValid,
  kolom,
  labelPermukaan,
  PERMUKAAN,
  permukaanKeWilayah,
  posisiGigi,
  wilayahKePermukaan,
  type Wilayah,
} from "@/lib/odontogram";

describe("penomoran FDI", () => {
  it("jumlah gigi per dentisi", () => {
    expect(daftarGigi("PERMANEN")).toHaveLength(32);
    expect(daftarGigi("SULUNG")).toHaveLength(20);
    expect(daftarGigi("CAMPURAN")).toHaveLength(52);
    expect(new Set(daftarGigi("CAMPURAN")).size).toBe(52);
  });

  it("validasi nomor gigi", () => {
    for (const f of [11, 18, 28, 38, 41, 48, 51, 55, 65, 75, 81, 85]) expect(isFdiValid(f)).toBe(true);
    for (const f of [10, 19, 56, 86, 90, 9, 0, 49]) expect(isFdiValid(f)).toBe(false);
    expect(gigiValid(55, "PERMANEN")).toBe(false);
    expect(gigiValid(18, "SULUNG")).toBe(false);
    expect(gigiValid(55, "CAMPURAN")).toBe(true);
  });

  it("orientasi: kanan pasien di kiri layar, garis tengah di antara 11 dan 21", () => {
    expect(kolom(18)).toBe(0);
    expect(kolom(11)).toBe(7);
    expect(kolom(21)).toBe(8);
    expect(kolom(28)).toBe(15);
    expect(kolom(48)).toBe(0);
    expect(kolom(31)).toBe(8);
    expect(kolom(55)).toBe(3);
    expect(kolom(65)).toBe(12);
    expect(kolom(85)).toBe(kolom(55));
  });

  it("urutan baris mengikuti formulir: permanen atas, sulung atas, sulung bawah, permanen bawah", () => {
    expect(posisiGigi(16, "CAMPURAN").baris).toBe(0);
    expect(posisiGigi(54, "CAMPURAN").baris).toBe(1);
    expect(posisiGigi(74, "CAMPURAN").baris).toBe(2);
    expect(posisiGigi(36, "CAMPURAN").baris).toBe(3);
    expect(posisiGigi(36, "PERMANEN").baris).toBe(1);
    expect(posisiGigi(74, "SULUNG").baris).toBe(1);
  });
});

describe("pemetaan permukaan", () => {
  const wilayah: Wilayah[] = ["atas", "bawah", "kiri", "kanan", "tengah"];

  it("setiap gigi memiliki lima permukaan berbeda dan pemetaan dua arah konsisten", () => {
    for (const fdi of daftarGigi("CAMPURAN")) {
      const kode = wilayah.map((w) => wilayahKePermukaan(fdi, w));
      expect(new Set(kode).size).toBe(5);
      for (const k of PERMUKAAN) expect(wilayahKePermukaan(fdi, permukaanKeWilayah(fdi, k))).toBe(k);
    }
  });

  it("mesial selalu menghadap garis tengah", () => {
    expect(wilayahKePermukaan(16, "kanan")).toBe("M");
    expect(wilayahKePermukaan(26, "kiri")).toBe("M");
    expect(wilayahKePermukaan(46, "kanan")).toBe("M");
    expect(wilayahKePermukaan(36, "kiri")).toBe("M");
    expect(wilayahKePermukaan(54, "kanan")).toBe("M");
    expect(wilayahKePermukaan(74, "kiri")).toBe("M");
  });

  it("bukal/labial menghadap luar lengkung: atas untuk rahang atas, bawah untuk rahang bawah", () => {
    expect(wilayahKePermukaan(16, "atas")).toBe("B_L");
    expect(wilayahKePermukaan(16, "bawah")).toBe("L_P");
    expect(wilayahKePermukaan(36, "bawah")).toBe("B_L");
    expect(wilayahKePermukaan(36, "atas")).toBe("L_P");
  });

  it("nama permukaan sesuai jenis gigi dan rahang", () => {
    expect(labelPermukaan(26, "O_I")).toBe("Oklusal");
    expect(labelPermukaan(11, "O_I")).toBe("Insisal");
    expect(labelPermukaan(13, "B_L")).toBe("Labial");
    expect(labelPermukaan(46, "B_L")).toBe("Bukal");
    expect(labelPermukaan(26, "L_P")).toBe("Palatal");
    expect(labelPermukaan(36, "L_P")).toBe("Lingual");
    expect(labelPermukaan(52, "L_P")).toBe("Palatal");
    expect(labelPermukaan(36, "UTUH")).toBe("Seluruh gigi");
  });
});

describe("navigasi keyboard", () => {
  it("kiri/kanan dalam baris melintasi garis tengah dan berhenti di ujung", () => {
    expect(gigiTetangga(11, "kanan", "PERMANEN")).toBe(21);
    expect(gigiTetangga(21, "kiri", "PERMANEN")).toBe(11);
    expect(gigiTetangga(18, "kiri", "PERMANEN")).toBe(18);
    expect(gigiTetangga(28, "kanan", "PERMANEN")).toBe(28);
  });

  it("atas/bawah ke gigi terdekat pada baris yang terlihat", () => {
    expect(gigiTetangga(16, "bawah", "PERMANEN")).toBe(46);
    expect(gigiTetangga(46, "atas", "PERMANEN")).toBe(16);
    expect(gigiTetangga(18, "bawah", "CAMPURAN")).toBe(55);
    expect(gigiTetangga(55, "bawah", "CAMPURAN")).toBe(85);
    expect(gigiTetangga(16, "atas", "PERMANEN")).toBe(16);
  });
});

describe("saran dentisi", () => {
  it("berdasarkan umur, tanpa memaksa", () => {
    expect(dentisiDisarankan(4)).toBe("SULUNG");
    expect(dentisiDisarankan(9)).toBe("CAMPURAN");
    expect(dentisiDisarankan(30)).toBe("PERMANEN");
    expect(dentisiDisarankan(null)).toBeNull();
  });
});
