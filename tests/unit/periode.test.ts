import { describe, expect, it } from "vitest";
import { namaBerkasEkspor, permintaanEksporSchema } from "@/lib/ekspor";
import { bacaPeriode, labelPeriode, parameterPeriode, rentangTanggal, type FilterPeriode } from "@/lib/periode";

const f = (periode: FilterPeriode["periode"], dari: string | null = null, sampai: string | null = null) => ({
  periode,
  dari,
  sampai,
});

describe("rentang periode (E5)", () => {
  it("preset dihitung sebagai tanggal kalender, inklusif", () => {
    const hari = "2026-03-15";
    expect(rentangTanggal(f("hari"), hari)).toEqual({ dari: hari, sampai: hari });
    expect(rentangTanggal(f("minggu"), hari)).toEqual({ dari: "2026-03-09", sampai: hari });
    expect(rentangTanggal(f("bulan"), hari)).toEqual({ dari: "2026-02-14", sampai: hari });
    expect(rentangTanggal(f("bulanIni"), hari)).toEqual({ dari: "2026-03-01", sampai: hari });
    expect(rentangTanggal(f("bulanLalu"), hari)).toEqual({ dari: "2026-02-01", sampai: "2026-02-28" });
    expect(rentangTanggal(f("tahunIni"), hari)).toEqual({ dari: "2026-01-01", sampai: hari });
    expect(rentangTanggal(f("semua"), hari)).toEqual({ dari: null, sampai: null });
  });

  it("bulan lalu melewati pergantian tahun dan tahun kabisat", () => {
    expect(rentangTanggal(f("bulanLalu"), "2026-01-10")).toEqual({ dari: "2025-12-01", sampai: "2025-12-31" });
    expect(rentangTanggal(f("bulanLalu"), "2028-03-31")).toEqual({ dari: "2028-02-01", sampai: "2028-02-29" });
  });

  it("membaca URL: rentang tanpa tanggal kembali ke bawaan, tanggal terbalik ditukar", () => {
    expect(bacaPeriode({ periode: "bulanLalu" })).toEqual(f("bulanLalu"));
    expect(bacaPeriode({ periode: "tidak-dikenal" })).toEqual(f("semua"));
    expect(bacaPeriode({ periode: "rentang" })).toEqual(f("semua"));
    expect(bacaPeriode({ periode: "rentang", dari: "2026-02-30" })).toEqual(f("semua"));
    expect(bacaPeriode({ periode: "rentang", dari: "2026-11-30", sampai: "2026-11-01" })).toEqual(
      f("rentang", "2026-11-01", "2026-11-30"),
    );
    expect(bacaPeriode({ periode: "rentang", sampai: "2026-11-30" })).toEqual(f("rentang", null, "2026-11-30"));
    expect(bacaPeriode({ periode: "hari", dari: "2026-01-01" })).toEqual(f("hari"));
  });

  it("parameter URL bolak-balik", () => {
    for (const x of [f("semua"), f("bulanIni"), f("rentang", "2026-10-01", "2026-10-31"), f("rentang", "2026-10-01")])
      expect(bacaPeriode(parameterPeriode(x))).toEqual(x);
    expect(parameterPeriode(f("semua"))).toEqual({});
  });

  it("label periode menyebut tanggalnya", () => {
    expect(labelPeriode(f("bulanLalu"), "2026-12-03")).toBe("Bulan lalu (1 Nov 2026 – 30 Nov 2026)");
    expect(labelPeriode(f("hari"), "2026-12-03")).toBe("Hari ini (3 Des 2026)");
    expect(labelPeriode(f("rentang", "2026-10-01", "2026-10-31"), "2026-12-03", "panjang")).toBe(
      "1 Oktober 2026 – 31 Oktober 2026",
    );
    expect(labelPeriode(f("rentang", "2026-10-01"), "2026-12-03")).toBe("Sejak 1 Okt 2026");
    expect(labelPeriode(f("semua"), "2026-12-03")).toBe("Semua waktu");
  });
});

describe("permintaan ekspor dengan periode dan laporan PDF (E4)", () => {
  it("nama berkas memakai rentang periode", () => {
    expect(namaBerkasEkspor({ data: "tindakan", format: "csv", ...f("bulanLalu") }, "2026-12-03")).toBe(
      "Riwayat-Tindakan_2026-11-01_2026-11-30.csv",
    );
    expect(
      namaBerkasEkspor({ data: "kunjungan", format: "pdf", ...f("rentang", "2026-10-01", "2026-10-31") }, "2026-12-03"),
    ).toBe("Laporan-Kunjungan_2026-10-01_2026-10-31.pdf");
    expect(namaBerkasEkspor({ data: "pembayaran", format: "pdf", ...f("hari") }, "2026-12-03", "P-0001")).toBe(
      "Laporan-Pembayaran_P-0001_2026-12-03.pdf",
    );
    expect(namaBerkasEkspor({ data: "pasien", ...f("bulanLalu") }, "2026-12-03")).toBe("Data-Pasien_2026-12-03.xlsx");
  });

  it("menolak rentang kosong atau terbalik, dan PDF untuk data pasien", () => {
    const dasar = { data: "kunjungan", kolom: ["nama"] } as const;
    expect(permintaanEksporSchema.safeParse({ ...dasar, periode: "rentang" }).success).toBe(false);
    expect(
      permintaanEksporSchema.safeParse({ ...dasar, periode: "rentang", dari: "2026-11-30", sampai: "2026-11-01" })
        .success,
    ).toBe(false);
    expect(permintaanEksporSchema.safeParse({ ...dasar, periode: "rentang", dari: "2026-13-01" }).success).toBe(false);
    expect(permintaanEksporSchema.safeParse({ data: "pasien", kolom: ["nama"], format: "pdf" }).success).toBe(false);
    const ok = permintaanEksporSchema.parse({ ...dasar, format: "pdf", periode: "rentang", dari: "2026-11-01" });
    expect(ok).toMatchObject({ format: "pdf", dari: "2026-11-01", sampai: null });
  });
});

describe("ekspor baris terpilih (E6)", () => {
  const id = "6f1c2a8e-4b4d-4f7e-9a51-0c2f3b4d5e6f";
  it("hanya id UUID, minimal satu, paling banyak batas pilihan", () => {
    const dasar = { data: "pasien", kolom: ["nama"] } as const;
    expect(permintaanEksporSchema.parse({ ...dasar, ids: [id] }).ids).toEqual([id]);
    expect(permintaanEksporSchema.parse(dasar).ids).toBeNull();
    expect(permintaanEksporSchema.safeParse({ ...dasar, ids: [] }).success).toBe(false);
    expect(permintaanEksporSchema.safeParse({ ...dasar, ids: ["1; DROP TABLE"] }).success).toBe(false);
    expect(permintaanEksporSchema.safeParse({ ...dasar, ids: Array(501).fill(id) }).success).toBe(false);
  });

  it("nama berkas terpilih memakai tanggal ekspor, bukan periode filter", () => {
    expect(namaBerkasEkspor({ data: "kunjungan", format: "pdf", ...f("bulanLalu"), ids: [id] }, "2026-12-03")).toBe(
      "Laporan-Kunjungan_2026-12-03.pdf",
    );
  });
});
