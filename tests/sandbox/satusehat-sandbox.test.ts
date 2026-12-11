// Uji integrasi SATUSEHAT terhadap sandbox resmi Kemenkes (F-03). Dijalankan manual dengan
// `npm run uji:satusehat-sandbox` setelah kredensial sandbox praktik tersedia; lihat docs/SATUSEHAT-KEBUTUHAN-DATA.md.
//
// Kredensial dibaca dari variabel lingkungan dan tidak pernah ditulis ke berkas, log, atau laporan. Data yang dikirim
// sintetis: pasien uji sandbox resmi (dari NIK yang diberikan), diagnosis dan tindakan dengan kode terminologi
// sungguhan, dokter dan praktik fiktif. Database dibuat terpisah dan dihapus ulang setiap kali dijalankan.
//
// SS_SANDBOX_TIRUAN=1 menjalankan skenario yang sama terhadap server FHIR tiruan lokal, untuk menguji alat ini sendiri.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { importIcd10 } from "../../scripts/icd10.mjs";
import { siapkanDatabase } from "../support/db";
import { jalankanFhirTiruan } from "../support/fhir-tiruan.mjs";
import { pasienSchema } from "@/lib/schemas/pasien";
import { drafSchema, type DrafInput } from "@/lib/schemas/pemeriksaan";

vi.mock("@/server/main-bridge", () => ({
  dpapiEncrypt: async (text: string) => Buffer.from(`uji:${text}`).toString("base64"),
  dpapiDecrypt: async (data: string) => Buffer.from(data, "base64").toString("utf8").replace(/^uji:/, ""),
}));

const tiruan = process.env.SS_SANDBOX_TIRUAN === "1";
const WAJIB = [
  "SS_SANDBOX_CLIENT_ID",
  "SS_SANDBOX_CLIENT_SECRET",
  "SS_SANDBOX_ORGANIZATION_ID",
  "SS_SANDBOX_LOCATION_ID",
  "SS_SANDBOX_PRACTITIONER_IHS",
  "SS_SANDBOX_NIK_PASIEN",
] as const;
const kurang = tiruan ? [] : WAJIB.filter((k) => !process.env[k]?.trim());

// Kode terminologi sungguhan untuk kasus gigi rawat jalan; dapat diganti lewat variabel lingkungan.
const ICD10 = (process.env.SS_SANDBOX_ICD10 ?? "K02.1:Caries of dentine,K04.0:Pulpitis")
  .split(",")
  .map((x) => x.split(":"))
  .map(([kode, nama]) => ({ kode: kode.trim(), nama: (nama ?? kode).trim() }));
const ICD10_KOREKSI = { kode: "K05.1", nama: "Chronic gingivitis" };
const ICD9CM = (process.env.SS_SANDBOX_ICD9CM ?? "23.2:Restoration of tooth by filling").split(":");

const IHS_TIRUAN = "P-TIRUAN-0001";
const NIK_TIRUAN = "9900000000009901";

type Baris = {
  resource_type: string;
  status: string;
  resource_id_remote: string | null;
  error_ringkas: string | null;
  percobaan: number;
};
type Catatan = { judul: string; baris: Baris[]; catatan?: string[] };

let url: string;
let fhirTiruan: Awaited<ReturnType<typeof jalankanFhirTiruan>> | null = null;
let pem: typeof import("@/server/pemeriksaan/service");
let sah: typeof import("@/server/pemeriksaan/pengesahan");
let ss: typeof import("@/server/satusehat/service");
let klien: typeof import("@/server/satusehat/klien");
let icd: { id: number; kode: string }[];
let masterId: number;
let pasienId: string;
let nomor = 0;
const laporan: Catatan[] = [];
const mulai = new Date();

const konfigurasi = () =>
  tiruan
    ? {
        organizationId: "ORG-UJI-1",
        lokasiId: "LOK-UJI-1",
        practitionerIhs: "PRAK-UJI-1",
        clientId: "klien-uji",
        clientSecret: "rahasia-uji",
      }
    : {
        organizationId: process.env.SS_SANDBOX_ORGANIZATION_ID!.trim(),
        lokasiId: process.env.SS_SANDBOX_LOCATION_ID!.trim(),
        practitionerIhs: process.env.SS_SANDBOX_PRACTITIONER_IHS!.trim(),
        clientId: process.env.SS_SANDBOX_CLIENT_ID!.trim(),
        clientSecret: process.env.SS_SANDBOX_CLIENT_SECRET!.trim(),
      };

const kredensial = () => {
  const k = konfigurasi();
  return { environment: "SANDBOX" as const, clientId: k.clientId, clientSecret: k.clientSecret };
};

async function sql<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

const outbox = (pemeriksaanId: string) =>
  sql<Baris>(
    `SELECT resource_type, status::text, resource_id_remote, error_ringkas, percobaan FROM satusehat_outbox
     WHERE pemeriksaan_id = $1 ORDER BY resource_type DESC, urutan`,
    [pemeriksaanId],
  );

/** Memproses antrean sampai tidak ada yang menunggu, tanpa menunggu jeda percobaan ulang. */
async function kirimSemua(pemeriksaanId: string) {
  for (let i = 0; i < 10; i++) {
    await sql(`UPDATE satusehat_outbox SET berikutnya_at = now() - interval '1 second' WHERE status = 'MENUNGGU'`);
    await ss.prosesOutbox();
    if (!(await outbox(pemeriksaanId)).some((r) => r.status === "MENUNGGU")) break;
  }
  return outbox(pemeriksaanId);
}

function draf(diagnosis: { id: number }[], waktu?: string): DrafInput {
  return drafSchema.parse({
    waktuKunjungan: waktu ?? new Date(Date.now() - 3600_000).toISOString(),
    subjektif: "Keluhan uji sandbox (data sintetis)",
    objektif: "Temuan uji sandbox (data sintetis)",
    rencanaPerawatan: "Rencana uji sandbox (data sintetis)",
    riwayatDikonfirmasi: true,
    diagnosis: diagnosis.map((d, i) => ({ icdId: d.id, peran: i === 0 ? "UTAMA" : "SEKUNDER" })),
    tindakLanjut: { tidakAda: true, instruksi: "", tanggalKontrol: "" },
    tindakan: [{ masterTindakanId: masterId, nama: "x", jumlah: "1", gigiFdi: "", memerlukanConsent: false }],
  });
}

const ringkas = (b: Baris[]) => b.map((r) => `${r.resource_type}:${r.status}`);

async function tulisLaporan() {
  const folder = path.resolve(import.meta.dirname, "..", "..", ".devdata", "satusehat-sandbox");
  await mkdir(folder, { recursive: true });
  const stempel = mulai.toISOString().replace(/[:.]/g, "-");
  const isi = [
    `# Uji SATUSEHAT ${tiruan ? "terhadap server tiruan" : "sandbox resmi"}`,
    "",
    `Waktu: ${mulai.toISOString()}`,
    `Organization ID: ${konfigurasi().organizationId}`,
    `ICD-10: ${ICD10.map((d) => d.kode).join(", ")}, koreksi ${ICD10_KOREKSI.kode}; ICD-9-CM: ${ICD9CM[0]}`,
    "",
    ...laporan.flatMap((c) => [
      `## ${c.judul}`,
      "",
      "| Resource | Status | ID di SATUSEHAT | Percobaan | Pesan |",
      "|---|---|---|---|---|",
      ...c.baris.map(
        (r) =>
          `| ${r.resource_type} | ${r.status} | ${r.resource_id_remote ?? "-"} | ${r.percobaan} | ${(r.error_ringkas ?? "").replace(/\|/g, "/")} |`,
      ),
      ...(c.catatan?.length ? ["", ...c.catatan.map((x) => `- ${x}`)] : []),
      "",
    ]),
  ].join("\n");
  const berkas = path.join(folder, `laporan-${stempel}.md`);
  await writeFile(berkas, isi, "utf8");
  console.log(`\nLaporan uji SATUSEHAT: ${berkas}\n`);
}

describe.skipIf(kurang.length > 0)(`SATUSEHAT ${tiruan ? "(server tiruan)" : "sandbox resmi"}`, () => {
  beforeAll(async () => {
    if (tiruan) {
      fhirTiruan = await jalankanFhirTiruan({ pasien: { [NIK_TIRUAN]: IHS_TIRUAN } });
      process.env.BD_SATUSEHAT_URL = fhirTiruan.url;
    } else {
      // Pastikan tidak ada alamat uji tertinggal: hanya sandbox resmi yang dipakai.
      delete process.env.BD_SATUSEHAT_URL;
    }
    url = await siapkanDatabase("uji_satusehat_sandbox");
    await sql(
      `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'SB-', 4, 1, now())`,
    );
    await sql(
      `INSERT INTO profil_praktik (id, nama_dokter, nama_praktik, alamat_praktik, zona_waktu, idle_menit, updated_at)
       VALUES (1, 'drg. Dokter Uji Sandbox', 'Praktik Uji Sandbox', 'Jalan Uji', 'Asia/Jakarta', 10, now())`,
    );
    const c = new Client({ connectionString: url });
    await c.connect();
    await importIcd10(c, {
      nama: "Kode uji sandbox",
      versi: "uji",
      entri: [...ICD10, ICD10_KOREKSI],
      sintetis: false,
    });
    await c.end();
    icd = await sql<{ id: number; kode: string }>(`SELECT id, kode FROM icd10 ORDER BY kode`);
    const urut = (kode: string) => icd.find((x) => x.kode === kode)!;
    icd = [...ICD10.map((d) => urut(d.kode)), urut(ICD10_KOREKSI.kode)];
    masterId = (
      await sql<{ id: number }>(
        `INSERT INTO master_tindakan (nama, kode_icd9cm, memerlukan_consent, aktif, sintetis, urutan, updated_at)
         VALUES ($1, $2, false, true, false, 1, now()) RETURNING id`,
        [ICD9CM[1] ?? ICD9CM[0], ICD9CM[0]],
      )
    )[0].id;
    pem = await import("@/server/pemeriksaan/service");
    sah = await import("@/server/pemeriksaan/pengesahan");
    ss = await import("@/server/satusehat/service");
    klien = await import("@/server/satusehat/klien");
    const pasien = await import("@/server/pasien/service");
    const jenis = (await sql<{ id: number }>(`SELECT id FROM master_jenis_pasien LIMIT 1`))[0].id;
    pasienId = (
      await pasien.buatPasien(
        pasienSchema.parse({
          nama: "Pasien Uji Sandbox (data sintetis)",
          tanggalLahir: "1990-01-01",
          nomorRmManual: "",
          nik: tiruan ? NIK_TIRUAN : process.env.SS_SANDBOX_NIK_PASIEN!.trim(),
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
          alergiStatus: "TIDAK_ADA_DILAPORKAN",
          alergi: "",
        }),
        { konfirmasiDuplikat: true },
      )
    ).id;
  }, 120_000);

  afterAll(async () => {
    if (laporan.length) await tulisLaporan();
    await fhirTiruan?.tutup();
  });

  it("tes koneksi dengan kredensial sandbox", async () => {
    await ss.simpanKonfigurasi(konfigurasi());
    const r = await ss.tesKoneksi();
    laporan.push({ judul: "Tes koneksi", baris: [], catatan: [r.pesan] });
    expect(r.ok, r.pesan).toBe(true);
  });

  it("kunjungan disahkan: Encounter, Condition, dan Procedure diterima", async () => {
    nomor++;
    const { id } = await pem.buatPemeriksaan(pasienId, `uji-sb-${nomor}`);
    const r = await pem.simpanDraf(id, 1, draf(icd.slice(0, ICD10.length)));
    await sah.finalisasiPemeriksaan(id, r.revisi);
    const hasil = await kirimSemua(id);
    const catatan: string[] = [];
    const enc = hasil.find((x) => x.resource_type === "Encounter")?.resource_id_remote;
    if (enc) {
      // Dibaca ulang dari server: memastikan resource benar tersimpan, bukan hanya diterima.
      const e = await klien.fhir<{ status?: string; diagnosis?: unknown[] }>(kredensial(), "GET", `Encounter/${enc}`);
      catatan.push(`Encounter dibaca ulang: status ${e.status}, ${e.diagnosis?.length ?? 0} diagnosis`);
      expect(e.status).toBe("finished");
      expect(e.diagnosis?.length).toBe(ICD10.length);
    }
    laporan.push({ judul: "Kunjungan disahkan", baris: hasil, catatan });
    expect(
      ringkas(hasil).filter((s) => !s.endsWith(":TERKIRIM")),
      "resource yang tidak terkirim",
    ).toEqual([]);
    expect((await ss.statusPemeriksaan(id)).status).toBe("BERHASIL");

    // Pencarian berdasarkan identifier dipakai untuk mencegah data ganda bila respons hilang.
    expect(await ss.kirimUlang(id)).toBe(0);
    await kirimSemua(id);
    const ulang = await outbox(id);
    expect(ulang.map((x) => x.resource_id_remote)).toEqual(hasil.map((x) => x.resource_id_remote));

    // Koreksi: diagnosis sekunder diganti. Resource yang sama diperbarui dengan PUT; diagnosis yang dihapus
    // setelah terkirim ditandai perlu tinjauan.
    const k = await sah.buatKoreksi(id, "Koreksi uji sandbox");
    const w = await pem.ambilWorkspace(id);
    const [{ revisi }] = await sql<{ revisi: number }>(`SELECT revisi FROM pemeriksaan_versi WHERE id = $1`, [k.id]);
    const diagKoreksi = [icd[0], icd[icd.length - 1]];
    const rk = await pem.simpanDraf(id, revisi, draf(diagKoreksi, w!.waktuKunjungan.toISOString()));
    await sah.sahkanKoreksi(id, rk.revisi);
    const sesudah = await kirimSemua(id);
    laporan.push({ judul: "Koreksi disahkan", baris: sesudah });
    const encSesudah = sesudah.find((x) => x.resource_type === "Encounter")?.resource_id_remote;
    expect(encSesudah).toBe(enc);
    const tidakTerkirim = sesudah.filter((x) => x.status !== "TERKIRIM");
    expect(
      tidakTerkirim.map((x) => `${x.resource_type}:${x.status}`),
      "hanya diagnosis yang dihapus boleh perlu tinjauan",
    ).toEqual(ICD10.length > 1 ? ["Condition:PERLU_TINJAUAN"] : []);
  });
});

describe.runIf(kurang.length > 0)("SATUSEHAT sandbox resmi", () => {
  it("dilewati: kredensial sandbox belum diisi", () => {
    console.log(
      `\nUji sandbox SATUSEHAT dilewati. Isi variabel lingkungan: ${kurang.join(", ")}.\n` +
        "Lihat docs/SATUSEHAT-KEBUTUHAN-DATA.md bagian Uji sandbox otomatis.\n",
    );
  });
});
