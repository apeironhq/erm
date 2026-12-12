import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { entriSintetis, importIcd10 } from "../../scripts/icd10.mjs";
import { siapkanDatabase } from "../support/db";
import { pasienSchema } from "@/lib/schemas/pasien";
import { drafSchema, type DrafInput } from "@/lib/schemas/pemeriksaan";
import { tanggalKey, ZONA_DEFAULT } from "@/lib/time";

let url: string;
type Svc = typeof import("@/server/pemeriksaan/service");
let svc: Svc;
let pasienId: string;
let pasienNonaktif: string;
let icd: { id: number; kode: string }[];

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
    diagnosis: [],
    tindakLanjut: { tidakAda: false, instruksi: "Instruksi sintetis", tanggalKontrol: "2099-12-10" },
    tindakan: [],
    ...patch,
  });
}

beforeAll(async () => {
  url = await siapkanDatabase("uji_pemeriksaan");
  await sql(
    `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'P-', 4, 1, now())`,
  );
  const c = new Client({ connectionString: url });
  await c.connect();
  await importIcd10(c, { nama: "Sintetis", versi: "uji", entri: entriSintetis(), sintetis: true });
  await c.end();
  icd = await sql<{ id: number; kode: string }>(`SELECT id, kode FROM icd10 ORDER BY kode LIMIT 3`);
  const pasien = await import("@/server/pasien/service");
  const jenis = (await sql<{ id: number }>(`SELECT id FROM master_jenis_pasien LIMIT 1`))[0].id;
  const dasar = {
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
    riwayatPenyakitStatus: "BELUM_DIKETAHUI" as const,
    riwayatPenyakit: "",
    alergiStatus: "BELUM_DIKETAHUI" as const,
    alergi: "",
  };
  pasienId = (
    await pasien.buatPasien(pasienSchema.parse({ ...dasar, nama: "Pasien Periksa", tanggalLahir: "1990-01-01" }), {
      konfirmasiDuplikat: true,
    })
  ).id;
  pasienNonaktif = (
    await pasien.buatPasien(pasienSchema.parse({ ...dasar, nama: "Pasien Nonaktif", tanggalLahir: "1980-01-01" }), {
      konfirmasiDuplikat: true,
    })
  ).id;
  await pasien.ubahStatusAktif(pasienNonaktif, false, "uji");
  svc = await import("@/server/pemeriksaan/service");
});

describe("membuat pemeriksaan", () => {
  it("klik berulang dengan permintaan yang sama hanya membuat satu kunjungan", async () => {
    const hasil = await Promise.all(
      Array.from({ length: 5 }, () => svc.buatPemeriksaan(pasienId, "permintaan-uji-0001")),
    );
    expect(new Set(hasil.map((h) => h.id)).size).toBe(1);
    const [{ n }] = await sql<{ n: number }>(
      `SELECT count(*)::int AS n FROM pemeriksaan WHERE client_request_id = 'permintaan-uji-0001'`,
    );
    expect(n).toBe(1);
  });

  it("nomor kunjungan bertambah per pasien dan versi aktif terisi", async () => {
    const kedua = await svc.buatPemeriksaan(pasienId, "permintaan-uji-0002");
    const [p] = await sql<{ nomor_kunjungan: number; versi_aktif_id: string; status: string }>(
      `SELECT nomor_kunjungan, versi_aktif_id, status FROM pemeriksaan WHERE id = $1`,
      [kedua.id],
    );
    expect(p.nomor_kunjungan).toBe(2);
    expect(p.versi_aktif_id).toBeTruthy();
    expect(p.status).toBe("DRAF");
  });

  it("pasien nonaktif ditolak", async () => {
    await expect(svc.buatPemeriksaan(pasienNonaktif, "permintaan-uji-0003")).rejects.toThrow(/nonaktif/);
  });
});

describe("menyimpan draf", () => {
  it("menyimpan SOAP, diagnosis, dan tindak lanjut lalu menolak revisi usang", async () => {
    const { id } = await svc.buatPemeriksaan(pasienId, "permintaan-uji-0010");
    const r = await svc.simpanDraf(
      id,
      1,
      draf({
        diagnosis: [
          { icdId: icd[0].id, peran: "SEKUNDER" },
          { icdId: icd[1].id, peran: "SEKUNDER" },
        ],
      }),
    );
    expect(r.revisi).toBe(2);
    const w = await svc.ambilWorkspace(id);
    expect(w?.versiTampil.subjektif).toBe("Keluhan sintetis");
    expect(w?.versiTampil.diagnosis.map((d) => [d.icdKode, d.peran])).toEqual([
      [icd[0].kode, "UTAMA"],
      [icd[1].kode, "SEKUNDER"],
    ]);
    expect(w?.versiTampil.tindakLanjut?.tanggalKontrol).toBe("2099-12-10");
    expect(w?.versiTampil.riwayatDikonfirmasiAt).toBeTruthy();
    await expect(svc.simpanDraf(id, 1, draf())).rejects.toThrow(/diubah di tempat lain/);
    const r2 = await svc.simpanDraf(
      id,
      2,
      draf({
        diagnosis: [{ icdId: icd[1].id, peran: "UTAMA" }],
        tindakLanjut: { tidakAda: true, instruksi: "", tanggalKontrol: "" },
      }),
    );
    expect(r2.revisi).toBe(3);
    const w2 = await svc.ambilWorkspace(id);
    expect(w2?.versiTampil.diagnosis).toHaveLength(1);
    expect(w2?.versiTampil.tindakLanjut).toMatchObject({ tidakAda: true, instruksi: null, tanggalKontrol: null });
  });

  it("menolak kode yang tidak ada dan waktu kunjungan di masa depan", async () => {
    const { id } = await svc.buatPemeriksaan(pasienId, "permintaan-uji-0011");
    await expect(svc.simpanDraf(id, 1, draf({ diagnosis: [{ icdId: 999999, peran: "UTAMA" }] }))).rejects.toThrow(
      /tidak ditemukan pada referensi/,
    );
    await expect(
      svc.simpanDraf(id, 1, draf({ waktuKunjungan: new Date(Date.now() + 86_400_000).toISOString() })),
    ).rejects.toThrow(/masa depan/);
  });

  it("diagnosis manual tersimpan tanpa sumber referensi, dengan atau tanpa kode", async () => {
    const { id } = await svc.buatPemeriksaan(pasienId, "permintaan-uji-0012");
    await svc.simpanDraf(
      id,
      1,
      draf({
        diagnosis: [
          { icdId: icd[0].id, peran: "SEKUNDER" },
          { icdId: null, kode: "k99.x", nama: "  Diagnosis manual sintetis  ", peran: "UTAMA" },
          { icdId: null, nama: "Diagnosis manual tanpa kode", peran: "SEKUNDER" },
          { icdId: null, kode: "", nama: "Diagnosis manual kedua tanpa kode", peran: "SEKUNDER" },
        ],
      }),
    );
    const w = await svc.ambilWorkspace(id);
    expect(w?.versiTampil.diagnosis.map((d) => [d.icdKode, d.icdNama, d.icdSumberId === null, d.peran])).toEqual([
      [icd[0].kode, expect.any(String), false, "SEKUNDER"],
      ["K99.X", "Diagnosis manual sintetis", true, "UTAMA"],
      [null, "Diagnosis manual tanpa kode", true, "SEKUNDER"],
      [null, "Diagnosis manual kedua tanpa kode", true, "SEKUNDER"],
    ]);
  });

  it("diagnosis manual wajib bernama dan kodenya tidak boleh sama dengan diagnosis lain", async () => {
    expect(() => draf({ diagnosis: [{ icdId: null, kode: "K01", nama: " ", peran: "UTAMA" }] })).toThrow(
      /Nama diagnosis wajib diisi/,
    );
    expect(() =>
      draf({
        diagnosis: [
          { icdId: null, nama: "Sama", peran: "UTAMA" },
          { icdId: null, nama: " sama ", peran: "SEKUNDER" },
        ],
      }),
    ).toThrow(/lebih dari sekali/);
    const { id } = await svc.buatPemeriksaan(pasienId, "permintaan-uji-0013");
    await expect(
      svc.simpanDraf(
        id,
        1,
        draf({
          diagnosis: [
            { icdId: icd[0].id, peran: "UTAMA" },
            { icdId: null, kode: icd[0].kode, nama: "Kode kembar", peran: "SEKUNDER" },
          ],
        }),
      ),
    ).rejects.toThrow(/Kode diagnosis yang sama/);
    await expect(
      sql(
        `INSERT INTO diagnosis (id, versi_id, urutan, peran, icd_kode, icd_nama, icd_sumber_id)
         SELECT gen_random_uuid(), versi_aktif_id, 0, 'UTAMA', NULL, 'x', 1 FROM pemeriksaan WHERE id = $1`,
        [id],
      ),
    ).rejects.toThrow(/diagnosis_referensi_berkode/);
  });

  it("tindak lanjut sebelumnya tampil pada kunjungan berikutnya", async () => {
    // Relatif terhadap hari ini: tanggal tetap membuat uji gagal begitu kunjungan "10 hari lalu" melewatinya.
    const kontrolLama = tanggalKey(new Date(Date.now() - 3 * 86_400_000), ZONA_DEFAULT);
    const lama = await svc.buatPemeriksaan(pasienId, "permintaan-uji-0020");
    await svc.simpanDraf(
      lama.id,
      1,
      draf({
        waktuKunjungan: new Date(Date.now() - 10 * 86_400_000).toISOString(),
        tindakLanjut: { tidakAda: false, instruksi: "Kontrol tambalan", tanggalKontrol: kontrolLama },
      }),
    );
    const baru = await svc.buatPemeriksaan(pasienId, "permintaan-uji-0021");
    const w = await svc.ambilWorkspace(baru.id);
    expect(
      w?.tindakLanjutSebelumnya.some((t) => t.instruksi === "Kontrol tambalan" && t.tanggalKontrol === kontrolLama),
    ).toBe(true);
  });
});

describe("penguncian di database", () => {
  it("versi yang disahkan tidak dapat diubah, hanya digantikan", async () => {
    const { id } = await svc.buatPemeriksaan(pasienId, "permintaan-uji-0030");
    await svc.simpanDraf(id, 1, draf({ diagnosis: [{ icdId: icd[0].id, peran: "UTAMA" }] }));
    const [{ versi_aktif_id: v }] = await sql<{ versi_aktif_id: string }>(
      `SELECT versi_aktif_id FROM pemeriksaan WHERE id = $1`,
      [id],
    );
    await sql(`UPDATE pemeriksaan_versi SET status = 'DISAHKAN', disahkan_at = now() WHERE id = $1`, [v]);
    await sql(`UPDATE pemeriksaan SET status = 'FINAL' WHERE id = $1`, [id]);
    await expect(sql(`UPDATE pemeriksaan_versi SET subjektif = 'diubah' WHERE id = $1`, [v])).rejects.toThrow(
      /sudah disahkan tidak dapat diubah/,
    );
    await expect(sql(`DELETE FROM diagnosis WHERE versi_id = $1`, [v])).rejects.toThrow(/tidak dapat diubah/);
    await expect(sql(`UPDATE tindak_lanjut SET instruksi = 'x' WHERE versi_id = $1`, [v])).rejects.toThrow(
      /tidak dapat diubah/,
    );
    await expect(svc.simpanDraf(id, 2, draf())).rejects.toThrow(/sudah final/);
    await sql(`UPDATE pemeriksaan_versi SET status = 'DIGANTIKAN' WHERE id = $1`, [v]);
    await expect(sql(`DELETE FROM pemeriksaan_versi WHERE id = $1`, [v])).rejects.toThrow(/tidak dapat dihapus/);
  });

  it("pemeriksaan dan referensi ICD-10 tidak dapat dihapus", async () => {
    await expect(sql(`DELETE FROM pemeriksaan`)).rejects.toThrow(/tidak dapat dihapus/);
    await expect(sql(`DELETE FROM icd10`)).rejects.toThrow(/tidak dapat dihapus/);
    await expect(sql(`UPDATE icd10 SET nama = 'x'`)).rejects.toThrow(/tidak dapat dihapus/);
  });

  it("database menolak dua diagnosis utama dan tindak lanjut kosong yang berisi", async () => {
    const { id } = await svc.buatPemeriksaan(pasienId, "permintaan-uji-0031");
    const [{ versi_aktif_id: v }] = await sql<{ versi_aktif_id: string }>(
      `SELECT versi_aktif_id FROM pemeriksaan WHERE id = $1`,
      [id],
    );
    await sql(
      `INSERT INTO diagnosis (id, versi_id, urutan, peran, icd_kode, icd_nama, icd_sumber_id) VALUES (gen_random_uuid(), $1, 0, 'UTAMA', 'A', 'a', 1)`,
      [v],
    );
    await expect(
      sql(
        `INSERT INTO diagnosis (id, versi_id, urutan, peran, icd_kode, icd_nama, icd_sumber_id) VALUES (gen_random_uuid(), $1, 1, 'UTAMA', 'B', 'b', 1)`,
        [v],
      ),
    ).rejects.toThrow(/diagnosis_satu_utama/);
    await expect(
      sql(
        `INSERT INTO tindak_lanjut (id, versi_id, tidak_ada, instruksi, updated_at) VALUES (gen_random_uuid(), $1, true, 'x', now())`,
        [v],
      ),
    ).rejects.toThrow(/tindak_lanjut_tidak_ada_kosong/);
  });
});

describe("pencarian", () => {
  it("ICD-10 berdasarkan awalan kode dan kata pada nama", async () => {
    const kode = await svc.cariIcd10("sin.00");
    expect(kode.length).toBeGreaterThan(0);
    expect(kode.every((k) => k.kode.startsWith("SIN.00"))).toBe(true);
    const nama = await svc.cariIcd10("gingiva");
    expect(nama.length).toBe(6);
    expect(await svc.cariIcd10("   ")).toEqual([]);
  });

  it("daftar pemeriksaan berdasarkan status, periode, dan pasien", async () => {
    const draf = await svc.cariPemeriksaan({ q: "", status: "DRAF", periode: "semua", cursor: null });
    expect(draf.data.every((d) => d.status === "DRAF")).toBe(true);
    const final = await svc.cariPemeriksaan({ q: "", status: "FINAL", periode: "semua", cursor: null });
    expect(final.data).toHaveLength(1);
    const cari = await svc.cariPemeriksaan({ q: "periksa", status: "semua", periode: "semua", cursor: null });
    expect(cari.data.length).toBeGreaterThan(0);
    const hariIni = await svc.cariPemeriksaan({ q: "", status: "semua", periode: "hari", cursor: null });
    expect(hariIni.data.every((d) => Date.now() - d.waktuKunjungan.getTime() < 2 * 86_400_000)).toBe(true);
  });
});
