import { describe, expect, it } from "vitest";
import { jalurDokumen, POLA_JALUR_DOKUMEN, ukuranDariJalur } from "@/lib/dokumen";
import { nomorKuitansi, PRINTER_BAWAAN, rapikanPengaturanPrinter, terbilang, UKURAN_KERTAS } from "@/lib/kuitansi";

const ID = "0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";

describe("terbilang", () => {
  it.each([
    [0, "Nol rupiah"],
    [1, "Satu rupiah"],
    [11, "Sebelas rupiah"],
    [15, "Lima belas rupiah"],
    [100, "Seratus rupiah"],
    [1000, "Seribu rupiah"],
    [1100, "Seribu seratus rupiah"],
    [175000, "Seratus tujuh puluh lima ribu rupiah"],
    [1234567, "Satu juta dua ratus tiga puluh empat ribu lima ratus enam puluh tujuh rupiah"],
    [2000000000, "Dua miliar rupiah"],
  ])("%i", (n, kata) => expect(terbilang(n)).toBe(kata));
});

describe("nomor kuitansi", () => {
  it("dibentuk dari tanggal bayar, nomor RM, dan kunjungan", () => {
    expect(nomorKuitansi("2026-12-01", "RM-000001", 2, 1)).toBe("KW-20261201-RM000001-02");
  });

  it("menandai revisi pembayaran", () => {
    expect(nomorKuitansi("2026-12-01", "RM-000001", 2, 3)).toBe("KW-20261201-RM000001-02-R3");
  });
});

describe("pengaturan printer", () => {
  it("memakai nilai bawaan untuk masukan rusak", () => {
    expect(rapikanPengaturanPrinter(null)).toEqual(PRINTER_BAWAAN);
    expect(rapikanPengaturanPrinter({ ukuran: "a3", salinan: 9, otomatis: "ya", perangkat: "  " })).toEqual(
      PRINTER_BAWAAN,
    );
  });

  it("menerima nilai yang sah", () => {
    expect(rapikanPengaturanPrinter({ perangkat: "POS-58", ukuran: "58", salinan: 2, otomatis: true })).toEqual({
      perangkat: "POS-58",
      ukuran: "58",
      salinan: 2,
      otomatis: true,
    });
  });

  it("ukuran thermal tanpa tinggi tetap, lembar dengan tinggi tetap", () => {
    expect(UKURAN_KERTAS["58"]).toMatchObject({ lebarMm: 58, tinggiMm: null, thermal: true });
    expect(UKURAN_KERTAS.a5).toMatchObject({ lebarMm: 148, tinggiMm: 210, thermal: false });
  });

  it("halaman thermal selebar area cetak printer, bukan selebar gulungan", () => {
    expect(UKURAN_KERTAS["80"].lebarCetakMm).toBe(72);
    expect(UKURAN_KERTAS["58"].lebarCetakMm).toBe(48);
    expect(UKURAN_KERTAS.a4.lebarCetakMm).toBe(UKURAN_KERTAS.a4.lebarMm);
  });
});

describe("jalur kuitansi", () => {
  it("ukuran hanya berlaku untuk bukti pembayaran", () => {
    expect(jalurDokumen("pembayaran", ID, 2, "58")).toBe(`/dokumen/pembayaran/${ID}?ukuran=58`);
    expect(ukuranDariJalur(`/dokumen/pembayaran/${ID}?ukuran=80`)).toBe("80");
    expect(ukuranDariJalur(`/dokumen/pembayaran/${ID}`)).toBe("a4");
    expect(ukuranDariJalur(`/dokumen/resume/${ID}`)).toBeNull();
    expect(POLA_JALUR_DOKUMEN.test(`/dokumen/pembayaran/${ID}?ukuran=a3`)).toBe(false);
  });
});
