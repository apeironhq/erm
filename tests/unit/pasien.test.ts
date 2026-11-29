import { describe, expect, it } from "vitest";
import { pasienSchema, samarkanNik } from "@/lib/schemas/pasien";

const dasar = {
  nama: "  Pasien Sintetis  ",
  nomorRmManual: "",
  nik: "",
  tempatLahir: "",
  tanggalLahir: "1990-05-17",
  jenisKelamin: "",
  alamat: "",
  agama: "",
  pekerjaan: "",
  statusPernikahan: "",
  kontak: "",
  jenisPasienId: "1",
  riwayatPenyakitStatus: "BELUM_DIKETAHUI",
  riwayatPenyakit: "",
  alergiStatus: "BELUM_DIKETAHUI",
  alergi: "",
};

describe("skema pasien", () => {
  it("field opsional kosong menjadi null, bukan string kosong", () => {
    const r = pasienSchema.parse(dasar);
    expect(r.nama).toBe("Pasien Sintetis");
    expect(r.nik).toBeNull();
    expect(r.agama).toBeNull();
    expect(r.nomorRmManual).toBeNull();
    expect(r.jenisPasienId).toBe(1);
  });

  it("status ADA mewajibkan rincian", () => {
    const r = pasienSchema.safeParse({ ...dasar, alergiStatus: "ADA", alergi: "  " });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path).toEqual(["alergi"]);
  });

  it("menolak pilihan yang tidak dikenal dan NIK tidak valid", () => {
    expect(pasienSchema.safeParse({ ...dasar, agama: "Lain-lain" }).success).toBe(false);
    expect(pasienSchema.safeParse({ ...dasar, jenisKelamin: "X" }).success).toBe(false);
    expect(pasienSchema.safeParse({ ...dasar, nik: "12345" }).success).toBe(false);
    expect(pasienSchema.safeParse({ ...dasar, tanggalLahir: "2026-02-30" }).success).toBe(false);
    expect(pasienSchema.safeParse({ ...dasar, tanggalLahir: "" }).success).toBe(false);
  });

  it("nomor RM manual dinormalkan huruf besar", () => {
    expect(pasienSchema.parse({ ...dasar, nomorRmManual: "lama-0042" }).nomorRmManual).toBe("LAMA-0042");
    expect(pasienSchema.safeParse({ ...dasar, nomorRmManual: "RM 01" }).success).toBe(false);
  });

  it("NIK disamarkan di tampilan ringkas", () => {
    expect(samarkanNik("3201010101010001")).toBe("•••• •••• •••• 0001");
    expect(samarkanNik(null)).toBe("—");
  });
});
