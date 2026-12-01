import { describe, expect, it } from "vitest";
import {
  isJenisDokumen,
  jalurDokumen,
  jalurPratinjau,
  JENIS_DOKUMEN,
  namaBerkasDokumen,
  POLA_JALUR_DOKUMEN,
} from "@/lib/dokumen";

const ID = "0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";

describe("dokumen", () => {
  it("mengenali sepuluh jenis dokumen dan menolak yang lain", () => {
    expect(Object.keys(JENIS_DOKUMEN)).toHaveLength(10);
    expect(isJenisDokumen("rekam-medis")).toBe(true);
    expect(isJenisDokumen("toString")).toBe(false);
    expect(isJenisDokumen("__proto__")).toBe(false);
  });

  it("membentuk jalur yang lolos pola validasi main process", () => {
    expect(POLA_JALUR_DOKUMEN.test(jalurDokumen("resume", ID))).toBe(true);
    expect(POLA_JALUR_DOKUMEN.test(jalurDokumen("rekam-medis", ID, 2))).toBe(true);
    expect(jalurPratinjau("consent", ID)).toBe(`/cetak?jenis=consent&id=${ID}`);
  });

  it("menolak jalur di luar dokumen", () => {
    for (const j of [
      "/dashboard",
      `/dokumen/resume/${ID}/../../dashboard`,
      `/dokumen/resume/${ID}?versi=1&x=2`,
      `https://contoh.test/dokumen/resume/${ID}`,
      `/dokumen/resume/bukan-uuid`,
    ])
      expect(POLA_JALUR_DOKUMEN.test(j), j).toBe(false);
  });

  it("nama berkas memakai nomor RM, bukan nama pasien, dan aman untuk Windows", () => {
    const nama = namaBerkasDokumen("pembayaran", "RM/000:12*", "2026-12-01");
    expect(nama).toBe("Bukti-pembayaran_RM-000-12_2026-12-01.pdf");
    expect(nama).not.toMatch(/[\\/:*?"<>|]/);
  });
});
