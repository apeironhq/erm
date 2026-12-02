import { describe, expect, it } from "vitest";
import { formatRupiah } from "@/lib/format";
import { kunciTindakan, lengkap, periksaKelengkapan, type BahanKelengkapan } from "@/lib/kelengkapan";
import { pembayaranSchema } from "@/lib/schemas/pembayaran";
import { tindakanSchema } from "@/lib/schemas/pemeriksaan";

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
      tindakan: [
        { nama: "Tindakan A", memerlukanConsent: true },
        { nama: "Tindakan B", memerlukanConsent: null },
        { nama: "Tindakan C", memerlukanConsent: false },
      ],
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

  it("nama tindakan dicocokkan tanpa membedakan huruf besar dan spasi", () => {
    expect(kunciTindakan("  Tindakan   SINTETIS a ")).toBe(kunciTindakan("tindakan sintetis A"));
    const items = periksaKelengkapan({
      ...dasar,
      tindakan: [{ nama: "Tindakan A", memerlukanConsent: true }],
      tindakanDisetujui: [" tindakan  a "],
    });
    expect(lengkap(items)).toBe(true);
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
});
