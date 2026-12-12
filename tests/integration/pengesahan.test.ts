import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { entriSintetis, importIcd10 } from "../../scripts/icd10.mjs";
import { seedKondisiSintetis } from "../../scripts/kondisi-gigi.mjs";
import { seedTindakanSintetis } from "../../scripts/tindakan.mjs";
import { siapkanDatabase } from "../support/db";
import { drafConsentSchema } from "@/lib/schemas/consent";
import { pembayaranSchema } from "@/lib/schemas/pembayaran";
import { pasienSchema } from "@/lib/schemas/pasien";
import { drafSchema, type DrafInput } from "@/lib/schemas/pemeriksaan";
import { tanggalKey, ZONA_DEFAULT } from "@/lib/time";

// Tanggal kontrol relatif terhadap hari ini agar uji tidak kedaluwarsa (tanggal tetap gagal setelah lewat).
const KONTROL = tanggalKey(new Date(Date.now() + 14 * 86_400_000), ZONA_DEFAULT);

let url: string;
let pem: typeof import("@/server/pemeriksaan/service");
let sah: typeof import("@/server/pemeriksaan/pengesahan");
let bayar: typeof import("@/server/pembayaran/service");
let consent: typeof import("@/server/consent/service");
let odo: typeof import("@/server/pemeriksaan/odontogram");
let pasienId: string;
let icd: { id: number; kode: string }[];
let master: Record<string, number>;
let kondisi: number;
let nomor = 0;

async function sql<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

function draf(patch: Partial<DrafInput> = {}) {
  return drafSchema.parse({
    waktuKunjungan: new Date(Date.now() - 3600_000).toISOString(),
    subjektif: "Keluhan sintetis",
    objektif: "Temuan sintetis",
    rencanaPerawatan: "Rencana sintetis",
    riwayatDikonfirmasi: true,
    diagnosis: [{ icdId: icd[0].id, peran: "UTAMA" }],
    tindakLanjut: { tidakAda: true, instruksi: "", tanggalKontrol: "" },
    tindakan: [],
    ...patch,
  });
}

async function periksa(patch: Partial<DrafInput> = {}) {
  nomor++;
  const { id } = await pem.buatPemeriksaan(pasienId, `uji-sah-${String(nomor).padStart(4, "0")}`);
  const r = await pem.simpanDraf(id, 1, draf(patch));
  return { id, revisi: r.revisi };
}

/** Kunci tindakan di versi yang sedang dikerjakan, dicari dari nama (bantuan uji). */
async function kunciTindakan(pemeriksaanId: string, nama: string) {
  const rows = await sql<{ kunci: string }>(
    `SELECT t.kunci FROM tindakan t JOIN pemeriksaan_versi v ON v.id = t.versi_id
     WHERE v.pemeriksaan_id = $1 AND v.status = 'DRAF' AND t.nama = $2 ORDER BY t.urutan`,
    [pemeriksaanId, nama],
  );
  return rows.map((r) => r.kunci);
}

async function setujui(
  pemeriksaanId: string,
  tindakan: string,
  keputusan: "SETUJU" | "MENOLAK" = "SETUJU",
  opsi: { tautan?: string[]; lepas?: string[] } = {},
) {
  const d = await consent.buatDrafConsent(pemeriksaanId);
  const s = await consent.simpanDrafConsent(
    d.id,
    d.revisi,
    drafConsentSchema.parse({
      tindakan: opsi.lepas ?? [],
      tautan: opsi.tautan ?? (await kunciTindakan(pemeriksaanId, tindakan)),
      indikasi: "Indikasi",
      manfaat: "Manfaat",
      risiko: "Risiko",
      alternatif: "Alternatif",
      risikoTidakDilakukan: "Risiko bila tidak dilakukan (data uji)",
      pemberiHubungan: "PASIEN",
      pemberiNama: "Pasien Sah Uji",
      waliKeterangan: "",
      metodeBukti: "FORMULIR_KERTAS",
      buktiKeterangan: "",
    }),
  );
  return consent.catatKeputusan(s.id, s.revisi, { keputusan, alasan: null }, "WORKSPACE", null);
}

async function versi(pemeriksaanId: string) {
  return sql<{ id: string; nomor_versi: number; jenis: string; status: string; subjektif: string }>(
    `SELECT id, nomor_versi, jenis::text, status::text, subjektif FROM pemeriksaan_versi WHERE pemeriksaan_id = $1 ORDER BY nomor_versi`,
    [pemeriksaanId],
  );
}

async function aktif(pemeriksaanId: string) {
  return (
    await sql<{ v: string; status: string }>(
      `SELECT versi_aktif_id AS v, status::text FROM pemeriksaan WHERE id = $1`,
      [pemeriksaanId],
    )
  )[0];
}

beforeAll(async () => {
  url = await siapkanDatabase("uji_pengesahan");
  await sql(
    `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'P-', 4, 1, now())`,
  );
  await sql(
    `INSERT INTO profil_praktik (id, nama_dokter, str, sip, nama_praktik, alamat_praktik, zona_waktu, idle_menit, updated_at)
     VALUES (1, 'drg. Dokter Sah Uji', 'STR-UJI', 'SIP-UJI', 'Praktik Uji', 'Jalan Uji', 'Asia/Jakarta', 10, now())`,
  );
  const c = new Client({ connectionString: url });
  await c.connect();
  await importIcd10(c, { nama: "Sintetis", versi: "uji", entri: entriSintetis(), sintetis: true });
  await seedTindakanSintetis(c);
  await seedKondisiSintetis(c);
  await c.end();
  icd = await sql<{ id: number; kode: string }>(`SELECT id, kode FROM icd10 ORDER BY kode LIMIT 3`);
  master = Object.fromEntries(
    (await sql<{ id: number; nama: string }>(`SELECT id, nama FROM master_tindakan`)).map((r) => [r.nama, r.id]),
  );
  kondisi = (await sql<{ id: number }>(`SELECT id FROM master_kondisi_gigi WHERE kode = 'SIN-P1'`))[0].id;
  const pasien = await import("@/server/pasien/service");
  const jenis = (await sql<{ id: number }>(`SELECT id FROM master_jenis_pasien LIMIT 1`))[0].id;
  pasienId = (
    await pasien.buatPasien(
      pasienSchema.parse({
        nama: "Pasien Sah Uji",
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
        riwayatPenyakitStatus: "TIDAK_ADA_DILAPORKAN",
        riwayatPenyakit: "",
        alergiStatus: "ADA",
        alergi: "Alergi sintetis",
      }),
      { konfirmasiDuplikat: true },
    )
  ).id;
  pem = await import("@/server/pemeriksaan/service");
  sah = await import("@/server/pemeriksaan/pengesahan");
  bayar = await import("@/server/pembayaran/service");
  consent = await import("@/server/consent/service");
  odo = await import("@/server/pemeriksaan/odontogram");
});

describe("tindakan", () => {
  it("beberapa tindakan tersimpan berurutan tanpa tertukar, nama dan flag consent dari master", async () => {
    const { id } = await periksa({
      tindakan: [
        {
          masterTindakanId: master["Tindakan sintetis A (data uji)"],
          nama: "Nama dari master",
          jumlah: "2",
          gigiFdi: "26",
          memerlukanConsent: false,
        },
        { masterTindakanId: null, nama: "Tindakan manual uji", jumlah: "1", gigiFdi: "", memerlukanConsent: null },
        {
          masterTindakanId: master["Tindakan sintetis B (data uji)"],
          nama: "Nama dari master",
          jumlah: "3",
          gigiFdi: "",
          memerlukanConsent: null,
        },
      ],
    });
    const w = await pem.ambilWorkspace(id);
    expect(w?.versiTampil.tindakan.map((t) => [t.nama, t.jumlah, t.gigiFdi, t.memerlukanConsent])).toEqual([
      ["Tindakan sintetis A (data uji)", 2, 26, true],
      ["Tindakan manual uji", 1, null, null],
      ["Tindakan sintetis B (data uji)", 3, null, false],
    ]);
  });

  it("jumlah dan nomor gigi divalidasi skema dan database", async () => {
    const t = { masterTindakanId: null, nama: "X", gigiFdi: "", memerlukanConsent: false };
    expect(() => draf({ tindakan: [{ ...t, jumlah: "0" }] })).toThrow();
    expect(() => draf({ tindakan: [{ ...t, jumlah: "1.5" }] })).toThrow();
    expect(() => draf({ tindakan: [{ ...t, jumlah: "1", gigiFdi: "19" }] })).toThrow();
    const { id } = await periksa();
    const v = (await aktif(id)).v;
    await expect(
      sql(
        `INSERT INTO tindakan (id, versi_id, urutan, nama, jumlah, kunci) VALUES (gen_random_uuid(), $1, 0, 'x', 0, gen_random_uuid())`,
        [v],
      ),
    ).rejects.toThrow(/tindakan_jumlah_valid/);
  });
});

describe("finalisasi", () => {
  it("ditolak bila belum lengkap dengan pesan per kriteria", async () => {
    const { id, revisi } = await periksa({ riwayatDikonfirmasi: false, diagnosis: [], subjektif: "", objektif: "" });
    const items = await sah.kelengkapanPemeriksaan(id);
    expect(items?.filter((i) => !i.ok).map((i) => i.kode)).toEqual(["riwayat", "soap", "diagnosis"]);
    await expect(sah.finalisasiPemeriksaan(id, revisi)).rejects.toMatchObject({
      fields: expect.objectContaining({ riwayat: expect.any(String), diagnosis: expect.any(String) }),
    });
    expect((await aktif(id)).status).toBe("DRAF");
  });

  it("tindakan yang memerlukan consent wajib punya persetujuan, penolakan tidak cukup", async () => {
    const tindakan = [
      {
        masterTindakanId: master["Tindakan sintetis A (data uji)"],
        nama: "Tindakan sintetis A (data uji)",
        jumlah: "1",
        gigiFdi: "",
        memerlukanConsent: null,
      },
      { masterTindakanId: null, nama: "Tindakan manual", jumlah: "1", gigiFdi: "", memerlukanConsent: null },
    ];
    const { id, revisi } = await periksa({ tindakan });
    let items = await sah.kelengkapanPemeriksaan(id);
    expect(items?.find((i) => i.kode === "consent-ditentukan")?.detail).toBe("Tindakan manual");
    const r = await pem.simpanDraf(
      id,
      revisi,
      draf({ tindakan: [tindakan[0], { ...tindakan[1], memerlukanConsent: false }] }),
    );
    await setujui(id, "Tindakan sintetis A (data uji)", "MENOLAK");
    items = await sah.kelengkapanPemeriksaan(id);
    expect(items?.find((i) => i.kode === "consent")).toMatchObject({
      ok: false,
      detail: "Tindakan sintetis A (data uji)",
    });
    await expect(sah.finalisasiPemeriksaan(id, r.revisi)).rejects.toThrow(/persetujuan/);
    // Nama ketik bebas yang sama persis tidak lagi dihitung; hanya tautan ke tindakan kunjungan (B-01).
    await setujui(id, "Tindakan sintetis A (data uji)", "SETUJU", {
      tautan: [],
      lepas: ["Tindakan sintetis A (data uji)"],
    });
    expect((await sah.kelengkapanPemeriksaan(id))?.find((i) => i.kode === "consent")?.ok).toBe(false);
    await setujui(id, "Tindakan sintetis A (data uji)");
    expect((await sah.kelengkapanPemeriksaan(id))?.every((i) => i.ok)).toBe(true);
    await sah.finalisasiPemeriksaan(id, r.revisi);
    expect((await aktif(id)).status).toBe("FINAL");
  });

  it("mengunci versi dengan snapshot identitas dan dokter", async () => {
    const { id, revisi } = await periksa();
    await expect(sah.finalisasiPemeriksaan(id, revisi - 1)).rejects.toThrow(/diubah di tempat lain/);
    await sah.finalisasiPemeriksaan(id, revisi);
    const [v] = await sql<{
      status: string;
      disahkan_at: Date;
      snapshot_identitas: { nama: string; alergi: string; umurSaatKunjungan: { tahun: number } };
      snapshot_dokter: { nama: string; str: string };
    }>(
      `SELECT v.status::text, v.disahkan_at, v.snapshot_identitas, v.snapshot_dokter FROM pemeriksaan p JOIN pemeriksaan_versi v ON v.id = p.versi_aktif_id WHERE p.id = $1`,
      [id],
    );
    expect(v.status).toBe("DISAHKAN");
    expect(v.disahkan_at).toBeTruthy();
    expect(v.snapshot_identitas).toMatchObject({ nama: "Pasien Sah Uji", alergi: "Alergi sintetis" });
    expect(v.snapshot_identitas.umurSaatKunjungan.tahun).toBeGreaterThanOrEqual(36);
    expect(v.snapshot_dokter).toMatchObject({ nama: "drg. Dokter Sah Uji", str: "STR-UJI" });
    await expect(pem.simpanDraf(id, revisi + 1, draf())).rejects.toThrow(/sudah final/);
    await expect(sah.finalisasiPemeriksaan(id, revisi + 1)).rejects.toThrow(/sudah final/);
    await expect(sql(`UPDATE pemeriksaan SET waktu_kunjungan = now() WHERE id = $1`, [id])).rejects.toThrow(
      /melalui koreksi/,
    );
    await expect(sql(`UPDATE pemeriksaan SET status = 'DRAF' WHERE id = $1`, [id])).rejects.toThrow(/melalui koreksi/);
    const audit = await sql(`SELECT 1 FROM audit_log WHERE aksi = 'pemeriksaan.finalisasi' AND entitas_id = $1`, [id]);
    expect(audit).toHaveLength(1);
  });
});

describe("koreksi (AC-14)", () => {
  it("versi asli dipertahankan dan versi aktif berganti hanya setelah pengesahan", async () => {
    const { id, revisi } = await periksa({
      subjektif: "Subjektif asli",
      tindakan: [{ masterTindakanId: null, nama: "Tindakan K", jumlah: "1", gigiFdi: "", memerlukanConsent: false }],
      tindakLanjut: { tidakAda: false, instruksi: "Kontrol", tanggalKontrol: KONTROL },
    });
    await odo.pilihDentisi(id, "PERMANEN");
    await odo.tambahTemuan(id, { fdi: 36, permukaan: "O_I", kondisiId: kondisi, catatan: null });
    await sah.finalisasiPemeriksaan(id, revisi);
    const v1 = (await aktif(id)).v;

    await expect(sah.sahkanKoreksi(id, 1)).rejects.toThrow(/sudah final/);
    const k = await sah.buatKoreksi(id, "Salah ketik subjektif");
    expect(k.nomorVersi).toBe(2);
    await expect(sah.buatKoreksi(id, "Lagi")).rejects.toThrow(/sudah dibuat/);
    const w = await pem.ambilWorkspace(id);
    expect(w?.versiTampil.id).toBe(k.id);
    expect(w?.versiTampil.tindakan.map((t) => t.nama)).toEqual(["Tindakan K"]);
    expect(w?.versiTampil.tindakLanjut?.tanggalKontrol).toBe(KONTROL);
    expect((await odo.ambilOdontogram(k.id)).temuan).toHaveLength(1);
    expect((await aktif(id)).v).toBe(v1);

    const [{ revisi: rk }] = await sql<{ revisi: number }>(`SELECT revisi FROM pemeriksaan_versi WHERE id = $1`, [
      k.id,
    ]);
    await expect(
      pem.simpanDraf(id, rk, draf({ subjektif: "Subjektif koreksi", waktuKunjungan: new Date().toISOString() })),
    ).rejects.toThrow(/melalui koreksi/);
    const w0 = await pem.ambilWorkspace(id);
    const r = await pem.simpanDraf(
      id,
      rk,
      draf({
        subjektif: "Subjektif koreksi",
        waktuKunjungan: w0!.waktuKunjungan.toISOString(),
        tindakan: [{ masterTindakanId: null, nama: "Tindakan K", jumlah: "1", gigiFdi: "", memerlukanConsent: false }],
        tindakLanjut: { tidakAda: false, instruksi: "Kontrol", tanggalKontrol: KONTROL },
      }),
    );
    expect((await sah.perbandinganKoreksi(id))?.map((p) => p.bagian)).toEqual(["Subjektif"]);
    expect((await aktif(id)).v).toBe(v1);

    const hasil = await sah.sahkanKoreksi(id, r.revisi);
    expect(hasil.perubahan).toEqual([{ bagian: "Subjektif", sebelum: "Subjektif asli", sesudah: "Subjektif koreksi" }]);
    const vs = await versi(id);
    expect(vs.map((v) => [v.nomor_versi, v.jenis, v.status, v.subjektif])).toEqual([
      [1, "AWAL", "DIGANTIKAN", "Subjektif asli"],
      [2, "KOREKSI", "DISAHKAN", "Subjektif koreksi"],
    ]);
    expect((await aktif(id)).v).toBe(k.id);
    const [a] = await sql<{ ringkasan: { bagianBerubah: string[] } }>(
      `SELECT ringkasan FROM audit_log WHERE aksi = 'pemeriksaan.koreksi_sahkan' AND entitas_id = $1`,
      [id],
    );
    expect(a.ringkasan.bagianBerubah).toEqual(["Subjektif"]);
    await expect(sql(`UPDATE pemeriksaan_versi SET subjektif = 'x' WHERE id = $1`, [v1])).rejects.toThrow();
    await expect(sql(`UPDATE pemeriksaan_versi SET subjektif = 'x' WHERE id = $1`, [k.id])).rejects.toThrow();
  });

  it("koreksi yang dibuang tetap tersimpan tanpa mengganti versi aktif", async () => {
    const { id, revisi } = await periksa();
    await sah.finalisasiPemeriksaan(id, revisi);
    const v1 = (await aktif(id)).v;
    await sah.buatKoreksi(id, "Percobaan koreksi");
    await sah.buangKoreksi(id);
    expect((await aktif(id)).v).toBe(v1);
    expect((await versi(id)).map((v) => v.status)).toEqual(["DISAHKAN", "DIBUANG"]);
    await sah.buatKoreksi(id, "Koreksi kedua");
    expect((await versi(id)).map((v) => v.nomor_versi)).toEqual([1, 2, 3]);
  });

  it("koreksi yang menambah tindakan ber-consent dapat disahkan setelah consent dicatat", async () => {
    const { id, revisi } = await periksa();
    await sah.finalisasiPemeriksaan(id, revisi);
    await expect(consent.buatDrafConsent(id)).rejects.toThrow(/draf/);

    const k = await sah.buatKoreksi(id, "Tindakan terlewat dicatat");
    const [{ revisi: rk }] = await sql<{ revisi: number }>(`SELECT revisi FROM pemeriksaan_versi WHERE id = $1`, [
      k.id,
    ]);
    const w0 = await pem.ambilWorkspace(id);
    const r = await pem.simpanDraf(
      id,
      rk,
      draf({
        waktuKunjungan: w0!.waktuKunjungan.toISOString(),
        tindakan: [
          {
            masterTindakanId: master["Tindakan sintetis A (data uji)"],
            nama: "Tindakan sintetis A (data uji)",
            jumlah: "1",
            gigiFdi: "",
            memerlukanConsent: null,
          },
        ],
      }),
    );
    expect((await sah.kelengkapanPemeriksaan(id))?.find((i) => i.kode === "consent")?.ok).toBe(false);
    await expect(sah.sahkanKoreksi(id, r.revisi)).rejects.toThrow(/persetujuan/);

    await setujui(id, "Tindakan sintetis A (data uji)");
    const [buat] = await sql<{ ringkasan: { versiKoreksiId: string } }>(
      `SELECT ringkasan FROM audit_log WHERE aksi = 'consent.buat_saat_koreksi' AND ringkasan->>'pemeriksaanId' = $1`,
      [id],
    );
    expect(buat.ringkasan.versiKoreksiId).toBe(k.id);
    const [putus] = await sql<{ ringkasan: { versiKoreksiId: string } }>(
      `SELECT ringkasan FROM audit_log WHERE aksi = 'consent.keputusan' AND ringkasan->>'pemeriksaanId' = $1`,
      [id],
    );
    expect(putus.ringkasan.versiKoreksiId).toBe(k.id);

    await sah.sahkanKoreksi(id, r.revisi);
    expect((await aktif(id)).v).toBe(k.id);
    await expect(consent.buatDrafConsent(id)).rejects.toThrow(/draf/);
  });

  it("membuang koreksi ikut membuang draf consent yang dimulai di dalamnya", async () => {
    const { id, revisi } = await periksa();
    await sah.finalisasiPemeriksaan(id, revisi);
    // Draf lama dari versi sebelum finalisasi menahan draf (data instalasi lama).
    const [sebelum] = await sql<{ id: string }>(
      `INSERT INTO consent (id, pemeriksaan_id, dibuat_at, diubah_at) VALUES (gen_random_uuid(), $1, now() - interval '1 hour', now()) RETURNING id`,
      [id],
    );
    await sah.buatKoreksi(id, "Percobaan consent dalam koreksi");
    await setujui(id, "Tindakan sintetis A (data uji)", "SETUJU", {
      tautan: [],
      lepas: ["Tindakan sintetis A (data uji)"],
    });
    const drafKoreksi = await consent.buatDrafConsent(id);
    await sah.buangKoreksi(id);

    const sisa = await consent.daftarConsent(id);
    expect(sisa.map((c) => [c.id === sebelum.id, c.keputusan])).toEqual([
      [true, null],
      [false, "SETUJU"],
    ]);
    expect(await consent.ambilConsent(drafKoreksi.id)).toBeNull();
    const [a] = await sql<{ ringkasan: { drafConsentDibuang: string[] } }>(
      `SELECT ringkasan FROM audit_log WHERE aksi = 'pemeriksaan.koreksi_buang' AND entitas_id = $1`,
      [id],
    );
    expect(a.ringkasan.drafConsentDibuang).toEqual([drafKoreksi.id]);
  });

  it("draf consent yang belum diputuskan menahan finalisasi dan pengesahan koreksi (A-03)", async () => {
    const { id, revisi } = await periksa();
    const d = await consent.buatDrafConsent(id);
    expect((await sah.kelengkapanPemeriksaan(id))?.find((i) => i.kode === "consent-draf")).toMatchObject({
      ok: false,
      detail: "Tanpa tindakan terkait",
    });
    await expect(sah.finalisasiPemeriksaan(id, revisi)).rejects.toThrow(/draf consent/i);
    await consent.hapusDrafConsent(d.id);
    await sah.finalisasiPemeriksaan(id, revisi);

    const k = await sah.buatKoreksi(id, "Consent ditinggal sebagai draf");
    const [{ revisi: rk }] = await sql<{ revisi: number }>(`SELECT revisi FROM pemeriksaan_versi WHERE id = $1`, [
      k.id,
    ]);
    const lagi = await consent.buatDrafConsent(id);
    await expect(sah.sahkanKoreksi(id, rk)).rejects.toThrow(/draf consent/i);
    await consent.hapusDrafConsent(lagi.id);
    await sah.sahkanKoreksi(id, rk);
  });

  it("koreksi tidak dapat dibuat dari draf", async () => {
    const { id } = await periksa();
    await expect(sah.buatKoreksi(id, "Tidak boleh")).rejects.toThrow(/hanya untuk pemeriksaan final/);
  });
});

describe("pembatalan", () => {
  it("hanya dari draf, beralasan, dan tidak menghapus isi", async () => {
    const { id } = await periksa({ subjektif: "Isi tetap ada" });
    await sah.batalkanPemeriksaan(id, "Pasien tidak jadi diperiksa");
    const [p] = await sql<{ status: string; batal_alasan: string }>(
      `SELECT status::text, batal_alasan FROM pemeriksaan WHERE id = $1`,
      [id],
    );
    expect(p).toEqual({ status: "BATAL", batal_alasan: "Pasien tidak jadi diperiksa" });
    expect((await versi(id)).map((v) => [v.status, v.subjektif])).toEqual([["DIBUANG", "Isi tetap ada"]]);
    await expect(pem.simpanDraf(id, 2, draf())).rejects.toThrow(/dibatalkan/);
    await expect(sql(`UPDATE pemeriksaan SET status = 'DRAF' WHERE id = $1`, [id])).rejects.toThrow(/dibatalkan/);
    const f = await periksa();
    await sah.finalisasiPemeriksaan(f.id, f.revisi);
    await expect(sah.batalkanPemeriksaan(f.id, "Tidak boleh")).rejects.toThrow(/sudah final/);
  });
});

describe("pembayaran", () => {
  type Item = {
    jenis: "TINDAKAN" | "OBAT" | "BAHAN" | "LAINNYA";
    masterTindakanId?: number | null;
    nama: string;
    jumlah?: string;
    tarif: string;
  };
  const tagihan = (
    item: Item[],
    lain: Partial<{
      potongan: { jenis: "NOMINAL" | "PERSEN"; nilai: string; alasan: string } | null;
      metode: string;
      metodeKeterangan: string;
      uangDiterima: string;
      tanggalBayar: string;
      catatan: string;
    }> = {},
  ) =>
    pembayaranSchema.parse({
      item: item.map((i) => ({ masterTindakanId: null, jumlah: "1", ...i })),
      potongan: null,
      metode: "TUNAI",
      metodeKeterangan: "",
      uangDiterima: "0",
      tanggalBayar: "2026-11-29",
      catatan: "",
      ...lain,
    });
  // Satu baris biaya yang langsung dibayar pas, setara catatan nominal lama.
  const data = (nominal: string, tanggal = "2026-11-29", catatan = "") =>
    tagihan([{ jenis: "LAINNYA", nama: "Biaya kunjungan", tarif: nominal }], {
      uangDiterima: nominal,
      tanggalBayar: tanggal,
      catatan,
    });

  it("belum diisi berbeda dari nol dan klik berulang tidak membuat entri ganda", async () => {
    const { id } = await periksa();
    expect((await bayar.ambilPembayaran(id)).pembayaran).toBeNull();
    const hasil = await Promise.all([
      bayar.simpanPembayaran(id, 0, data("0"), null),
      bayar.simpanPembayaran(id, 0, data("0"), null),
      bayar.simpanPembayaran(id, 0, data("0"), null),
    ]);
    expect(hasil.every((h) => h.nominal === 0 && h.revisi === 1 && h.status === "TANPA_BIAYA")).toBe(true);
    expect(new Set(hasil.map((h) => h.nomorTransaksi)).size).toBe(1);
    expect(await sql(`SELECT 1 FROM pembayaran WHERE pemeriksaan_id = $1`, [id])).toHaveLength(1);
    await expect(bayar.simpanPembayaran(id, 0, data("5.000"), null)).rejects.toThrow(/diubah di tempat lain/);
    const ubah = await bayar.simpanPembayaran(id, 1, data("Rp150.000", "2026-11-29", "Tunai"), null);
    expect(ubah).toMatchObject({ nominal: 150000, revisi: 2, catatan: "Tunai", status: "LUNAS" });
    expect(ubah.nomorTransaksi).toBe(hasil[0].nomorTransaksi);
    expect((await bayar.ambilPembayaran(id)).riwayat).toHaveLength(0);
  });

  it("tanggal bayar di masa depan ditolak tanpa membuat entri (R-05)", async () => {
    const { id } = await periksa();
    const lusa = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    await expect(bayar.simpanPembayaran(id, 0, data("Rp100.000", lusa), null)).rejects.toThrow(
      /Tanggal bayar tidak boleh di masa depan/,
    );
    await expect(bayar.simpanPembayaran(id, 0, data("Rp100.000", "2099-12-31"), null)).rejects.toThrow(/masa depan/);
    expect(await sql(`SELECT 1 FROM pembayaran WHERE pemeriksaan_id = $1`, [id])).toHaveLength(0);
    expect(await sql(`SELECT 1 FROM nomor_transaksi_harian WHERE tanggal >= $1::date`, [lusa])).toHaveLength(0);
    const kemarin = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    const r = await bayar.simpanPembayaran(id, 0, data("Rp100.000", kemarin), null);
    expect(r).toMatchObject({ nominal: 100000, tanggalBayar: kemarin });
    await expect(bayar.simpanPembayaran(id, 1, data("Rp100.000", "2099-12-31"), null)).rejects.toThrow(/masa depan/);
    expect((await bayar.ambilPembayaran(id)).pembayaran).toMatchObject({ tanggalBayar: kemarin, revisi: 1 });
  });

  it("nominal, potongan, dan metode divalidasi", () => {
    expect(() => data("-1")).toThrow();
    expect(() => data("1.500,50")).toThrow();
    expect(() => data("")).toThrow();
    expect(() => data("1000000000000")).toThrow();
    expect(data("1.500.000").uangDiterima).toBe(1500000);
    const satu: Item[] = [{ jenis: "OBAT", nama: "Obat kumur", tarif: "10.000" }];
    expect(() => tagihan(satu, { potongan: { jenis: "PERSEN", nilai: "101", alasan: "Uji" } })).toThrow(/maksimal 100/);
    expect(() => tagihan(satu, { potongan: { jenis: "NOMINAL", nilai: "1.000", alasan: "" } })).toThrow(/Alasan/);
    expect(() => tagihan(satu, { metode: "LAINNYA" })).toThrow(/Sebutkan/);
    expect(() => tagihan(satu, { metode: "CEK" })).toThrow();
    expect(() => tagihan([{ jenis: "OBAT", nama: "", tarif: "1" }])).toThrow(/Nama biaya/);
    expect(() => tagihan([{ jenis: "OBAT", nama: "X", jumlah: "0", tarif: "1" }])).toThrow(/Jumlah/);
  });

  it("menghitung subtotal, potongan persen, total, kembalian, dan menyalin tarif master", async () => {
    const { id } = await periksa();
    const mid = Object.values(master)[0];
    await sql(`UPDATE master_tindakan SET tarif = 150000 WHERE id = $1`, [mid]);
    const r = await bayar.simpanPembayaran(
      id,
      0,
      tagihan(
        [
          { jenis: "TINDAKAN", masterTindakanId: mid, nama: "Tindakan master", jumlah: "2", tarif: "140.000" },
          { jenis: "OBAT", nama: "Obat kumur", jumlah: "1", tarif: "25.333" },
          { jenis: "BAHAN", nama: "Bahan tambal", jumlah: "3", tarif: "5.000" },
        ],
        { potongan: { jenis: "PERSEN", nilai: "10", alasan: "Keluarga staf" }, uangDiterima: "300.000" },
      ),
      null,
    );
    // 2×140.000 + 25.333 + 3×5.000 = 320.333; 10% = 32.033,3 → 32.033; total 288.300
    expect(r.tagihan).toMatchObject({
      subtotal: 320333,
      potongan: { jenis: "PERSEN", nilai: 10, alasan: "Keluarga staf", rupiah: 32033 },
      total: 288300,
      uangDiterima: 300000,
      kembalian: 11700,
      sisa: 0,
    });
    expect(r).toMatchObject({ nominal: 288300, status: "LUNAS", metode: "TUNAI" });
    expect(r.nomorTransaksi).toMatch(/^TRX-20261129-\d{4}$/);
    expect(r.tagihan!.item[0]).toMatchObject({ tarif: 140000, tarifMaster: 150000, subtotal: 280000 });

    await sql(`UPDATE master_tindakan SET tarif = 999000 WHERE id = $1`, [mid]);
    const lagi = (await bayar.ambilPembayaran(id)).pembayaran!;
    expect(lagi.tagihan!.item[0]).toMatchObject({ tarif: 140000, tarifMaster: 150000 });
    expect(lagi.tagihan!.total).toBe(288300);
    await sql(`UPDATE master_tindakan SET tarif = NULL WHERE id = $1`, [mid]);
  });

  it("pembayaran sebagian menyisakan tagihan; non-tunai dan potongan berlebih ditolak", async () => {
    const { id } = await periksa();
    const item: Item[] = [{ jenis: "LAINNYA", nama: "Perawatan", tarif: "500.000" }];
    const r = await bayar.simpanPembayaran(id, 0, tagihan(item, { metode: "TRANSFER", uangDiterima: "200.000" }), null);
    expect(r).toMatchObject({ nominal: 200000, status: "SEBAGIAN" });
    expect(r.tagihan).toMatchObject({ total: 500000, sisa: 300000, kembalian: 0 });
    await expect(
      bayar.simpanPembayaran(id, 1, tagihan(item, { metode: "QRIS", uangDiterima: "600.000" }), null),
    ).rejects.toThrow(/non-tunai/);
    await expect(
      bayar.simpanPembayaran(
        id,
        1,
        tagihan(item, { potongan: { jenis: "NOMINAL", nilai: "600.000", alasan: "Uji" }, uangDiterima: "0" }),
        null,
      ),
    ).rejects.toThrow(/melebihi subtotal/);
    const belum = await bayar.simpanPembayaran(id, 1, tagihan(item, { metode: "DEBIT", uangDiterima: "0" }), null);
    expect(belum).toMatchObject({ status: "BELUM_DIBAYAR", nominal: 0 });
    const lain = await bayar.simpanPembayaran(
      id,
      2,
      tagihan(item, { metode: "LAINNYA", metodeKeterangan: "Dompet digital", uangDiterima: "500.000" }),
      null,
    );
    expect(lain).toMatchObject({ status: "LUNAS", metode: "LAINNYA", metodeKeterangan: "Dompet digital" });
  });

  it("database menolak angka tagihan yang tidak konsisten", async () => {
    const { id } = await periksa();
    await bayar.simpanPembayaran(id, 0, data("100.000"), null);
    await expect(sql(`UPDATE pembayaran SET total = 1 WHERE pemeriksaan_id = $1`, [id])).rejects.toThrow(
      /pembayaran_tagihan_valid/,
    );
    await expect(
      sql(
        `UPDATE pembayaran_item SET tarif = 5
         WHERE pembayaran_id = (SELECT id FROM pembayaran WHERE pemeriksaan_id = $1)`,
        [id],
      ),
    ).rejects.toThrow(/pembayaran_item_valid/);
  });

  it("nomor transaksi berurutan per tanggal dan tidak dipakai ulang setelah dihapus", async () => {
    const tgl = "2026-10-15";
    const a = await periksa();
    const b = await periksa();
    const na = (await bayar.simpanPembayaran(a.id, 0, data("1.000", tgl), null)).nomorTransaksi;
    await bayar.hapusPembayaran(a.id, 1, null);
    const nb = (await bayar.simpanPembayaran(b.id, 0, data("1.000", tgl), null)).nomorTransaksi;
    const na2 = (await bayar.simpanPembayaran(a.id, 0, data("1.000", tgl), null)).nomorTransaksi;
    expect([na, nb, na2]).toEqual(["TRX-20261015-0001", "TRX-20261015-0002", "TRX-20261015-0003"]);
  });

  it("perubahan setelah final wajib alasan, tercatat, dan tidak mengubah versi klinis (AC-12)", async () => {
    const { id, revisi } = await periksa();
    await bayar.simpanPembayaran(id, 0, data("100.000"), null);
    await sah.finalisasiPemeriksaan(id, revisi);
    const sebelum = await sql(
      `SELECT v.* FROM pemeriksaan p JOIN pemeriksaan_versi v ON v.id = p.versi_aktif_id WHERE p.id = $1`,
      [id],
    );
    await expect(bayar.simpanPembayaran(id, 1, data("120.000"), null)).rejects.toThrow(/alasan/);
    await expect(sql(`UPDATE pembayaran SET nominal = 1 WHERE pemeriksaan_id = $1`, [id])).rejects.toThrow(
      /wajib disertai alasan/,
    );
    await expect(sql(`DELETE FROM pembayaran WHERE pemeriksaan_id = $1`, [id])).rejects.toThrow(
      /wajib disertai alasan/,
    );
    await expect(
      sql(`DELETE FROM pembayaran_item WHERE pembayaran_id = (SELECT id FROM pembayaran WHERE pemeriksaan_id = $1)`, [
        id,
      ]),
    ).rejects.toThrow(/wajib disertai alasan/);
    const r = await bayar.simpanPembayaran(id, 1, data("120.000"), "Salah input nominal");
    expect(r.nominal).toBe(120000);
    const { riwayat } = await bayar.ambilPembayaran(id);
    expect(riwayat).toEqual([
      expect.objectContaining({
        nominalSebelum: 100000,
        nominalSesudah: 120000,
        totalSebelum: 100000,
        totalSesudah: 120000,
        alasan: "Salah input nominal",
      }),
    ]);
    await expect(sql(`UPDATE pembayaran_revisi SET alasan = 'x'`)).rejects.toThrow();
    await expect(sql(`DELETE FROM pembayaran_revisi`)).rejects.toThrow();
    const sesudah = await sql(
      `SELECT v.* FROM pemeriksaan p JOIN pemeriksaan_versi v ON v.id = p.versi_aktif_id WHERE p.id = $1`,
      [id],
    );
    expect(sesudah).toEqual(sebelum);
    const aksi = (
      await sql<{ aksi: string }>(
        `SELECT aksi FROM audit_log WHERE entitas_id = $1 AND aksi LIKE 'pembayaran.%' ORDER BY seq`,
        [id],
      )
    ).map((a) => a.aksi);
    expect(aksi).toEqual(["pembayaran.catat", "pembayaran.ubah"]);
    await expect(bayar.hapusPembayaran(id, 2, null)).rejects.toThrow(/alasan/);
    await bayar.hapusPembayaran(id, 2, "Pembayaran tercatat di kunjungan lain");
    expect((await bayar.ambilPembayaran(id)).pembayaran).toBeNull();
    expect((await bayar.ambilPembayaran(id)).riwayat.at(-1)).toMatchObject({ nominalSesudah: null });
  });

  it("pembayaran dapat dicatat pertama kali setelah final tanpa alasan, tidak pada kunjungan batal", async () => {
    const a = await periksa();
    await sah.finalisasiPemeriksaan(a.id, a.revisi);
    expect((await bayar.simpanPembayaran(a.id, 0, data("50.000"), null)).nominal).toBe(50000);
    const b = await periksa();
    await sah.batalkanPemeriksaan(b.id, "Batal uji");
    await expect(bayar.simpanPembayaran(b.id, 0, data("1"), null)).rejects.toThrow(/dibatalkan/);
  });
});

describe("consent tertaut ke tindakan lewat kunci (B-01)", () => {
  const A = "Tindakan sintetis A (data uji)";
  const tA = (gigiFdi: string, kunci?: string, jumlah = "1") => ({
    kunci,
    masterTindakanId: master[A],
    nama: A,
    jumlah,
    gigiFdi,
    memerlukanConsent: null,
  });
  const consentItem = async (id: string) => (await sah.kelengkapanPemeriksaan(id))?.find((i) => i.kode === "consent");

  it("kunci tindakan bertahan saat autosave; kunci kosong, tidak valid, atau ganda diganti", async () => {
    const k = crypto.randomUUID();
    const { id, revisi } = await periksa({ tindakan: [tA("11", k), tA("21")] });
    const [k11, k21] = await kunciTindakan(id, A);
    expect(k11).toBe(k);
    expect(k21).toMatch(/^[0-9a-f-]{36}$/);
    await pem.simpanDraf(id, revisi, draf({ tindakan: [tA("11", k), tA("21", k21), tA("31", k), tA("41", "bukan")] }));
    const kini = await kunciTindakan(id, A);
    expect(kini.slice(0, 2)).toEqual([k, k21]);
    expect(new Set(kini).size).toBe(4);
  });

  it("satu consent mencakup beberapa gigi secara eksplisit; gigi yang tidak dipilih tetap kurang", async () => {
    const { id, revisi } = await periksa({ tindakan: [tA("11"), tA("21")] });
    const [k11, k21] = await kunciTindakan(id, A);
    await setujui(id, A, "SETUJU", { tautan: [k11] });
    expect(await consentItem(id)).toMatchObject({ ok: false, detail: `${A} (gigi 21)` });
    await expect(sah.finalisasiPemeriksaan(id, revisi)).rejects.toThrow(/persetujuan/);

    const dua = await periksa({ tindakan: [tA("11"), tA("21")] });
    const c = await setujui(dua.id, A, "SETUJU", { tautan: await kunciTindakan(dua.id, A) });
    expect(c.isi.tautan.map((t) => t.gigiFdi)).toEqual([11, 21]);
    expect(c.isi.tindakan).toEqual([`${A} (gigi 11)`, `${A} (gigi 21)`]);
    expect(await consent.verifikasiHashConsent(c.id)).toBe(true);
    const [json] = await sql<{ t: { tindakanId: string; gigiFdi: number }[] }>(
      `SELECT tindakan_terkait AS t FROM consent WHERE id = $1`,
      [c.id],
    );
    expect(json.t.map((x) => x.gigiFdi)).toEqual([11, 21]);
    expect(json.t.every((x) => x.tindakanId)).toBe(true);
    await sah.finalisasiPemeriksaan(dua.id, dua.revisi);
    expect((await aktif(dua.id)).status).toBe("FINAL");
    expect(k21).not.toBe(k11);
  });

  it("tindakan yang diubah setelah persetujuan tidak dianggap disetujui", async () => {
    const { id, revisi } = await periksa({ tindakan: [tA("46")] });
    const [k] = await kunciTindakan(id, A);
    await setujui(id, A);
    expect((await consentItem(id))?.ok).toBe(true);
    const r = await pem.simpanDraf(id, revisi, draf({ tindakan: [tA("47", k)] }));
    expect(await consentItem(id)).toMatchObject({ ok: false, detail: `${A} (gigi 47) (berubah setelah persetujuan)` });
    await expect(sah.finalisasiPemeriksaan(id, r.revisi)).rejects.toThrow(/persetujuan/);
    // Dikembalikan seperti saat disetujui: berlaku lagi.
    const r2 = await pem.simpanDraf(id, r.revisi, draf({ tindakan: [tA("46", k)] }));
    expect((await consentItem(id))?.ok).toBe(true);
    // Jumlah bertambah juga dianggap berubah.
    await pem.simpanDraf(id, r2.revisi, draf({ tindakan: [tA("46", k, "2")] }));
    expect((await consentItem(id))?.ok).toBe(false);
  });

  it("kunci ikut disalin ke versi koreksi sehingga persetujuan tetap berlaku", async () => {
    const { id, revisi } = await periksa({ tindakan: [tA("36")] });
    const [k] = await kunciTindakan(id, A);
    await setujui(id, A);
    await sah.finalisasiPemeriksaan(id, revisi);
    const kor = await sah.buatKoreksi(id, "Koreksi catatan");
    expect(await kunciTindakan(id, A)).toEqual([k]);
    expect((await consentItem(id))?.ok).toBe(true);
    const [{ revisi: rk }] = await sql<{ revisi: number }>(`SELECT revisi FROM pemeriksaan_versi WHERE id = $1`, [
      kor.id,
    ]);
    await sah.sahkanKoreksi(id, rk);
    expect((await aktif(id)).v).toBe(kor.id);
  });

  it("menolak tautan ke tindakan yang tidak ada di kunjungan dan keputusan bila tindakan berubah sejak disimpan", async () => {
    const { id, revisi } = await periksa({ tindakan: [tA("16")] });
    const [k] = await kunciTindakan(id, A);
    const d = await consent.buatDrafConsent(id);
    const isi = (tautan: string[]) =>
      drafConsentSchema.parse({
        tindakan: [],
        tautan,
        indikasi: "Indikasi",
        manfaat: "Manfaat",
        risiko: "Risiko",
        alternatif: "Alternatif",
        risikoTidakDilakukan: "Risiko bila tidak dilakukan (data uji)",
        pemberiHubungan: "PASIEN",
        pemberiNama: "Pasien Sah Uji",
        waliKeterangan: "",
        metodeBukti: "FORMULIR_KERTAS",
        buktiKeterangan: "",
      });
    await expect(consent.simpanDrafConsent(d.id, d.revisi, isi([crypto.randomUUID()]))).rejects.toThrow(
      /tidak ada di daftar tindakan/,
    );
    const s = await consent.simpanDrafConsent(d.id, d.revisi, isi([k]));
    await pem.simpanDraf(id, revisi, draf({ tindakan: [tA("17", k)] }));
    await expect(
      consent.catatKeputusan(s.id, s.revisi, { keputusan: "SETUJU", alasan: null }, "WORKSPACE", null),
    ).rejects.toThrow(/berubah sejak consent disimpan/);
    // Disimpan ulang: salinan tindakan diperbarui, keputusan dapat dicatat.
    const s2 = await consent.simpanDrafConsent(s.id, s.revisi, isi([k]));
    expect(s2.isi.tautan[0].gigiFdi).toBe(17);
    await consent.catatKeputusan(s2.id, s2.revisi, { keputusan: "SETUJU", alasan: null }, "WORKSPACE", null);
    expect((await consentItem(id))?.ok).toBe(true);
  });

  it("tautan terkunci setelah diputuskan; penarikan mewarisi tautan dan mencabut persetujuan", async () => {
    const { id } = await periksa({ tindakan: [tA("26")] });
    const c = await setujui(id, A);
    await expect(sql(`DELETE FROM consent_tindakan WHERE consent_id = $1`, [c.id])).rejects.toThrow(
      /tidak dapat diubah/,
    );
    await expect(
      sql(
        `INSERT INTO consent_tindakan (consent_id, tindakan_kunci, urutan, nama, jumlah) VALUES ($1, gen_random_uuid(), 9, 'x', 1)`,
        [c.id],
      ),
    ).rejects.toThrow(/tidak dapat diubah/);
    await expect(sql(`UPDATE consent_tindakan SET gigi_fdi = 27 WHERE consent_id = $1`, [c.id])).rejects.toThrow(
      /tidak dapat diubah/,
    );

    const tarik = await consent.buatPenarikan(c.id);
    expect(tarik.isi.tautan).toEqual(c.isi.tautan);
    await consent.catatKeputusan(tarik.id, tarik.revisi, { keputusan: "DITARIK", alasan: null }, "WORKSPACE", null);
    expect(await consentItem(id)).toMatchObject({ ok: false, detail: `${A} (gigi 26)` });
  });

  it("draf consent yang dihapus ikut menghapus tautannya", async () => {
    const { id } = await periksa({ tindakan: [tA("15")] });
    const d = await consent.buatDrafConsent(id);
    await consent.simpanDrafConsent(
      d.id,
      d.revisi,
      drafConsentSchema.parse({
        tindakan: [],
        tautan: await kunciTindakan(id, A),
        indikasi: "",
        manfaat: "",
        risiko: "",
        alternatif: "",
        pemberiHubungan: null,
        pemberiNama: "",
        waliKeterangan: "",
        metodeBukti: null,
        buktiKeterangan: "",
      }),
    );
    expect(await sql(`SELECT 1 FROM consent_tindakan WHERE consent_id = $1`, [d.id])).toHaveLength(1);
    await consent.hapusDrafConsent(d.id);
    expect(await sql(`SELECT 1 FROM consent_tindakan WHERE consent_id = $1`, [d.id])).toHaveLength(0);
  });
});
