import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { siapkanDatabase } from "../support/db";
import { disetujui } from "@/lib/consent";
import { pasienSchema } from "@/lib/schemas/pasien";
import { drafConsentSchema } from "@/lib/schemas/consent";

let url: string;
let svc: typeof import("@/server/consent/service");
let pem: typeof import("@/server/pemeriksaan/service");
let pasienId: string;
let nomor = 0;

const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6300010000050001" +
    "0d0a2db40000000049454e44ae426082",
  "hex",
);

async function sql<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

async function periksa() {
  nomor++;
  return (await pem.buatPemeriksaan(pasienId, `uji-consent-${String(nomor).padStart(4, "0")}`)).id;
}

function isi(patch: Record<string, unknown> = {}) {
  return drafConsentSchema.parse({
    tindakan: ["Tindakan sintetis A (data uji)"],
    indikasi: "Indikasi sintetis",
    manfaat: "Manfaat sintetis",
    risiko: "Risiko sintetis",
    alternatif: "Alternatif sintetis",
    risikoTidakDilakukan: "Risiko bila tidak dilakukan (data uji)",
    pemberiHubungan: "PASIEN",
    pemberiNama: "Pasien Consent Uji",
    waliKeterangan: "",
    metodeBukti: "FORMULIR_KERTAS",
    buktiKeterangan: "",
    ...patch,
  });
}

async function drafLengkap(pemeriksaanId: string, patch: Record<string, unknown> = {}) {
  const d = await svc.buatDrafConsent(pemeriksaanId);
  return svc.simpanDrafConsent(d.id, d.revisi, isi(patch));
}

const ttd = {
  png: PNG,
  strokes: [
    [
      [10, 10, 0],
      [40, 30, 12],
    ],
  ],
  lebar: 560,
  tinggi: 200,
};

beforeAll(async () => {
  url = await siapkanDatabase("uji_consent");
  await sql(
    `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'P-', 4, 1, now())`,
  );
  await sql(
    `INSERT INTO profil_praktik (id, nama_dokter, str, sip, nama_praktik, alamat_praktik, zona_waktu, idle_menit, updated_at)
     VALUES (1, 'drg. Dokter Consent Uji', 'STR-UJI', 'SIP-UJI', 'Praktik Uji', 'Jalan Uji', 'Asia/Jakarta', 10, now())`,
  );
  const pasien = await import("@/server/pasien/service");
  const jenis = (await sql<{ id: number }>(`SELECT id FROM master_jenis_pasien LIMIT 1`))[0].id;
  pasienId = (
    await pasien.buatPasien(
      pasienSchema.parse({
        nama: "Pasien Consent Uji",
        tanggalLahir: "1990-01-01",
        nomorRmManual: "",
        nik: "",
        tempatLahir: "",
        jenisKelamin: "",
        alamat: "",
        agama: "",
        pekerjaan: "",
        statusPernikahan: "",
        kontak: "",
        jenisPasienId: String(jenis),
        riwayatPenyakitStatus: "BELUM_DIKETAHUI",
        riwayatPenyakit: "",
        alergiStatus: "BELUM_DIKETAHUI",
        alergi: "",
      }),
      { konfirmasiDuplikat: true },
    )
  ).id;
  pem = await import("@/server/pemeriksaan/service");
  svc = await import("@/server/consent/service");
});

// Sidik isi contoh consent lama, dihitung dengan rumus hitungHashConsent pada rilis 0.0.9 (sebelum kolom formulir).
const HASH_LAMA = "95f191bc8c9470ad39f798999ab9a65387e815aae0f208805b22416b0d402b58";

describe("keputusan consent (AC-09)", () => {
  it("persetujuan dan penolakan tercatat terpisah dan dapat ditelusuri", async () => {
    const id = await periksa();
    const a = await drafLengkap(id);
    const b = await drafLengkap(id, { tindakan: ["Tindakan sintetis B (data uji)"] });
    await svc.catatKeputusan(a.id, a.revisi, { keputusan: "SETUJU", alasan: null }, "WORKSPACE", null);
    await svc.catatKeputusan(b.id, b.revisi, { keputusan: "MENOLAK", alasan: "Ingin dipikirkan" }, "WORKSPACE", null);
    const rantai = await svc.ringkasanConsent(id);
    const setuju = rantai.find((r) => r.akar.id === a.id)!;
    const tolak = rantai.find((r) => r.akar.id === b.id)!;
    expect(disetujui(setuju)).toBe(true);
    expect(disetujui(tolak)).toBe(false);
    expect(tolak.efektif?.keputusan).toBe("MENOLAK");
    expect(tolak.efektif?.dokterPenjelas?.nama).toBe("drg. Dokter Consent Uji");
    expect(await svc.verifikasiHashConsent(a.id)).toBe(true);
    const audit = await sql<{ ringkasan: { keputusan: string } }>(
      `SELECT ringkasan FROM audit_log WHERE aksi = 'consent.keputusan' AND entitas_id = ANY($1::text[]) ORDER BY seq`,
      [[a.id, b.id]],
    );
    expect(audit.map((x) => x.ringkasan.keputusan)).toEqual(["SETUJU", "MENOLAK"]);
  });

  it("menolak keputusan tanpa penjelasan, pemberi, atau alasan", async () => {
    const id = await periksa();
    const kosong = await svc.buatDrafConsent(id);
    await expect(
      svc.catatKeputusan(kosong.id, kosong.revisi, { keputusan: "SETUJU", alasan: null }, "WORKSPACE", null),
    ).rejects.toThrow();
    const d = await drafLengkap(id);
    await expect(
      svc.catatKeputusan(d.id, d.revisi, { keputusan: "TIDAK_DIPERLUKAN", alasan: null }, "WORKSPACE", null),
    ).rejects.toThrow(/dasar/);
    await expect(
      svc.catatKeputusan(d.id, d.revisi, { keputusan: "DITARIK", alasan: null }, "WORKSPACE", null),
    ).rejects.toThrow();
    const r = await svc.catatKeputusan(
      d.id,
      d.revisi,
      { keputusan: "TIDAK_DIPERLUKAN", alasan: "Sesuai SOP sintetis" },
      "WORKSPACE",
      null,
    );
    expect(r.keputusan).toBe("TIDAK_DIPERLUKAN");
  });

  it("tanda tangan di layar wajib lewat layar pasien dengan PNG valid", async () => {
    const id = await periksa();
    const d = await drafLengkap(id, { metodeBukti: "TANDA_TANGAN_LAYAR" });
    await expect(
      svc.catatKeputusan(d.id, d.revisi, { keputusan: "SETUJU", alasan: null }, "WORKSPACE", null),
    ).rejects.toThrow(/layar pasien/);
    await expect(
      svc.catatKeputusan(d.id, d.revisi, { keputusan: "SETUJU", alasan: null }, "LAYAR_PASIEN", null),
    ).rejects.toThrow(/belum diisi/);
    await expect(
      svc.catatKeputusan(d.id, d.revisi, { keputusan: "SETUJU", alasan: null }, "LAYAR_PASIEN", {
        ...ttd,
        png: Buffer.from("bukan png"),
      }),
    ).rejects.toThrow(/Format/);
    const r = await svc.catatKeputusan(d.id, d.revisi, { keputusan: "SETUJU", alasan: null }, "LAYAR_PASIEN", ttd);
    expect(r.adaTandaTangan).toBe(true);
    expect(Buffer.from((await svc.tandaTanganConsent(d.id))!).equals(PNG)).toBe(true);
    expect(await svc.verifikasiHashConsent(d.id)).toBe(true);
  });

  it("penarikan membuat baris baru dan persetujuan lama tetap utuh", async () => {
    const id = await periksa();
    const d = await drafLengkap(id);
    const setuju = await svc.catatKeputusan(d.id, d.revisi, { keputusan: "SETUJU", alasan: null }, "WORKSPACE", null);
    const tarik = await svc.buatPenarikan(setuju.id);
    expect(tarik.consentSebelumnyaId).toBe(setuju.id);
    await expect(svc.buatPenarikan(setuju.id)).rejects.toThrow(/sudah dibuat/);
    await svc.catatKeputusan(
      tarik.id,
      tarik.revisi,
      { keputusan: "DITARIK", alasan: "Berubah pikiran" },
      "WORKSPACE",
      null,
    );
    const [r] = (await svc.ringkasanConsent(id)).filter((x) => x.akar.id === setuju.id);
    expect(r.urutan.map((x) => x.keputusan)).toEqual(["SETUJU", "DITARIK"]);
    expect(disetujui(r)).toBe(false);
    expect((await svc.ambilConsent(setuju.id))?.keputusan).toBe("SETUJU");
    expect(await svc.verifikasiHashConsent(setuju.id)).toBe(true);
  });

  it("isian formulir drg tersimpan, ikut sidik isi, dan disalin ke penarikan", async () => {
    const id = await periksa();
    const d = await drafLengkap(id, {
      diagnosis: "K01.1 Impaksi gigi 38 (data uji)",
      tataCara: "Odontektomi dengan anestesi lokal",
      prognosis: "Baik",
      perkiraanBiaya: "Rp 1.500.000",
      pemberiHubungan: "WALI",
      pemberiNama: "Wali Formulir Uji",
      waliKeterangan: "Istri",
      pemberiTglLahir: "1990-05-17",
      saksiNama: "Perawat Saksi Uji",
    });
    expect(d.isi).toMatchObject({
      diagnosis: "K01.1 Impaksi gigi 38 (data uji)",
      tataCara: "Odontektomi dengan anestesi lokal",
      risikoTidakDilakukan: "Risiko bila tidak dilakukan (data uji)",
      prognosis: "Baik",
      perkiraanBiaya: "Rp 1.500.000",
      pemberiTglLahir: "1990-05-17",
      saksiNama: "Perawat Saksi Uji",
      waliKeterangan: "Istri",
    });
    const setuju = await svc.catatKeputusan(d.id, d.revisi, { keputusan: "SETUJU", alasan: null }, "WORKSPACE", null);
    expect(await svc.verifikasiHashConsent(setuju.id)).toBe(true);
    // Mengubah isian formulir langsung di database membuat sidik isi tidak cocok.
    await sql(`ALTER TABLE consent DISABLE TRIGGER consent_terkunci`);
    try {
      await sql(`UPDATE consent SET saksi_nama = 'Saksi lain' WHERE id = $1`, [setuju.id]);
      expect(await svc.verifikasiHashConsent(setuju.id)).toBe(false);
      await sql(`UPDATE consent SET saksi_nama = 'Perawat Saksi Uji' WHERE id = $1`, [setuju.id]);
    } finally {
      await sql(`ALTER TABLE consent ENABLE TRIGGER consent_terkunci`);
    }
    const tarik = await svc.buatPenarikan(setuju.id);
    expect(tarik.isi).toMatchObject({
      diagnosis: d.isi.diagnosis,
      saksiNama: "Perawat Saksi Uji",
      pemberiTglLahir: "1990-05-17",
    });
  });

  it("sidik isi consent lama tidak berubah oleh kolom formulir yang kosong", () => {
    const dasar = {
      id: "0193a000-0000-7000-8000-0000000000aa",
      pemeriksaanId: "0193a000-0000-7000-8000-0000000000bb",
      consentSebelumnyaId: null,
      tindakanTerkait: [{ nama: "Tindakan lama", tindakanId: null }],
      indikasi: "Indikasi",
      manfaat: "Manfaat",
      risiko: "Risiko",
      alternatif: "Alternatif",
      pemberiHubungan: "PASIEN",
      pemberiNama: "Pasien Lama",
      waliKeterangan: null,
      metodeBukti: "FORMULIR_KERTAS",
      buktiKeterangan: null,
      keputusan: "SETUJU",
      alasan: null,
      dokterPenjelas: { nama: "drg. Lama", str: null, sip: null },
      diputuskanAt: new Date("2026-12-01T03:00:00Z"),
      dicatatMelalui: "WORKSPACE",
      tandaTanganPng: null,
    };
    // Nilai acuan dihitung dengan rumus sebelum kolom formulir ditambahkan.
    expect(svc.hitungHashConsent(dasar)).toBe(HASH_LAMA);
    const kosong = {
      ...dasar,
      diagnosis: null,
      tataCara: null,
      risikoTidakDilakukan: null,
      prognosis: null,
      perkiraanBiaya: null,
      pemberiTglLahir: null,
      saksiNama: null,
    };
    expect(svc.hitungHashConsent(kosong)).toBe(HASH_LAMA);
    expect(svc.hitungHashConsent({ ...kosong, prognosis: "Baik" })).not.toBe(HASH_LAMA);
  });

  it("penolakan tidak dapat ditarik atau diubah menjadi persetujuan", async () => {
    const id = await periksa();
    const d = await drafLengkap(id);
    const tolak = await svc.catatKeputusan(d.id, d.revisi, { keputusan: "MENOLAK", alasan: null }, "WORKSPACE", null);
    await expect(svc.buatPenarikan(tolak.id)).rejects.toThrow(/persetujuan/);
    await expect(sql(`UPDATE consent SET keputusan = 'SETUJU' WHERE id = $1`, [tolak.id])).rejects.toThrow(
      /tidak dapat diubah/,
    );
    await expect(
      sql(
        `INSERT INTO consent (id, pemeriksaan_id, consent_sebelumnya_id, diubah_at) VALUES (gen_random_uuid(), $1, $2, now())`,
        [id, tolak.id],
      ),
    ).rejects.toThrow(/penarikan/);
    expect((await svc.ambilConsent(tolak.id))?.keputusan).toBe("MENOLAK");
  });
});

describe("penguncian di database", () => {
  it("consent yang diputuskan tidak dapat diubah, dihapus, atau dikosongkan", async () => {
    const id = await periksa();
    const d = await drafLengkap(id);
    await svc.catatKeputusan(d.id, d.revisi, { keputusan: "SETUJU", alasan: null }, "WORKSPACE", null);
    await expect(sql(`UPDATE consent SET risiko = 'diubah' WHERE id = $1`, [d.id])).rejects.toThrow();
    await expect(sql(`DELETE FROM consent WHERE id = $1`, [d.id])).rejects.toThrow();
    await expect(sql(`TRUNCATE consent CASCADE`)).rejects.toThrow();
    await expect(svc.simpanDrafConsent(d.id, d.revisi + 1, isi())).rejects.toThrow(/sudah diputuskan/);
    await expect(svc.hapusDrafConsent(d.id)).rejects.toThrow();
  });

  it("database menolak keputusan setuju tanpa penjelasan meski melewati layanan", async () => {
    const id = await periksa();
    const d = await svc.buatDrafConsent(id);
    await expect(
      sql(
        `UPDATE consent SET keputusan = 'SETUJU', diputuskan_at = now(), hash_isi = 'x', dicatat_melalui = 'WORKSPACE',
         dokter_penjelas = '{}' WHERE id = $1`,
        [d.id],
      ),
    ).rejects.toThrow(/consent_/);
  });

  it("draf dapat dihapus dan revisi usang ditolak", async () => {
    const id = await periksa();
    const d = await drafLengkap(id);
    await expect(svc.simpanDrafConsent(d.id, d.revisi - 1, isi())).rejects.toThrow();
    await svc.hapusDrafConsent(d.id);
    expect(await svc.ambilConsent(d.id)).toBeNull();
  });

  it("consent baru hanya untuk pemeriksaan draf", async () => {
    const id = await periksa();
    await sql(`UPDATE pemeriksaan SET status = 'BATAL', batal_alasan = 'uji', batal_at = now() WHERE id = $1`, [id]);
    await expect(svc.buatDrafConsent(id)).rejects.toThrow(/draf/);
  });
});

describe("layar pasien", () => {
  it("hanya consent lengkap yang dapat ditampilkan dan mode tercatat di sesi", async () => {
    const id = await periksa();
    const [{ id: sesiId }] = await sql<{ id: string }>(
      `INSERT INTO sesi (id, token_hash) VALUES (gen_random_uuid(), md5(random()::text)) RETURNING id`,
    );
    const kosong = await svc.buatDrafConsent(id);
    await expect(svc.mulaiLayarPasien(sesiId, kosong.id)).rejects.toThrow(/Lengkapi/);
    const d = await drafLengkap(id, { metodeBukti: "TANDA_TANGAN_LAYAR" });
    await svc.mulaiLayarPasien(sesiId, d.id);
    expect((await sql(`SELECT mode_pasien_consent_id AS m FROM sesi WHERE id = $1`, [sesiId]))[0].m).toBe(d.id);
    expect(await svc.selesaiLayarPasien(sesiId)).toBe(id);
    expect((await sql(`SELECT mode_pasien_consent_id AS m FROM sesi WHERE id = $1`, [sesiId]))[0].m).toBeNull();
    const aksi = (
      await sql<{ aksi: string }>(`SELECT aksi FROM audit_log WHERE entitas_id = $1 ORDER BY seq`, [d.id])
    ).map((r) => r.aksi);
    expect(aksi).toEqual(["consent.layar_pasien_mulai", "consent.layar_pasien_selesai"]);
  });
});
