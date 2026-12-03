import { writeFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { entriSintetis, importIcd10 } from "../../scripts/icd10.mjs";
import { siapkanDatabase } from "../support/db";
import { kolomBawaan, permintaanEksporSchema, type PermintaanEksporInput } from "@/lib/ekspor";
import { pasienSchema } from "@/lib/schemas/pasien";
import { pembayaranSchema } from "@/lib/schemas/pembayaran";
import { drafSchema, type DrafInput } from "@/lib/schemas/pemeriksaan";
import { addHari, tanggalKey } from "@/lib/time";

let url: string;
let pem: typeof import("@/server/pemeriksaan/service");
let sah: typeof import("@/server/pemeriksaan/pengesahan");
let bayar: typeof import("@/server/pembayaran/service");
let ekspor: typeof import("@/server/ekspor/service");
let icd: { id: number; kode: string }[];
let jenisId: number;
let nomor = 0;
const hariIni = tanggalKey(new Date(), "Asia/Jakarta");
const NIK = "3201234567890123";

async function sql<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

async function pasien(nama: string, nik = "") {
  const p = await import("@/server/pasien/service");
  return (
    await p.buatPasien(
      pasienSchema.parse({
        nama,
        tanggalLahir: "1985-03-04",
        nomorRmManual: "",
        nik,
        tempatLahir: "",
        jenisKelamin: "P",
        alamat: "Jalan Uji 1",
        agama: "",
        pekerjaan: "",
        statusPernikahan: "",
        kontak: "081200000000",
        jenisPasienId: String(jenisId),
        riwayatPenyakitStatus: "TIDAK_ADA_DILAPORKAN",
        riwayatPenyakit: "",
        alergiStatus: "ADA",
        alergi: "Penisilin",
      }),
      { konfirmasiDuplikat: true },
    )
  ).id;
}

function draf(patch: Partial<DrafInput> = {}) {
  return drafSchema.parse({
    waktuKunjungan: new Date(Date.now() - 600_000).toISOString(),
    subjektif: "Nyeri gigi belakang",
    objektif: "",
    rencanaPerawatan: "",
    riwayatDikonfirmasi: true,
    diagnosis: [
      { icdId: icd[0].id, peran: "UTAMA" },
      { icdId: icd[1].id, peran: "SEKUNDER" },
    ],
    tindakLanjut: { tidakAda: true, instruksi: "", tanggalKontrol: "" },
    tindakan: [
      { masterTindakanId: null, nama: "Tambal komposit", jumlah: "2", gigiFdi: "36", memerlukanConsent: false },
    ],
    ...patch,
  });
}

async function kunjungan(pasienId: string, patch: Partial<DrafInput> = {}) {
  nomor++;
  const { id } = await pem.buatPemeriksaan(pasienId, `uji-ekspor-${String(nomor).padStart(4, "0")}`);
  const r = await pem.simpanDraf(id, 1, draf(patch));
  return { id, revisi: r.revisi };
}

const bayarPas = (nominal: string) =>
  pembayaranSchema.parse({
    item: [{ jenis: "LAINNYA", masterTindakanId: null, nama: "Biaya kunjungan", jumlah: "1", tarif: nominal }],
    potongan: null,
    metode: "TUNAI",
    metodeKeterangan: "",
    uangDiterima: nominal,
    tanggalBayar: hariIni,
    catatan: "",
  });

const minta = (p: PermintaanEksporInput) => permintaanEksporSchema.parse(p);

function urai(csv: string) {
  expect(csv.startsWith("﻿")).toBe(true);
  const baris = csv.slice(1).split("\r\n");
  expect(baris.pop()).toBe("");
  return baris.map((b) => b.split(";"));
}

let a: string;
let b: string;

beforeAll(async () => {
  url = await siapkanDatabase("uji_ekspor");
  await sql(
    `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'P-', 4, 1, now())`,
  );
  await sql(
    `INSERT INTO profil_praktik (id, nama_dokter, str, sip, nama_praktik, alamat_praktik, zona_waktu, idle_menit, updated_at)
     VALUES (1, 'drg. Ekspor Uji', null, null, 'Praktik Uji', 'Jalan Uji', 'Asia/Jakarta', 10, now())`,
  );
  const c = new Client({ connectionString: url });
  await c.connect();
  await importIcd10(c, { nama: "Sintetis", versi: "uji", entri: entriSintetis(), sintetis: true });
  await c.end();
  icd = await sql<{ id: number; kode: string }>(`SELECT id, kode FROM icd10 ORDER BY kode LIMIT 3`);
  jenisId = (await sql<{ id: number }>(`SELECT id FROM master_jenis_pasien LIMIT 1`))[0].id;
  pem = await import("@/server/pemeriksaan/service");
  sah = await import("@/server/pemeriksaan/pengesahan");
  bayar = await import("@/server/pembayaran/service");
  ekspor = await import("@/server/ekspor/service");

  a = await pasien("=Pasien Ekspor A", NIK);
  b = await pasien("Pasien Ekspor B");
  // A: satu final dengan pembayaran, satu batal, satu draf. B: satu final.
  const f1 = await kunjungan(a);
  await sah.finalisasiPemeriksaan(f1.id, f1.revisi);
  await bayar.simpanPembayaran(f1.id, 0, bayarPas("150.000"), null);
  const batal = await kunjungan(a, { subjektif: "Isi kunjungan batal" });
  await bayar.simpanPembayaran(batal.id, 0, bayarPas("999"), null);
  await sah.batalkanPemeriksaan(batal.id, "Pasien pulang");
  await kunjungan(a, { subjektif: "Isi draf" });
  const f2 = await kunjungan(b, { diagnosis: [{ icdId: icd[2].id, peran: "UTAMA" }], tindakan: [] });
  await sah.finalisasiPemeriksaan(f2.id, f2.revisi);
});

describe("ekspor CSV (E1–E3)", () => {
  it("data pasien: kolom bawaan tanpa data sensitif, nama berawalan rumus diamankan", async () => {
    const { isi, jumlah } = await ekspor.buatCsv(minta({ data: "pasien", kolom: kolomBawaan("pasien") }));
    const [kepala, ...rows] = urai(isi);
    expect(jumlah).toBe(2);
    expect(kepala.slice(0, 3)).toEqual(["Nomor RM", "Nama", "Jenis kelamin"]);
    expect(isi).not.toContain(NIK.slice(0, 12));
    expect(isi).not.toContain("081200000000");
    expect(isi).not.toContain("Penisilin");
    const ra = rows.find((r) => r[1] === "'=Pasien Ekspor A")!;
    expect(ra).toBeDefined();
    // Kunjungan batal dan draf tidak dihitung sebagai kunjungan.
    expect(ra[kepala.indexOf("Jumlah kunjungan")]).toBe("2");
    expect(ra[kepala.indexOf("Kunjungan terakhir")]).toBe(hariIni);
  });

  it("NIK disamarkan kecuali diminta lengkap", async () => {
    const samar = await ekspor.buatCsv(minta({ data: "pasien", kolom: ["nama", "nik"] }));
    expect(samar.isi).toContain("0123");
    expect(samar.isi).not.toContain(NIK);
    const lengkap = await ekspor.buatCsv(minta({ data: "pasien", kolom: ["nama", "nik"], nikLengkap: true }));
    expect(lengkap.isi).toContain(`"=""${NIK}"""`);
  });

  it("kunjungan: final dan batal dari versi aktif, tanpa draf; isi kunjungan batal tidak diekspor", async () => {
    const kolom = [...kolomBawaan("kunjungan"), "subjektif", "alasanBatal"];
    const { isi, jumlah } = await ekspor.buatCsv(minta({ data: "kunjungan", kolom }));
    const [kepala, ...rows] = urai(isi);
    expect(jumlah).toBe(3);
    expect(isi).not.toContain("Isi draf");
    expect(isi).not.toContain("Isi kunjungan batal");
    const st = rows.map((r) => r[kepala.indexOf("Status")]).sort();
    expect(st).toEqual(["Batal", "Final", "Final"]);
    const rb = rows.find((r) => r[kepala.indexOf("Status")] === "Batal")!;
    expect(rb[kepala.indexOf("Alasan batal")]).toBe("Pasien pulang");
    expect(rb[kepala.indexOf("Total tagihan")]).toBe("");
    const rf = rows.find((r) => r[kepala.indexOf("Nama pasien")] === "'=Pasien Ekspor A" && r !== rb)!;
    expect(rf[kepala.indexOf("Total tagihan")]).toBe("150000");
    expect(rf[kepala.indexOf("Jumlah tindakan")]).toBe("2");
    expect(rf[kepala.indexOf("Versi berlaku")]).toBe("1");

    const hanyaBatal = await ekspor.buatCsv(minta({ data: "kunjungan", kolom, status: "BATAL" }));
    expect(hanyaBatal.jumlah).toBe(1);
  });

  it("diagnosis, tindakan, dan pembayaran hanya dari kunjungan final", async () => {
    const dx = await ekspor.buatCsv(minta({ data: "diagnosis", kolom: kolomBawaan("diagnosis") }));
    expect(dx.jumlah).toBe(3);
    const tx = await ekspor.buatCsv(minta({ data: "tindakan", kolom: kolomBawaan("tindakan") }));
    expect(tx.jumlah).toBe(1);
    expect(tx.isi).toContain("Tambal komposit;");
    const by = await ekspor.buatCsv(minta({ data: "pembayaran", kolom: kolomBawaan("pembayaran") }));
    expect(by.jumlah).toBe(1);
    expect(by.isi).not.toContain(";999;");
    expect((await ekspor.buatCsv(minta({ data: "tindakan", kolom: ["nama"], status: "BATAL" }))).jumlah).toBe(0);
  });

  it("pratinjau jumlah sama dengan isi berkas, termasuk satu pasien", async () => {
    for (const data of ["kunjungan", "diagnosis", "tindakan", "pembayaran", "pasien"] as const) {
      for (const pasienId of [null, a]) {
        const p = minta({ data, kolom: kolomBawaan(data), pasienId, status: data === "pasien" ? "semua" : "" });
        const h = await ekspor.hitungEkspor(p);
        expect(h.baris, `${data} ${pasienId}`).toBe((await ekspor.buatCsv(p)).jumlah);
      }
    }
    expect((await ekspor.hitungEkspor(minta({ data: "kunjungan", kolom: ["nama"] }))).pasien).toBe(2);
    expect((await ekspor.hitungEkspor(minta({ data: "kunjungan", kolom: ["nama"], pasienId: b }))).baris).toBe(1);
    expect((await ekspor.hitungEkspor(minta({ data: "kunjungan", kolom: ["nama"], q: "Ekspor B" }))).baris).toBe(1);
  });

  it("audit mencatat ringkasan dan hash tanpa data pasien; token sekali pakai", async () => {
    const p = minta({ data: "kunjungan", kolom: ["nama", "nik"], pasienId: a, q: "Ekspor A" });
    const { token, nama } = await ekspor.siapkanEkspor(p);
    expect(nama).toMatch(/^Riwayat-Kunjungan_P-0001_\d{4}-\d{2}-\d{2}\.xlsx$/);
    const { isi, format } = await ekspor.isiEkspor(token);
    expect(format).toBe("xlsx");
    expect(isi.subarray(0, 2).toString()).toBe("PK");
    await ekspor.selesaikanEkspor(token, { nama, ukuran: isi.length, sha256: ekspor.sha256(isi) });
    await expect(ekspor.isiEkspor(token)).rejects.toThrow(/kedaluwarsa/);

    const [log] = await sql<{ aksi: string; entitas_id: string; ringkasan: Record<string, unknown> }>(
      `SELECT aksi, entitas_id, ringkasan FROM audit_log WHERE aksi = 'ekspor.xlsx' ORDER BY seq DESC LIMIT 1`,
    );
    expect(log.entitas_id).toBe(a);
    expect(log.ringkasan).toMatchObject({
      data: "kunjungan",
      format: "xlsx",
      sensitif: true,
      nikLengkap: false,
      baris: 2,
      sha256: ekspor.sha256(isi),
      filter: { pencarian: true, satuPasien: true },
    });
    const teks = JSON.stringify(log.ringkasan);
    expect(teks).not.toContain("Pasien Ekspor");
    expect(teks).not.toContain("Ekspor A");
    expect(teks).not.toContain("0123");

    const t2 = await ekspor.siapkanEkspor(p);
    ekspor.batalkanEkspor(t2.token);
    await expect(ekspor.isiEkspor(t2.token)).rejects.toThrow(/kedaluwarsa/);
  });

  it("Excel: kop praktik, format sel, baris jumlah, dan tanda tangan dokter", async () => {
    const kolom = [...kolomBawaan("kunjungan"), "nik", "subjektif"];
    const { isi, jumlah } = await ekspor.buatXlsx(minta({ data: "kunjungan", kolom, nikLengkap: true }));
    expect(jumlah).toBe(3);
    if (process.env.BD_XLSX_CONTOH) writeFileSync(process.env.BD_XLSX_CONTOH, isi);
    const f = bukaZip(isi);
    expect(Object.keys(f).sort()).toEqual(
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "docProps/app.xml",
        "docProps/core.xml",
        "xl/_rels/workbook.xml.rels",
        "xl/styles.xml",
        "xl/workbook.xml",
        "xl/worksheets/sheet1.xml",
      ].sort(),
    );
    const sheet = f["xl/worksheets/sheet1.xml"];
    // Kop dan pengesahan dari profil praktik.
    expect(sheet).toContain(">Praktik Uji<");
    expect(sheet).toContain(">drg. Ekspor Uji<");
    expect(sheet.match(/drg\. Ekspor Uji/g)?.length).toBe(2);
    expect(sheet).toContain(">Riwayat Kunjungan<");
    expect(sheet).toContain(">Jumlah: 3 kunjungan<");
    // Isian pasien tidak pernah menjadi rumus; NIK utuh sebagai teks.
    expect(sheet).not.toContain("<f>");
    expect(sheet).toContain(">=Pasien Ekspor A<");
    expect(sheet).toContain(`>${NIK}<`);
    // Total tagihan sebagai angka, dan jumlahnya di baris akhir.
    expect(sheet).toMatch(/<c r="L\d+" s="9"><v>150000<\/v><\/c>/);
    expect(sheet).toMatch(/<c r="L\d+" s="12"><v>150000<\/v><\/c>/);
    // Tanggal sebagai nomor seri Excel berformat tanggal.
    expect(sheet).toMatch(/<c r="A\d+" s="10"><v>\d{5}<\/v><\/c>/);
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain("<autoFilter");
    expect(f["xl/workbook.xml"]).toContain("_xlnm.Print_Titles");
  });
});

describe("laporan periode dan rentang tanggal (E4–E5)", () => {
  it("laporan PDF: ringkasan hanya dari kunjungan final, batal dihitung terpisah, audit tanpa data pasien", async () => {
    const lap = await import("@/server/ekspor/laporan");
    expect(() => lap.siapkanLaporan(minta({ data: "kunjungan", kolom: ["nama"] }))).toThrow(/tidak valid/);
    const p = minta({ data: "kunjungan", format: "pdf", kolom: kolomBawaan("kunjungan") });
    const { token } = lap.siapkanLaporan(p);
    const d = (await lap.muatLaporan(token))!;
    expect(d.judul).toBe("Laporan Kunjungan");
    expect(d.baris).toHaveLength(3);
    expect(d.ringkasan).toMatchObject({ kunjungan: 2, pasien: 2, batal: 1, tindakan: 2, dibayar: 150000 });
    expect(d.ringkasan.tindakanTop).toEqual([{ nama: "Tambal komposit", jumlah: 2 }]);
    expect(d.ringkasan.diagnosisTop).toHaveLength(3);
    expect(d.ringkasan.metode).toEqual([{ label: "Tunai", jumlah: 1, total: 150000 }]);
    // Hanya final: filter Batal tidak punya ringkasan, filter Final tidak menghitung batal.
    const batal = lap.siapkanLaporan(minta({ ...p, status: "BATAL" }));
    expect((await lap.muatLaporan(batal.token))!.ringkasan).toMatchObject({ kunjungan: 0, batal: 1, dibayar: 0 });
    const final = lap.siapkanLaporan(minta({ ...p, status: "FINAL" }));
    expect((await lap.muatLaporan(final.token))!.ringkasan).toMatchObject({ kunjungan: 2, batal: 0 });

    const info = (await lap.infoLaporan(token))!;
    expect(info.namaBerkas).toBe(`Laporan-Kunjungan_${hariIni}.pdf`);
    expect(info.kembali).toBe("/riwayat");
    expect(await lap.muatLaporan("00000000-0000-4000-8000-000000000000")).toBeNull();

    expect(await lap.catatLaporan(token, "pdf")).toBe(true);
    const [log] = await sql<{ ringkasan: Record<string, unknown> }>(
      `SELECT ringkasan FROM audit_log WHERE aksi = 'ekspor.pdf' ORDER BY seq DESC LIMIT 1`,
    );
    expect(log.ringkasan).toMatchObject({ data: "kunjungan", format: "pdf", baris: 3, filter: { periode: "semua" } });
    expect(JSON.stringify(log.ringkasan)).not.toContain("Pasien Ekspor");
  });

  it("rentang tanggal membatasi daftar, berkas, dan laporan di zona praktik", async () => {
    const lalu = new Date(Date.now() - 40 * 86_400_000);
    const tanggalLalu = tanggalKey(lalu, "Asia/Jakarta");
    const k = await kunjungan(b, { waktuKunjungan: lalu.toISOString() });
    await sah.finalisasiPemeriksaan(k.id, k.revisi);

    const semua = await ekspor.hitungEkspor(minta({ data: "kunjungan", kolom: ["nama"] }));
    expect(semua.baris).toBe(4);
    const tigaPuluh = await ekspor.hitungEkspor(minta({ data: "kunjungan", kolom: ["nama"], periode: "bulan" }));
    expect(tigaPuluh.baris).toBe(3);
    const satuHari = minta({
      data: "kunjungan",
      kolom: ["tanggal", "nama"],
      periode: "rentang",
      dari: tanggalLalu,
      sampai: tanggalLalu,
    });
    expect((await ekspor.hitungEkspor(satuHari)).baris).toBe(1);
    const { isi } = await ekspor.buatCsv({ ...satuHari, format: "csv" });
    expect(isi).toContain(`${tanggalLalu};Pasien Ekspor B`);
    // Sampai sehari sebelumnya: kunjungan pada tanggal itu tidak ikut (batas akhir inklusif per tanggal).
    const sebelum = minta({ ...satuHari, dari: null, sampai: addHari(tanggalLalu, -1) });
    expect((await ekspor.hitungEkspor(sebelum)).baris).toBe(0);
    const sejak = minta({ ...satuHari, dari: addHari(tanggalLalu, 1), sampai: null });
    expect((await ekspor.hitungEkspor(sejak)).baris).toBe(3);

    const riwayat = await import("@/server/riwayat");
    const daftar = await riwayat.daftarRiwayat({
      status: "histori",
      periode: "rentang",
      dari: tanggalLalu,
      sampai: tanggalLalu,
    });
    expect(daftar.data.map((x) => x.id)).toEqual([k.id]);

    const lap = await import("@/server/ekspor/laporan");
    const { token } = lap.siapkanLaporan(minta({ ...satuHari, format: "pdf" }));
    const d = (await lap.muatLaporan(token))!;
    expect(d.ringkasan).toMatchObject({ kunjungan: 1, pasien: 1, batal: 0 });
    expect(d.rentang).toEqual({ dari: tanggalLalu, sampai: tanggalLalu });
    expect((await lap.infoLaporan(token))!.namaBerkas).toBe(`Laporan-Kunjungan_${tanggalLalu}.pdf`);
  });
});

describe("ekspor terpilih dan salinan rekam medis (E6–E7)", () => {
  it("baris terpilih: tepat id itu, draf dan batal tetap tidak ikut di data final", async () => {
    const semua = await sql<{ id: string; status: string; pasien_id: string }>(
      `SELECT id, status, pasien_id FROM pemeriksaan ORDER BY waktu_kunjungan`,
    );
    const final = semua.filter((x) => x.status === "FINAL").map((x) => x.id);
    const batal = semua.find((x) => x.status === "BATAL")!.id;
    const draf = semua.find((x) => x.status === "DRAF")!.id;

    const kunj = minta({ data: "kunjungan", kolom: kolomBawaan("kunjungan"), ids: [final[0], batal, draf] });
    expect((await ekspor.hitungEkspor(kunj)).baris).toBe(2);
    expect((await ekspor.buatCsv(kunj)).jumlah).toBe(2);
    expect(await ekspor.keteranganFilter(kunj)).toBe("Terpilih: 3 kunjungan");
    // Filter daftar tidak berlaku untuk baris terpilih.
    const tetap = minta({ ...kunj, status: "BATAL", periode: "hari", q: "tidak cocok" });
    expect((await ekspor.hitungEkspor(tetap)).baris).toBe(2);
    const dx = minta({ data: "diagnosis", kolom: ["nama", "kode"], ids: [batal, draf] });
    expect((await ekspor.buatCsv(dx)).jumlah).toBe(0);

    const ps = minta({ data: "pasien", kolom: ["nama"], status: "nonaktif", ids: [b] });
    const { isi, jumlah } = await ekspor.buatCsv(ps);
    expect(jumlah).toBe(1);
    expect(isi).toContain("Pasien Ekspor B");
    expect(isi).not.toContain("Pasien Ekspor A");
    expect(ekspor.ringkasanAuditEkspor(ps).filter).toMatchObject({ terpilih: 1 });

    const lap = await import("@/server/ekspor/laporan");
    const { token } = lap.siapkanLaporan(minta({ ...kunj, format: "pdf" }));
    expect((await lap.muatLaporan(token))!.ringkasan).toMatchObject({ kunjungan: 1, batal: 1 });
  });

  it("salinan rekam medis: semua kunjungan final dari versi berlaku, batal dan draf hanya disebut", async () => {
    const dok = await import("@/server/dokumen");
    const sa = (await dok.muatSalinanRekamMedis(a))!;
    expect(sa.kunjungan).toHaveLength(1);
    expect(sa.kunjungan[0].isi.subjektif).toBe("Nyeri gigi belakang");
    expect(sa).toMatchObject({ batal: 1, draf: 1, terpotong: false });
    const sb = (await dok.muatSalinanRekamMedis(b))!;
    expect(sb.kunjungan).toHaveLength(2);
    const waktu = sb.kunjungan.map((d) => new Date(d.pemeriksaan.waktuKunjungan).getTime());
    expect(waktu[0]).toBeLessThan(waktu[1]);
    expect(await dok.muatSalinanRekamMedis("00000000-0000-4000-8000-000000000000")).toBeNull();
    const info = (await dok.infoPratinjau("salinan", a, null))!;
    expect(info.namaBerkas).toMatch(/^Salinan-rekam-medis_P-0001_\d{4}-\d{2}-\d{2}\.pdf$/);
  });
});

function bukaZip(buf: Buffer) {
  const hasil: Record<string, string> = {};
  const akhir = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const jumlah = buf.readUInt16LE(akhir + 10);
  let p = buf.readUInt32LE(akhir + 16);
  for (let i = 0; i < jumlah; i++) {
    const metode = buf.readUInt16LE(p + 10);
    const ukuranPadat = buf.readUInt32LE(p + 20);
    const panjangNama = buf.readUInt16LE(p + 28);
    const ekstra = buf.readUInt16LE(p + 30);
    const komentar = buf.readUInt16LE(p + 32);
    const lokal = buf.readUInt32LE(p + 42);
    const nama = buf.subarray(p + 46, p + 46 + panjangNama).toString("utf8");
    const awal = lokal + 30 + buf.readUInt16LE(lokal + 26) + buf.readUInt16LE(lokal + 28);
    const data = buf.subarray(awal, awal + ukuranPadat);
    hasil[nama] = (metode === 8 ? inflateRawSync(data) : data).toString("utf8");
    p += 46 + panjangNama + ekstra + komentar;
  }
  return hasil;
}
