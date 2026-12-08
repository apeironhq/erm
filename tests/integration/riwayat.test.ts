import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { entriSintetis, importIcd10 } from "../../scripts/icd10.mjs";
import { seedKondisiSintetis } from "../../scripts/kondisi-gigi.mjs";
import { seedTindakanSintetis } from "../../scripts/tindakan.mjs";
import { siapkanDatabase } from "../support/db";
import { jenisPasienSchema, kondisiBaruSchema, kondisiUbahSchema, masterTindakanSchema } from "@/lib/schemas/master";
import { pembayaranSchema } from "@/lib/schemas/pembayaran";

const bayarPas = (nominal: string, tanggalBayar: string) =>
  pembayaranSchema.parse({
    item: [{ jenis: "LAINNYA", masterTindakanId: null, nama: "Biaya kunjungan", jumlah: "1", tarif: nominal }],
    potongan: null,
    metode: "TUNAI",
    metodeKeterangan: "",
    uangDiterima: nominal,
    tanggalBayar,
    catatan: "",
  });
import { pasienSchema } from "@/lib/schemas/pasien";
import { drafSchema, type DrafInput } from "@/lib/schemas/pemeriksaan";
import { addHari, tanggalKey } from "@/lib/time";

let url: string;
let pem: typeof import("@/server/pemeriksaan/service");
let sah: typeof import("@/server/pemeriksaan/pengesahan");
let bayar: typeof import("@/server/pembayaran/service");
let riwayat: typeof import("@/server/riwayat");
let dash: typeof import("@/server/dashboard");
let master: typeof import("@/server/master/service");
let odo: typeof import("@/server/pemeriksaan/odontogram");
let icdImp: typeof import("@/server/icd10/importer");
let icd: { id: number; kode: string }[];
let jenisId: number;
let nomor = 0;
const hariIni = tanggalKey(new Date(), "Asia/Jakarta");

async function sql<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

async function pasien(nama: string) {
  const p = await import("@/server/pasien/service");
  return (
    await p.buatPasien(
      pasienSchema.parse({
        nama,
        tanggalLahir: "1985-03-04",
        nomorRmManual: "",
        nik: "",
        tempatLahir: "",
        jenisKelamin: "",
        alamat: "",
        agama: "",
        pekerjaan: "",
        statusPernikahan: "",
        kontak: "",
        jenisPasienId: String(jenisId),
        riwayatPenyakitStatus: "TIDAK_ADA_DILAPORKAN",
        riwayatPenyakit: "",
        alergiStatus: "TIDAK_ADA_DILAPORKAN",
        alergi: "",
      }),
      { konfirmasiDuplikat: true },
    )
  ).id;
}

function draf(patch: Partial<DrafInput> = {}) {
  return drafSchema.parse({
    waktuKunjungan: new Date(Date.now() - 600_000).toISOString(),
    subjektif: "Subjektif riwayat",
    objektif: "",
    rencanaPerawatan: "",
    riwayatDikonfirmasi: true,
    diagnosis: [{ icdId: icd[0].id, peran: "UTAMA" }],
    tindakLanjut: { tidakAda: true, instruksi: "", tanggalKontrol: "" },
    tindakan: [],
    ...patch,
  });
}

async function kunjungan(pasienId: string, patch: Partial<DrafInput> = {}) {
  nomor++;
  const { id } = await pem.buatPemeriksaan(pasienId, `uji-riwayat-${String(nomor).padStart(4, "0")}`);
  const r = await pem.simpanDraf(id, 1, draf(patch));
  return { id, revisi: r.revisi };
}

async function finalkan(pasienId: string, patch: Partial<DrafInput> = {}) {
  const k = await kunjungan(pasienId, patch);
  await sah.finalisasiPemeriksaan(k.id, k.revisi);
  return k.id;
}

beforeAll(async () => {
  url = await siapkanDatabase("uji_riwayat");
  await sql(
    `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'P-', 4, 1, now())`,
  );
  await sql(
    `INSERT INTO profil_praktik (id, nama_dokter, str, sip, nama_praktik, alamat_praktik, zona_waktu, idle_menit, updated_at)
     VALUES (1, 'drg. Riwayat Uji', null, null, 'Praktik Uji', 'Jalan Uji', 'Asia/Jakarta', 10, now())`,
  );
  const c = new Client({ connectionString: url });
  await c.connect();
  await importIcd10(c, { nama: "Sintetis", versi: "uji", entri: entriSintetis(), sintetis: true });
  await seedTindakanSintetis(c);
  await seedKondisiSintetis(c);
  await c.end();
  icd = await sql<{ id: number; kode: string }>(`SELECT id, kode FROM icd10 ORDER BY kode LIMIT 3`);
  jenisId = (await sql<{ id: number }>(`SELECT id FROM master_jenis_pasien LIMIT 1`))[0].id;
  pem = await import("@/server/pemeriksaan/service");
  sah = await import("@/server/pemeriksaan/pengesahan");
  bayar = await import("@/server/pembayaran/service");
  riwayat = await import("@/server/riwayat");
  dash = await import("@/server/dashboard");
  master = await import("@/server/master/service");
  odo = await import("@/server/pemeriksaan/odontogram");
  icdImp = await import("@/server/icd10/importer");
});

describe("dashboard (AC-16)", () => {
  it("instalasi kosong menampilkan nol tanpa angka contoh", async () => {
    const r = await dash.ringkasanDashboard();
    expect(r).toMatchObject({
      totalPasien: 0,
      pemeriksaanHariIni: 0,
      draf: 0,
      pembayaranHariIni: 0,
      jumlahPembayaranHariIni: 0,
      terbaru: [],
      kontrol: [],
    });
    expect(r.tren).toHaveLength(dash.HARI_TREN);
    expect(r.tren.every((t) => t.jumlah === 0)).toBe(true);
  });

  it("statistik cocok dengan query referensi", async () => {
    const a = await pasien("Pasien Dashboard A");
    const b = await pasien("Pasien Dashboard B");
    const nonaktif = await pasien("Pasien Dashboard Nonaktif");
    await (await import("@/server/pasien/service")).ubahStatusAktif(nonaktif, false, "uji");
    const f1 = await finalkan(a, {
      tindakLanjut: { tidakAda: false, instruksi: "Kontrol uji", tanggalKontrol: addHari(hariIni, 7) },
    });
    await bayar.simpanPembayaran(f1, 0, bayarPas("100.000", hariIni), null);
    const d = await kunjungan(b);
    await bayar.simpanPembayaran(d.id, 0, bayarPas("50.000", hariIni), null);
    const kemarin = await kunjungan(b);
    await bayar.simpanPembayaran(kemarin.id, 0, bayarPas("70.000", addHari(hariIni, -1)), null);
    const batal = await kunjungan(a, {
      tindakLanjut: { tidakAda: false, instruksi: "Kontrol batal", tanggalKontrol: addHari(hariIni, 3) },
    });
    await bayar.simpanPembayaran(batal.id, 0, bayarPas("999", hariIni), null);
    await sah.batalkanPemeriksaan(batal.id, "Batal untuk uji dashboard");
    const lama = await kunjungan(a, {
      waktuKunjungan: new Date(Date.now() - 20 * 86_400_000).toISOString(),
      tindakLanjut: { tidakAda: false, instruksi: "Kontrol lewat", tanggalKontrol: addHari(hariIni, -2) },
    });

    const r = await dash.ringkasanDashboard();
    const [ref] = await sql<{ pasien: number; hari_ini: number; draf: number; bayar: string; n_bayar: number }>(
      `SELECT
         (SELECT count(*)::int FROM pasien WHERE aktif) AS pasien,
         (SELECT count(*)::int FROM pemeriksaan WHERE status <> 'BATAL'
            AND (waktu_kunjungan AT TIME ZONE 'Asia/Jakarta')::date = $1::date) AS hari_ini,
         (SELECT count(*)::int FROM pemeriksaan WHERE status = 'DRAF') AS draf,
         (SELECT coalesce(sum(b.nominal), 0)::text FROM pembayaran b JOIN pemeriksaan p ON p.id = b.pemeriksaan_id
            WHERE p.status <> 'BATAL' AND b.tanggal_bayar = $1::date) AS bayar,
         (SELECT count(*)::int FROM pembayaran b JOIN pemeriksaan p ON p.id = b.pemeriksaan_id
            WHERE p.status <> 'BATAL' AND b.tanggal_bayar = $1::date) AS n_bayar`,
      [hariIni],
    );
    expect(r.totalPasien).toBe(ref.pasien);
    expect(r.totalPasien).toBe(2);
    expect(r.pemeriksaanHariIni).toBe(ref.hari_ini);
    expect(r.pemeriksaanHariIni).toBe(3);
    expect(r.draf).toBe(ref.draf);
    expect(r.draf).toBe(3);
    expect(r.pembayaranHariIni).toBe(Number(ref.bayar));
    expect(r.pembayaranHariIni).toBe(150000);
    expect(r.jumlahPembayaranHariIni).toBe(ref.n_bayar);
    expect(r.tren.at(-1)).toEqual({ hari: hariIni, jumlah: 3, final: 1 });
    expect(r.tren.reduce((n, t) => n + t.jumlah, 0)).toBe(3);
    expect(r.tren.reduce((n, t) => n + t.final, 0)).toBe(1);
    expect(r.kontrol.map((k) => k.instruksi)).toEqual(["Kontrol uji"]);
    expect(r.terbaru.map((t) => t.id)).toContain(f1);
    expect(r.terbaru.at(-1)?.id).toBe(lama.id);
    expect(r.terbaru.map((t) => t.waktuKunjungan.getTime())).toEqual(
      [...r.terbaru.map((t) => t.waktuKunjungan.getTime())].sort((x, y) => y - x),
    );

    // Rekam Medis memakai definisi yang sama dengan Dashboard; batal dihitung terpisah (A-04).
    const statistik = await import("@/server/statistik");
    const rm = await statistik.ringkasanPemeriksaan();
    const [n] = await sql<{ berlaku: number; batal: number; final: number }>(
      `SELECT count(*) FILTER (WHERE status <> 'BATAL')::int AS berlaku,
              count(*) FILTER (WHERE status = 'BATAL')::int AS batal,
              count(*) FILTER (WHERE status = 'FINAL')::int AS final
         FROM pemeriksaan`,
    );
    expect(rm).toEqual({
      total: n.berlaku,
      draf: r.draf,
      final: n.final,
      batal: n.batal,
      hariIni: r.pemeriksaanHariIni,
    });
    expect(rm.batal).toBe(1);
    expect((await statistik.seriPemeriksaan()).at(-1)).toBe(rm.hariIni);
  });
});

describe("riwayat pemeriksaan (AC-15)", () => {
  let pasienA: string;
  let pasienB: string;
  let koreksi: string;
  let batal: string;

  it("daftar histori hanya final dan batal, tanpa ganda, termasuk setelah koreksi", async () => {
    pasienA = await pasien("Pasien Riwayat A");
    pasienB = await pasien("Pasien Riwayat B");
    koreksi = await finalkan(pasienA, { subjektif: "Subjektif asli" });
    const k = await sah.buatKoreksi(koreksi, "Koreksi uji riwayat");
    const [{ revisi }] = await sql<{ revisi: number }>(`SELECT revisi FROM pemeriksaan_versi WHERE id = $1`, [k.id]);
    const w = await pem.ambilWorkspace(koreksi);
    const r = await pem.simpanDraf(
      koreksi,
      revisi,
      draf({ subjektif: "Subjektif koreksi", waktuKunjungan: w!.waktuKunjungan.toISOString() }),
    );
    await sah.sahkanKoreksi(koreksi, r.revisi);
    await finalkan(pasienB, { subjektif: "Milik pasien B" });
    const b = await kunjungan(pasienA);
    await sah.batalkanPemeriksaan(b.id, "Batal riwayat");
    batal = b.id;
    await kunjungan(pasienA);

    const h = await riwayat.daftarRiwayat({ status: "histori", periode: "semua", q: "Pasien Riwayat" });
    const ids = h.data.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(h.data.every((x) => x.status === "FINAL" || x.status === "BATAL")).toBe(true);
    expect(h.data).toHaveLength(3);
    const kor = h.data.find((x) => x.id === koreksi)!;
    expect(kor).toMatchObject({ dikoreksi: true, nomorVersi: 2, pasien: { nama: "Pasien Riwayat A" } });
    expect(h.data.find((x) => x.id === batal)?.status).toBe("BATAL");
  });

  it("filter pasien, pencarian, dan timeline pasien memakai sumber yang sama", async () => {
    const tA = await riwayat.daftarRiwayat({ pasienId: pasienA, status: "semua", periode: "semua" });
    expect(tA.data.every((x) => x.pasien.id === pasienA)).toBe(true);
    expect(tA.data.map((x) => x.status).sort()).toEqual(["BATAL", "DRAF", "FINAL"]);
    const hA = await riwayat.daftarRiwayat({ pasienId: pasienA, status: "histori", periode: "semua" });
    expect(hA.data.map((x) => x.id).sort()).toEqual(
      tA.data
        .filter((x) => x.status !== "DRAF")
        .map((x) => x.id)
        .sort(),
    );
    const cari = await riwayat.daftarRiwayat({ q: "Riwayat B", status: "histori", periode: "semua" });
    expect(cari.data.map((x) => x.pasien.id)).toEqual([pasienB]);
    const final = await riwayat.daftarRiwayat({ q: "Pasien Riwayat", status: "FINAL", periode: "hari" });
    expect(final.data).toHaveLength(2);
  });

  it("detail menampilkan versi berlaku dan versi lama dari snapshot", async () => {
    const d = await riwayat.detailRiwayat(koreksi, null);
    expect(d?.versi).toMatchObject({ nomor: 2, status: "DISAHKAN", jenis: "KOREKSI" });
    expect(d?.isi.subjektif).toBe("Subjektif koreksi");
    expect(d?.versiDaftar.map((v) => [v.nomor, v.status])).toEqual([
      [1, "DIGANTIKAN"],
      [2, "DISAHKAN"],
    ]);
    const lama = await riwayat.detailRiwayat(koreksi, 1);
    expect(lama?.isi.subjektif).toBe("Subjektif asli");
    expect(lama?.versi.digantikanOleh?.nomor).toBe(2);
    expect(lama?.snapshotIdentitas?.nama).toBe("Pasien Riwayat A");
    await sql(`UPDATE pasien SET nama = 'Nama Baru Riwayat A' WHERE id = $1`, [pasienA]);
    expect((await riwayat.detailRiwayat(koreksi, 1))?.snapshotIdentitas?.nama).toBe("Pasien Riwayat A");
    expect((await riwayat.detailRiwayat(batal, null))?.pemeriksaan.status).toBe("BATAL");
    const drafRow = (await riwayat.daftarRiwayat({ pasienId: pasienA, status: "DRAF", periode: "semua" })).data[0];
    expect(await riwayat.detailRiwayat(drafRow.id, null)).toBeNull();
  });
});

describe("data master", () => {
  it("tindakan: impor CSV menambah dan memperbarui tanpa menghapus atau mengubah consent", async () => {
    await master.simpanMasterTindakan(
      null,
      masterTindakanSchema.parse({
        nama: "Impor lama uji",
        kodeIcd9cm: "",
        memerlukanConsent: false,
        tarif: "",
        aktif: true,
      }),
    );
    const sebelum = (await sql<{ n: number }>(`SELECT count(*)::int AS n FROM master_tindakan`))[0].n;
    const hasil = await master.imporMasterTindakan(
      [
        "kode;nama;tarif",
        "SIN.91;impor LAMA uji;75.000",
        ";Impor baru uji;",
        "SIN.92;Impor baru kedua uji;Rp 120.000",
        ";;",
        "X;Tarif rusak uji;12,5",
      ].join("\n"),
    );
    // Baris kosong (";;") dilewati diam-diam; baris dengan tarif rusak dihitung sebagai dilewati.
    expect(hasil).toEqual({ baru: 2, diperbarui: 1, sama: 0, dilewati: 1 });
    const rows = await sql<{
      nama: string;
      kode: string | null;
      tarif: string | null;
      consent: boolean;
      aktif: boolean;
    }>(
      `SELECT nama, kode_icd9cm AS kode, tarif::text AS tarif, memerlukan_consent AS consent, aktif
         FROM master_tindakan WHERE nama ILIKE 'impor%uji' ORDER BY nama`,
    );
    expect(rows).toEqual([
      { nama: "Impor baru kedua uji", kode: "SIN.92", tarif: "120000", consent: true, aktif: true },
      { nama: "Impor baru uji", kode: null, tarif: null, consent: true, aktif: true },
      // Nama yang sudah ada tidak diganti; consent dan status tetap seperti yang diatur dokter.
      { nama: "Impor lama uji", kode: "SIN.91", tarif: "75000", consent: false, aktif: true },
    ]);
    expect((await sql<{ n: number }>(`SELECT count(*)::int AS n FROM master_tindakan`))[0].n).toBe(sebelum + 2);
    expect(await master.imporMasterTindakan(["nama", "Impor baru uji"].join("\n"))).toEqual({
      baru: 0,
      diperbarui: 0,
      sama: 1,
      dilewati: 0,
    });
    const audit = await sql<{ ringkasan: unknown }>(
      `SELECT ringkasan FROM audit_log WHERE aksi = 'master.tindakan_impor' ORDER BY seq`,
    );
    expect(audit[0].ringkasan).toEqual({ baru: 2, diperbarui: 1, sama: 0, dilewati: 1 });
  });

  it("tindakan: nama unik, nonaktif tidak dapat dipilih, histori tidak berubah", async () => {
    const id = await master.simpanMasterTindakan(
      null,
      masterTindakanSchema.parse({
        nama: "Tindakan master uji",
        kodeIcd9cm: "sin.77",
        memerlukanConsent: false,
        aktif: true,
      }),
    );
    await expect(
      master.simpanMasterTindakan(
        null,
        masterTindakanSchema.parse({
          nama: "  tindakan MASTER uji ",
          kodeIcd9cm: "",
          memerlukanConsent: true,
          aktif: true,
        }),
      ),
    ).rejects.toThrow(/sudah ada/);
    expect(
      masterTindakanSchema.safeParse({ nama: "X", kodeIcd9cm: "", memerlukanConsent: null, aktif: true }).success,
    ).toBe(false);
    const p = await pasien("Pasien Master");
    const f = await finalkan(p, {
      tindakan: [
        { masterTindakanId: id, nama: "Tindakan master uji", jumlah: "1", gigiFdi: "", memerlukanConsent: false },
      ],
    });
    await master.simpanMasterTindakan(
      id,
      masterTindakanSchema.parse({
        nama: "Nama diganti",
        kodeIcd9cm: "SIN.78",
        memerlukanConsent: true,
        tarif: "",
        aktif: false,
      }),
    );
    const { daftarMasterTindakan } = await import("@/server/master/tindakan");
    expect((await daftarMasterTindakan()).some((m) => m.id === id)).toBe(false);
    const d = await riwayat.detailRiwayat(f, null);
    expect(d?.isi.tindakan[0]).toMatchObject({
      nama: "Tindakan master uji",
      kodeIcd9cm: "SIN.77",
      memerlukanConsent: false,
    });
    expect(await sql(`SELECT 1 FROM audit_log WHERE aksi = 'master.tindakan_ubah'`)).toHaveLength(1);
  });

  it("kondisi gigi: simbol sesuai cakupan, kode unik, nonaktif tetap terbaca di odontogram lama", async () => {
    expect(
      kondisiBaruSchema.safeParse({
        kode: "x1",
        nama: "X",
        cakupan: "GIGI",
        simbol: "arsir",
        warna: "merah",
        singkatan: "X",
      }).success,
    ).toBe(false);
    const baru = kondisiBaruSchema.parse({
      kode: "sin-x1",
      nama: "Kondisi master uji",
      cakupan: "PERMUKAAN",
      simbol: "kotak",
      warna: "kuning",
      singkatan: "XU",
    });
    const id = await master.buatKondisi(baru);
    await expect(master.buatKondisi(baru)).rejects.toThrow(/sudah dipakai/);
    const p = await pasien("Pasien Kondisi");
    const k = await kunjungan(p);
    await odo.pilihDentisi(k.id, "PERMANEN");
    await odo.tambahTemuan(k.id, { fdi: 11, permukaan: "M", kondisiId: id, catatan: null });
    await master.ubahKondisi(id, kondisiUbahSchema.parse({ nama: "Nama kondisi baru", aktif: false }));
    const kamus = await odo.kamusKondisi();
    expect(kamus.find((x) => x.id === id)).toMatchObject({ aktif: false, simbol: "kotak", kode: "SIN-X1" });
    await expect(odo.tambahTemuan(k.id, { fdi: 12, permukaan: "M", kondisiId: id, catatan: null })).rejects.toThrow(
      /tidak tersedia/,
    );
    const [w] = await sql<{ v: string }>(`SELECT versi_aktif_id AS v FROM pemeriksaan WHERE id = $1`, [k.id]);
    expect((await odo.ambilOdontogram(w.v)).temuan[0].kondisiNama).toBe("Kondisi master uji");
  });

  it("jenis pasien: minimal satu tetap aktif", async () => {
    const semua = await master.daftarJenisPasien();
    for (const j of semua.filter((x) => x.id !== jenisId))
      await master.simpanJenisPasien(j.id, jenisPasienSchema.parse({ nama: j.nama, aktif: false }));
    await expect(
      master.simpanJenisPasien(
        jenisId,
        jenisPasienSchema.parse({ nama: semua.find((x) => x.id === jenisId)!.nama, aktif: false }),
      ),
    ).rejects.toThrow(/Minimal satu/);
    const baru = await master.simpanJenisPasien(null, jenisPasienSchema.parse({ nama: "Jenis uji", aktif: true }));
    await expect(
      master.simpanJenisPasien(null, jenisPasienSchema.parse({ nama: "Jenis uji", aktif: true })),
    ).rejects.toThrow(/sudah ada/);
    expect(baru).toBeGreaterThan(0);
  });
});

describe("importer ICD-10", () => {
  it("membaca CSV dengan BOM, kutip, dan header; menolak kode ganda dan baris rusak", () => {
    const { entri: e } = icdImp.bacaIcdCsv(
      '﻿kode;nama\r\n"SIN.901";"Nama ""berkutip"" (data uji)"\nSIN.902;Nama, dengan koma\n',
    );
    expect(e).toEqual([
      { kode: "SIN.901", nama: 'Nama "berkutip" (data uji)' },
      { kode: "SIN.902", nama: "Nama, dengan koma" },
    ]);
    expect(() => icdImp.bacaIcdCsv("SIN.1;A\nsin.1;B")).toThrow(/lebih dari sekali/);
    expect(() => icdImp.bacaIcdCsv("tanpa pemisah")).toThrow(/pemisah/);
    expect(() => icdImp.bacaIcdCsv("\n\n")).toThrow(/tidak berisi/);
  });

  it("sumber baru aktif, sumber lama tetap ada, diagnosis lama tetap terbaca", async () => {
    const p = await pasien("Pasien ICD");
    const f = await finalkan(p);
    const { entri } = icdImp.bacaIcdCsv("SIN.911;Kondisi impor A (data uji)\nSIN.912;Kondisi impor B (data uji)");
    const r = await icdImp.imporIcd(entri, { nama: "Impor uji", versi: "2" });
    expect(r.jumlah).toBe(2);
    await expect(icdImp.imporIcd(entri, { nama: "Impor uji", versi: "2" })).rejects.toThrow(
      /sudah menjadi referensi aktif/,
    );
    const sumber = await icdImp.daftarSumberIcd();
    expect(sumber.filter((s) => s.aktif).map((s) => s.nama)).toEqual(["Impor uji"]);
    expect(sumber).toHaveLength(2);
    expect((await pem.cariIcd10("impor")).map((x) => x.kode)).toEqual(["SIN.911", "SIN.912"]);
    expect((await riwayat.detailRiwayat(f, null))?.isi.diagnosis[0].icdKode).toBe(icd[0].kode);
    expect(await sql(`SELECT 1 FROM audit_log WHERE aksi = 'icd10.impor'`)).toHaveLength(1);
    expect(sumber.find((s) => s.aktif)?.kolomTerbawa).toBeNull();
  });

  it("nama yang membawa kolom tambahan dari importer lama ditandai sampai berkas diimpor ulang", async () => {
    // Bentuk data dari importer sebelum v0.0.4: kolom ketiga tergabung ke nama.
    await icdImp.imporIcd(
      [
        { kode: "SIN.921", nama: "Kondisi lama A (data uji),UJI_2010" },
        { kode: "SIN.922", nama: '"Kondisi lama B, berkoma (data uji)",UJI_2010' },
        { kode: "SIN.923", nama: "Kondisi lama C (data uji)" },
      ],
      { nama: "Impor lama uji", versi: "1" },
    );
    expect((await icdImp.daftarSumberIcd()).find((s) => s.aktif)?.kolomTerbawa).toBe("UJI_2010");
    const { entri } = icdImp.bacaIcdCsv(
      'SIN.921,Kondisi lama A (data uji),UJI_2010\nSIN.922,"Kondisi lama B, berkoma (data uji)",UJI_2010\n',
    );
    expect(entri.map((e) => e.nama)).toEqual(["Kondisi lama A (data uji)", "Kondisi lama B, berkoma (data uji)"]);
    await icdImp.imporIcd(entri, { nama: "Impor ulang uji", versi: "1" });
    expect((await icdImp.daftarSumberIcd()).find((s) => s.aktif)?.kolomTerbawa).toBeNull();
  });
});
