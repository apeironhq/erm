import { describe, expect, it } from "vitest";
import { DomainError, pesanPengguna } from "@/lib/errors";
import { formatRupiah, inisial, parseRupiah } from "@/lib/format";
import { kesalahanField, nikOpsional, teksWajib } from "@/lib/validation";

describe("rupiah", () => {
  it("format Indonesia tanpa spasi", () => {
    expect(formatRupiah(150000)).toBe("Rp150.000");
    expect(formatRupiah(0)).toBe("Rp0");
    expect(formatRupiah(BigInt("12500000000"))).toBe("Rp12.500.000.000");
  });

  it("parsing ketikan", () => {
    expect(parseRupiah("150.000")).toBe(BigInt(150000));
    expect(parseRupiah("Rp 150.000")).toBe(BigInt(150000));
    expect(parseRupiah("150000")).toBe(BigInt(150000));
    expect(parseRupiah("0")).toBe(BigInt(0));
    expect(parseRupiah("")).toBeNull();
    expect(parseRupiah("15.00")).toBeNull();
    expect(parseRupiah("-5")).toBeNull();
  });
});

describe("inisial", () => {
  it("mengabaikan gelar", () => {
    expect(inisial("drg. Contoh Nama Dokter")).toBe("CD");
    expect(inisial("Sintetis")).toBe("SI");
    expect(inisial("Nama Lengkap, Sp.KG")).toBe("NL");
    expect(inisial("")).toBe("?");
  });
});

describe("validasi", () => {
  it("NIK opsional harus 16 digit bila diisi", () => {
    expect(nikOpsional.safeParse("").data).toBeNull();
    expect(nikOpsional.safeParse("1234567890123456").success).toBe(true);
    expect(nikOpsional.safeParse("123").success).toBe(false);
  });

  it("pesan kesalahan per field", () => {
    const r = teksWajib("Nama").safeParse("   ");
    expect(r.success).toBe(false);
    if (!r.success) expect(kesalahanField(r.error)).toEqual({});
  });

  it("pesan pengguna tidak membocorkan detail teknis", () => {
    expect(pesanPengguna(new Error("ECONNREFUSED 127.0.0.1:5432"))).not.toContain("ECONNREFUSED");
    expect(pesanPengguna(new DomainError("DUPLIKAT"))).toContain("Data serupa");
  });
});
