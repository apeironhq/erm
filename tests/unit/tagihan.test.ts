import { describe, expect, it } from "vitest";
import { hitungPotongan, hitungTagihan, nomorTransaksi, statusPembayaran } from "@/lib/tagihan";

describe("hitungTagihan", () => {
  const item = [
    { jumlah: 2, tarif: 150_000 },
    { jumlah: 1, tarif: 35_500 },
  ];

  it("subtotal, total, dan kembalian untuk pembayaran tunai berlebih", () => {
    expect(hitungTagihan(item, null, 400_000)).toEqual({
      subtotal: 335_500,
      potongan: 0,
      total: 335_500,
      dibayar: 335_500,
      kembalian: 64_500,
      sisa: 0,
      status: "LUNAS",
    });
  });

  it("pembayaran sebagian menyisakan tagihan", () => {
    expect(hitungTagihan(item, null, 100_000)).toMatchObject({ dibayar: 100_000, sisa: 235_500, status: "SEBAGIAN" });
  });

  it("belum dibayar dan tanpa biaya dibedakan", () => {
    expect(hitungTagihan(item, null, 0).status).toBe("BELUM_DIBAYAR");
    expect(hitungTagihan([], null, 0).status).toBe("TANPA_BIAYA");
    expect(hitungTagihan([{ jumlah: 3, tarif: 0 }], null, 0).status).toBe("TANPA_BIAYA");
  });

  it("potongan nominal dan persen", () => {
    expect(hitungTagihan(item, { jenis: "NOMINAL", nilai: 35_500 }, 300_000)).toMatchObject({
      potongan: 35_500,
      total: 300_000,
      status: "LUNAS",
    });
    expect(hitungTagihan(item, { jenis: "PERSEN", nilai: 100 }, 0)).toMatchObject({
      potongan: 335_500,
      total: 0,
      status: "TANPA_BIAYA",
    });
  });
});

describe("hitungPotongan", () => {
  it("persen dibulatkan ke rupiah terdekat, setengah ke atas", () => {
    expect(hitungPotongan(1_005, { jenis: "PERSEN", nilai: 10 })).toBe(101); // 100,5
    expect(hitungPotongan(1_004, { jenis: "PERSEN", nilai: 10 })).toBe(100); // 100,4
    expect(hitungPotongan(333, { jenis: "PERSEN", nilai: 33 })).toBe(110); // 109,89
  });

  it("tidak pernah melebihi subtotal atau negatif", () => {
    expect(hitungPotongan(50_000, { jenis: "NOMINAL", nilai: 80_000 })).toBe(50_000);
    expect(hitungPotongan(0, { jenis: "NOMINAL", nilai: 1 })).toBe(0);
    expect(hitungPotongan(10_000, null)).toBe(0);
  });
});

describe("status dan nomor transaksi", () => {
  it("pembayaran lama tanpa rincian tidak diberi status lunas", () => {
    expect(statusPembayaran({ total: null, nominal: 250_000 })).toBe("TERCATAT");
    expect(statusPembayaran({ total: 250_000, nominal: 250_000 })).toBe("LUNAS");
  });

  it("format nomor transaksi", () => {
    expect(nomorTransaksi("2026-12-01", 7)).toBe("TRX-20261201-0007");
    expect(nomorTransaksi("2026-12-01", 12_345)).toBe("TRX-20261201-12345");
  });
});
