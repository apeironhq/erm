import { describe, expect, it } from "vitest";
import { disetujui, periksaKeputusan, susunRantai, syaratLayarPasien, type IsiConsent } from "@/lib/consent";
import { drafConsentSchema, keputusanSchema, tandaTanganSchema } from "@/lib/schemas/consent";

const lengkap: IsiConsent = {
  tindakan: ["Tindakan sintetis A"],
  indikasi: "Indikasi sintetis",
  manfaat: "Manfaat sintetis",
  risiko: "Risiko sintetis",
  alternatif: "Alternatif sintetis",
  pemberiHubungan: "PASIEN",
  pemberiNama: "Pasien Uji",
  waliKeterangan: null,
  metodeBukti: "FORMULIR_KERTAS",
  buktiKeterangan: null,
};

describe("aturan keputusan consent", () => {
  it("menerima persetujuan lengkap dari workspace dengan formulir kertas", () => {
    expect(
      periksaKeputusan(
        lengkap,
        { keputusan: "SETUJU", alasan: null, adaTandaTangan: false },
        { penarikan: false, jalur: "WORKSPACE" },
      ),
    ).toEqual({});
  });

  it("menolak penjelasan atau pemberi yang kosong", () => {
    const e = periksaKeputusan(
      { ...lengkap, risiko: null, pemberiNama: null },
      { keputusan: "MENOLAK", alasan: null, adaTandaTangan: false },
      { penarikan: false, jalur: "WORKSPACE" },
    );
    expect(Object.keys(e).sort()).toEqual(["pemberiNama", "risiko"]);
  });

  it("wali wajib menyebut hubungan", () => {
    expect(syaratLayarPasien({ ...lengkap, pemberiHubungan: "WALI" }, false)).toHaveProperty("waliKeterangan");
  });

  it("tanda tangan di layar hanya lewat layar pasien dan wajib ada", () => {
    const isi = { ...lengkap, metodeBukti: "TANDA_TANGAN_LAYAR" as const };
    const k = { keputusan: "SETUJU" as const, alasan: null };
    expect(
      periksaKeputusan(isi, { ...k, adaTandaTangan: true }, { penarikan: false, jalur: "WORKSPACE" }),
    ).toHaveProperty("metodeBukti");
    expect(
      periksaKeputusan(isi, { ...k, adaTandaTangan: false }, { penarikan: false, jalur: "LAYAR_PASIEN" }),
    ).toHaveProperty("tandaTangan");
    expect(periksaKeputusan(isi, { ...k, adaTandaTangan: true }, { penarikan: false, jalur: "LAYAR_PASIEN" })).toEqual(
      {},
    );
  });

  it("tidak diperlukan hanya dari workspace dan wajib beralasan", () => {
    const k = { keputusan: "TIDAK_DIPERLUKAN" as const, adaTandaTangan: false };
    expect(periksaKeputusan(lengkap, { ...k, alasan: null }, { penarikan: false, jalur: "WORKSPACE" })).toHaveProperty(
      "alasan",
    );
    expect(
      periksaKeputusan(lengkap, { ...k, alasan: "Sesuai SOP" }, { penarikan: false, jalur: "LAYAR_PASIEN" }),
    ).toHaveProperty("keputusan");
  });

  it("penarikan hanya dapat berisi keputusan ditarik", () => {
    expect(
      periksaKeputusan(
        lengkap,
        { keputusan: "SETUJU", alasan: null, adaTandaTangan: false },
        { penarikan: true, jalur: "WORKSPACE" },
      ),
    ).toHaveProperty("keputusan");
    expect(
      periksaKeputusan(
        { ...lengkap, indikasi: null },
        { keputusan: "DITARIK", alasan: null, adaTandaTangan: false },
        { penarikan: true, jalur: "WORKSPACE" },
      ),
    ).toEqual({});
  });
});

describe("rantai consent", () => {
  const c = (id: string, sebelum: string | null, keputusan: "SETUJU" | "MENOLAK" | "DITARIK" | null) => ({
    id,
    consentSebelumnyaId: sebelum,
    keputusan,
  });

  it("penolakan tidak dianggap persetujuan", () => {
    const [r] = susunRantai([c("a", null, "MENOLAK")]);
    expect(disetujui(r)).toBe(false);
  });

  it("penarikan mengakhiri persetujuan, draf penarikan belum", () => {
    const [r1] = susunRantai([c("a", null, "SETUJU"), c("b", "a", null)]);
    expect(disetujui(r1)).toBe(true);
    expect(r1.urutan.map((x) => x.id)).toEqual(["a", "b"]);
    const [r2] = susunRantai([c("b", "a", "DITARIK"), c("a", null, "SETUJU")]);
    expect(disetujui(r2)).toBe(false);
    expect(r2.efektif?.id).toBe("b");
  });

  it("draf tanpa keputusan tidak efektif", () => {
    const [r] = susunRantai([c("a", null, null)]);
    expect(r.efektif).toBeNull();
    expect(disetujui(r)).toBe(false);
  });
});

describe("skema consent", () => {
  it("tidak ada keputusan bawaan", () => {
    expect(keputusanSchema.safeParse({ alasan: "" }).success).toBe(false);
  });

  it("menolak tindakan ganda dan mengosongkan teks kosong", () => {
    const dasar = {
      tindakan: ["A"],
      indikasi: "  ",
      manfaat: "",
      risiko: "",
      alternatif: "",
      pemberiHubungan: null,
      pemberiNama: "",
      waliKeterangan: "",
      metodeBukti: null,
      buktiKeterangan: "",
    };
    expect(drafConsentSchema.parse(dasar).indikasi).toBeNull();
    expect(drafConsentSchema.safeParse({ ...dasar, tindakan: ["A", "a"] }).success).toBe(false);
  });

  it("tanda tangan wajib PNG, ber-stroke, dan berukuran minimal 240×120", () => {
    const ok = { png: "data:image/png;base64,AAAA", strokes: [[[1, 2, 0]]], lebar: 560, tinggi: 200 };
    expect(tandaTanganSchema.safeParse(ok).success).toBe(true);
    expect(tandaTanganSchema.safeParse({ ...ok, png: "data:image/jpeg;base64,AAAA" }).success).toBe(false);
    expect(tandaTanganSchema.safeParse({ ...ok, strokes: [] }).success).toBe(false);
    expect(tandaTanganSchema.safeParse({ ...ok, lebar: 200 }).success).toBe(false);
  });
});
