import { describe, expect, it } from "vitest";
import { formatRupiah } from "@/lib/format";
import { kunciTindakan, lengkap, periksaKelengkapan, type BahanKelengkapan } from "@/lib/kelengkapan";
import { pembayaranSchema } from "@/lib/schemas/pembayaran";
import { tindakanSchema } from "@/lib/schemas/pemeriksaan";

function t(kunci: string, nama: string, memerlukanConsent: boolean | null, gigiFdi: number | null = null, jumlah = 1) {
  return { kunci, nama, gigiFdi, jumlah, memerlukanConsent };
}

const dasar: BahanKelengkapan = {
  subjektif: "Keluhan",
  objektif: null,
  riwayatDikonfirmasi: true,
  jumlahDiagnosis: 1,
  tindakLanjut: { tidakAda: true, instruksi: null, tanggalKontrol: null },
  tindakan: [],
  tindakanDisetujui: [],
  drafConsent: [],
};

describe("kelengkapan finalisasi", () => {
  it("lengkap tanpa tindakan", () => {
    expect(lengkap(periksaKelengkapan(dasar))).toBe(true);
  });

  it("tindak lanjut kosong dan tidak dinyatakan tidak ada belum lengkap", () => {
    const items = periksaKelengkapan({
      ...dasar,
      tindakLanjut: { tidakAda: false, instruksi: "  ", tanggalKontrol: null },
    });
    expect(items.find((i) => i.kode === "tindak-lanjut")?.ok).toBe(false);
    expect(periksaKelengkapan({ ...dasar, tindakLanjut: null }).find((i) => i.kode === "tindak-lanjut")?.ok).toBe(
      false,
    );
  });

  it("menunjuk tindakan yang belum ditentukan atau belum disetujui", () => {
    const items = periksaKelengkapan({
      ...dasar,
      tindakan: [t("a", "Tindakan A", true), t("b", "Tindakan B", null), t("c", "Tindakan C", false)],
      tindakanDisetujui: [],
    });
    expect(items.find((i) => i.kode === "consent-ditentukan")?.detail).toBe("Tindakan B");
    expect(items.find((i) => i.kode === "consent")?.detail).toBe("Tindakan A");
  });

  it("draf consent yang belum diputuskan menahan pengesahan", () => {
    const items = periksaKelengkapan({ ...dasar, drafConsent: ["Tindakan A", "Tanpa tindakan terkait"] });
    expect(items.find((i) => i.kode === "consent-draf")).toMatchObject({
      ok: false,
      detail: "Tindakan A; Tanpa tindakan terkait",
      tab: "consent",
    });
    expect(lengkap(items)).toBe(false);
  });

  it("persetujuan dicocokkan lewat kunci tindakan, bukan nama (B-01)", () => {
    expect(kunciTindakan("  Tindakan   SINTETIS a ")).toBe(kunciTindakan("tindakan sintetis A"));
    const tindakan = [t("k1", "Tumpatan komposit", true, 11), t("k2", "Tumpatan komposit", true, 21)];
    // Nama sama tetapi kunci lain: tidak dihitung.
    let items = periksaKelengkapan({
      ...dasar,
      tindakan,
      tindakanDisetujui: [{ kunci: "lain", nama: "Tumpatan komposit", gigiFdi: 11, jumlah: 1 }],
    });
    expect(items.find((i) => i.kode === "consent")?.detail).toBe(
      "Tumpatan komposit (gigi 11), Tumpatan komposit (gigi 21)",
    );
    // Satu consent mencakup dua gigi secara eksplisit.
    items = periksaKelengkapan({
      ...dasar,
      tindakan,
      tindakanDisetujui: [
        { kunci: "k1", nama: "Tumpatan komposit", gigiFdi: 11, jumlah: 1 },
        { kunci: "k2", nama: " tumpatan  KOMPOSIT ", gigiFdi: 21, jumlah: 1 },
      ],
    });
    expect(lengkap(items)).toBe(true);
    // Hanya gigi 11 yang disetujui: gigi 21 tetap kurang.
    items = periksaKelengkapan({
      ...dasar,
      tindakan,
      tindakanDisetujui: [{ kunci: "k1", nama: "Tumpatan komposit", gigiFdi: 11, jumlah: 1 }],
    });
    expect(items.find((i) => i.kode === "consent")?.detail).toBe("Tumpatan komposit (gigi 21)");
  });

  it("tindakan yang berubah setelah persetujuan tidak dianggap disetujui", () => {
    const setuju = [{ kunci: "k1", nama: "Ekstraksi", gigiFdi: 46, jumlah: 1 }];
    for (const [ubah, label] of [
      [t("k1", "Ekstraksi", true, 47), "Ekstraksi (gigi 47)"],
      [t("k1", "Ekstraksi", true, 46, 2), "Ekstraksi (gigi 46, 2×)"],
      [t("k1", "Ekstraksi bedah", true, 46), "Ekstraksi bedah (gigi 46)"],
    ] as const) {
      const items = periksaKelengkapan({ ...dasar, tindakan: [ubah], tindakanDisetujui: setuju });
      expect(items.find((i) => i.kode === "consent")).toMatchObject({
        ok: false,
        detail: `${label} (berubah setelah persetujuan)`,
      });
    }
    expect(
      lengkap(periksaKelengkapan({ ...dasar, tindakan: [t("k1", "Ekstraksi", true, 46)], tindakanDisetujui: setuju })),
    ).toBe(true);
  });
});

describe("skema tindakan dan pembayaran", () => {
  const t = { masterTindakanId: null, nama: "X", gigiFdi: "", memerlukanConsent: false };

  it("jumlah bilangan bulat positif", () => {
    expect(tindakanSchema.parse({ ...t, jumlah: "3" }).jumlah).toBe(3);
    for (const j of ["0", "-1", "1.5", "a", "", "1000"]) {
      expect(tindakanSchema.safeParse({ ...t, jumlah: j }).success).toBe(false);
    }
  });

  it("gigi opsional dan harus FDI valid", () => {
    expect(tindakanSchema.parse({ ...t, jumlah: "1" }).gigiFdi).toBeNull();
    expect(tindakanSchema.parse({ ...t, jumlah: "1", gigiFdi: "85" }).gigiFdi).toBe(85);
    expect(tindakanSchema.safeParse({ ...t, jumlah: "1", gigiFdi: "86" }).success).toBe(false);
  });

  it("nominal rupiah: nol sah, belum diisi ditolak", () => {
    const p = (nominal: string) =>
      pembayaranSchema.safeParse({
        item: [],
        potongan: null,
        metode: "TUNAI",
        metodeKeterangan: "",
        uangDiterima: nominal,
        tanggalBayar: "2026-11-29",
        catatan: "",
      });
    expect(p("0").data?.uangDiterima).toBe(0);
    expect(p("Rp 1.250.000").data?.uangDiterima).toBe(1250000);
    expect(p("").success).toBe(false);
    expect(p("1,5").success).toBe(false);
    expect(formatRupiah(0)).toBe("Rp0");
  });

  it("total rincian dibatasi agar tidak kehilangan presisi (R-08)", () => {
    const p = (jumlahItem: number, jumlah: string, tarif: string) =>
      pembayaranSchema.safeParse({
        item: Array.from({ length: jumlahItem }, (_, i) => ({
          jenis: "LAINNYA",
          masterTindakanId: null,
          nama: `Biaya uji ${i + 1}`,
          jumlah,
          tarif,
        })),
        potongan: null,
        metode: "TUNAI",
        metodeKeterangan: "",
        uangDiterima: "0",
        tanggalBayar: "2026-11-29",
        catatan: "",
      });
    // Kasus audit: 100 × 999 × Rp999.999.999.999 dulu menghasilkan subtotal yang meleset.
    const ekstrem = p(100, "999", "999999999999");
    expect(ekstrem.success).toBe(false);
    expect(ekstrem.error?.issues.map((i) => i.path.join("."))).toContain("item");
    // Tepat di batas masih sah; satu rupiah di atasnya ditolak.
    expect(p(1, "1", "999999999999").success).toBe(true);
    expect(p(3, "1", "333333333333").success).toBe(true);
    expect(p(2, "1", "500000000000").success).toBe(false);
  });
});
