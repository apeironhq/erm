import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { entriSintetis, importIcd10 } from "../../scripts/icd10.mjs";
import { seedTindakanSintetis } from "../../scripts/tindakan.mjs";
import { siapkanDatabase } from "../support/db";
import { jalankanFhirTiruan } from "../support/fhir-tiruan.mjs";
import { pasienSchema } from "@/lib/schemas/pasien";
import { drafSchema, type DrafInput } from "@/lib/schemas/pemeriksaan";

vi.mock("@/server/main-bridge", () => ({
  dpapiEncrypt: async (text: string) => Buffer.from(`dpapi:${text}`).toString("base64"),
  dpapiDecrypt: async (data: string) =>
    Buffer.from(data, "base64")
      .toString("utf8")
      .replace(/^dpapi:/, ""),
}));

type Tiruan = Awaited<ReturnType<typeof jalankanFhirTiruan>>;

let url: string;
let fhir: Tiruan;
let pem: typeof import("@/server/pemeriksaan/service");
let sah: typeof import("@/server/pemeriksaan/pengesahan");
let ss: typeof import("@/server/satusehat/service");
let pasienNik: string;
let pasienTanpaNik: string;
let icdKirim: { id: number; kode: string }[];
let icdSintetis: { id: number; kode: string };
let master: Record<string, number>;
let nomor = 0;

const NIK = "9900000000001101";
const IHS = "P-UJI-0001";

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
    diagnosis: [
      { icdId: icdKirim[0].id, peran: "UTAMA" },
      { icdId: icdKirim[1].id, peran: "SEKUNDER" },
    ],
    tindakLanjut: { tidakAda: true, instruksi: "", tanggalKontrol: "" },
    tindakan: [
      {
        masterTindakanId: master["Tindakan sintetis C (data uji)"],
        nama: "x",
        jumlah: "1",
        gigiFdi: "",
        memerlukanConsent: false,
      },
    ],
    ...patch,
  });
}

async function finalPemeriksaan(pasienId: string, patch: Partial<DrafInput> = {}) {
  nomor++;
  const { id } = await pem.buatPemeriksaan(pasienId, `uji-ss-${String(nomor).padStart(4, "0")}`);
  const r = await pem.simpanDraf(id, 1, draf(patch));
  await sah.finalisasiPemeriksaan(id, r.revisi);
  return id;
}

async function outbox(pemeriksaanId: string) {
  return sql<{
    resource_type: string;
    status: string;
    resource_id_remote: string | null;
    error_ringkas: string | null;
    percobaan: number;
  }>(
    `SELECT resource_type, status::text, resource_id_remote, error_ringkas, percobaan FROM satusehat_outbox
     WHERE pemeriksaan_id = $1 ORDER BY resource_type DESC, urutan`,
    [pemeriksaanId],
  );
}

async function majukanJadwal() {
  await sql(`UPDATE satusehat_outbox SET berikutnya_at = now() - interval '1 second' WHERE status = 'MENUNGGU'`);
}

async function buatPasien(nama: string, nik: string) {
  const pasien = await import("@/server/pasien/service");
  const jenis = (await sql<{ id: number }>(`SELECT id FROM master_jenis_pasien LIMIT 1`))[0].id;
  return (
    await pasien.buatPasien(
      pasienSchema.parse({
        nama,
        tanggalLahir: "1990-01-01",
        nomorRmManual: "",
        nik,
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
}

const konfigurasi = {
  organizationId: "ORG-UJI-1",
  lokasiId: "LOK-UJI-1",
  practitionerIhs: "PRAK-UJI-1",
  clientId: "klien-uji",
  clientSecret: "rahasia-uji",
};

beforeAll(async () => {
  fhir = await jalankanFhirTiruan({ pasien: { [NIK]: IHS } });
  process.env.BD_SATUSEHAT_URL = fhir.url;
  url = await siapkanDatabase("uji_satusehat");
  await sql(
    `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'P-', 4, 1, now())`,
  );
  await sql(
    `INSERT INTO profil_praktik (id, nama_dokter, nama_praktik, alamat_praktik, zona_waktu, idle_menit, updated_at)
     VALUES (1, 'drg. Dokter SATUSEHAT Uji', 'Praktik Uji', 'Jalan Uji', 'Asia/Jakarta', 10, now())`,
  );
  const c = new Client({ connectionString: url });
  await c.connect();
  await importIcd10(c, { nama: "Sintetis", versi: "uji", entri: entriSintetis().slice(0, 3), sintetis: true });
  await importIcd10(c, {
    nama: "Kamus uji kirim",
    versi: "uji",
    entri: [
      { kode: "SIN.K01", nama: "Diagnosis uji kirim satu (data uji)" },
      { kode: "SIN.K02", nama: "Diagnosis uji kirim dua (data uji)" },
      { kode: "SIN.K03", nama: "Diagnosis uji kirim tiga (data uji)" },
    ],
    sintetis: false,
  });
  await seedTindakanSintetis(c);
  await c.query(`UPDATE master_tindakan SET memerlukan_consent = false`);
  await c.end();
  icdKirim = await sql<{ id: number; kode: string }>(
    `SELECT i.id, i.kode FROM icd10 i JOIN icd10_sumber s ON s.id = i.sumber_id WHERE NOT s.sintetis ORDER BY i.kode`,
  );
  icdSintetis = (
    await sql<{ id: number; kode: string }>(
      `SELECT i.id, i.kode FROM icd10 i JOIN icd10_sumber s ON s.id = i.sumber_id WHERE s.sintetis ORDER BY i.kode LIMIT 1`,
    )
  )[0];
  master = Object.fromEntries(
    (await sql<{ id: number; nama: string }>(`SELECT id, nama FROM master_tindakan`)).map((r) => [r.nama, r.id]),
  );
  pem = await import("@/server/pemeriksaan/service");
  sah = await import("@/server/pemeriksaan/pengesahan");
  ss = await import("@/server/satusehat/service");
  pasienNik = await buatPasien("Pasien SATUSEHAT Uji", NIK);
  pasienTanpaNik = await buatPasien("Pasien Tanpa NIK Uji", "");
});

afterAll(async () => {
  await fhir?.tutup();
});

describe("sebelum dikonfigurasi", () => {
  it("finalisasi tetap berhasil dan antrean menunggu tanpa ada permintaan keluar", async () => {
    const id = await finalPemeriksaan(pasienNik);
    expect((await outbox(id)).map((r) => [r.resource_type, r.status])).toEqual([
      ["Procedure", "MENUNGGU"],
      ["Encounter", "MENUNGGU"],
      ["Condition", "MENUNGGU"],
      ["Condition", "MENUNGGU"],
    ]);
    expect((await ss.statusPemeriksaan(id)).status).toBe("BELUM_DIKONFIGURASI");
    expect(await ss.prosesOutbox()).toEqual({ diproses: 0 });
    expect(fhir.permintaan).toHaveLength(0);
  });
});

describe("konfigurasi", () => {
  it("client secret wajib saat pertama, disimpan terenkripsi, tidak ikut audit", async () => {
    await expect(ss.simpanKonfigurasi({ ...konfigurasi, clientSecret: null })).rejects.toThrow(/Client secret/);
    await ss.simpanKonfigurasi({ ...konfigurasi, clientSecret: "salah" });
    const [c] = await sql<{ client_secret_terenkripsi: string }>(
      `SELECT client_secret_terenkripsi FROM satusehat_config`,
    );
    expect(c.client_secret_terenkripsi).not.toContain("salah");
    const audit = await sql<{ ringkasan: unknown }>(
      `SELECT ringkasan FROM audit_log WHERE aksi = 'satusehat.konfigurasi'`,
    );
    expect(JSON.stringify(audit)).not.toContain("salah");
  });

  it("tes koneksi melaporkan kredensial ditolak lalu berhasil setelah diperbaiki", async () => {
    const gagal = await ss.tesKoneksi();
    expect(gagal.ok).toBe(false);
    expect(gagal.pesan).toMatch(/ditolak/);
    await ss.simpanKonfigurasi({ ...konfigurasi, clientSecret: null });
    expect((await ss.tesKoneksi()).ok).toBe(false);
    await ss.simpanKonfigurasi(konfigurasi);
    const ok = await ss.tesKoneksi();
    expect(ok).toEqual({ ok: true, pesan: "Terhubung ke sandbox SATUSEHAT. Organisasi: Organisasi Uji (data uji)." });
  });
});

describe("pengiriman", () => {
  it("mengirim Encounter, Condition, Procedure lalu menutup Encounter dengan diagnosis", async () => {
    const id = await finalPemeriksaan(pasienNik);
    await majukanJadwal();
    await ss.prosesOutbox();
    expect((await outbox(id)).every((r) => r.status === "TERKIRIM")).toBe(true);
    expect((await ss.statusPemeriksaan(id)).status).toBe("BERHASIL");
    const [p] = await sql<{ ihs_number: string }>(`SELECT ihs_number FROM pasien WHERE id = $1`, [pasienNik]);
    expect(p.ihs_number).toBe(IHS);

    const enc = [...fhir.simpanan.Encounter.values()].find((e) => e.identifier[0].value === id);
    expect(enc.status).toBe("finished");
    expect(enc.class.code).toBe("AMB");
    expect(enc.subject.reference).toBe(`Patient/${IHS}`);
    expect(enc.participant[0].individual.reference).toBe("Practitioner/PRAK-UJI-1");
    expect(enc.serviceProvider.reference).toBe("Organization/ORG-UJI-1");
    expect(enc.statusHistory.map((s: { status: string }) => s.status)).toEqual(["arrived", "in-progress", "finished"]);
    expect(enc.identifier[0].system).toBe("http://sys-ids.kemkes.go.id/encounter/ORG-UJI-1");
    const kondisi = [...fhir.simpanan.Condition.values()].filter(
      (c) => c.encounter.reference === `Encounter/${enc.id}`,
    );
    expect(kondisi.map((c) => c.code.coding[0])).toEqual([
      { system: "http://hl7.org/fhir/sid/icd-10", code: "SIN.K01", display: "Diagnosis uji kirim satu (data uji)" },
      { system: "http://hl7.org/fhir/sid/icd-10", code: "SIN.K02", display: "Diagnosis uji kirim dua (data uji)" },
    ]);
    expect(
      enc.diagnosis.map((d: { condition: { reference: string }; rank: number }) => [d.condition.reference, d.rank]),
    ).toEqual(kondisi.map((c, i) => [`Condition/${c.id}`, i + 1]));
    const proc = [...fhir.simpanan.Procedure.values()].filter((c) => c.encounter.reference === `Encounter/${enc.id}`);
    expect(proc.map((x) => x.code.coding[0])).toEqual([{ system: "http://hl7.org/fhir/sid/icd-9-cm", code: "SIN.03" }]);
  });

  it("menjalankan ulang dan kirim ulang tidak menggandakan resource", async () => {
    const sebelum = fhir.simpanan.Encounter.size + fhir.simpanan.Condition.size + fhir.simpanan.Procedure.size;
    const posts = fhir.permintaan.filter((p) => p.metode === "POST").length;
    await majukanJadwal();
    await ss.prosesOutbox();
    const [{ id }] = await sql<{ id: string }>(
      `SELECT pemeriksaan_id AS id FROM satusehat_outbox WHERE status = 'TERKIRIM' LIMIT 1`,
    );
    expect(await ss.kirimUlang(id)).toBe(0);
    await ss.prosesOutbox();
    expect(fhir.simpanan.Encounter.size + fhir.simpanan.Condition.size + fhir.simpanan.Procedure.size).toBe(sebelum);
    expect(fhir.permintaan.filter((p) => p.metode === "POST").length).toBe(posts);
  });

  it("dua pemicu bersamaan dari instance modul berbeda tidak menggandakan Encounter", async () => {
    // Tombol "Kirim sekarang" (server action) dan jadwal proses utama (route handler) bisa memuat modul ini
    // sebagai instance terpisah, sehingga penjaga di memori tidak saling melihat.
    const id = await finalPemeriksaan(pasienNik);
    await majukanJadwal();
    vi.resetModules();
    const ss2 = await import("@/server/satusehat/service");
    expect(ss2).not.toBe(ss);
    fhir.kontrol.jedaMs = 150;
    const mulaiLog = fhir.permintaan.length;
    try {
      await Promise.all([ss.prosesOutbox(), ss2.prosesOutbox()]);
    } finally {
      fhir.kontrol.jedaMs = 0;
    }
    const enc = [...fhir.simpanan.Encounter.values()].filter((e) => e.identifier[0].value === id);
    expect(enc).toHaveLength(1);
    const milik = (peta: Map<string, { encounter: { reference: string } }>) =>
      [...peta.values()].filter((r) => r.encounter.reference === `Encounter/${enc[0].id}`).length;
    expect(milik(fhir.simpanan.Condition)).toBe(2);
    expect(milik(fhir.simpanan.Procedure)).toBe(1);
    const posts = fhir.permintaan.slice(mulaiLog).filter((p) => p.metode === "POST" && p.jalur.startsWith("/fhir"));
    expect(posts).toHaveLength(4);
    expect((await ss.statusPemeriksaan(id)).status).toBe("BERHASIL");
  });

  it("respons yang hilang setelah tersimpan tidak membuat Encounter ganda", async () => {
    const id = await finalPemeriksaan(pasienNik);
    fhir.kontrol.putusSetelahSimpan = 1;
    await majukanJadwal();
    await ss.prosesOutbox();
    const enc = (await outbox(id)).find((r) => r.resource_type === "Encounter")!;
    expect(enc.status).toBe("MENUNGGU");
    expect(enc.resource_id_remote).toBeNull();
    await majukanJadwal();
    await ss.prosesOutbox();
    expect((await ss.statusPemeriksaan(id)).status).toBe("BERHASIL");
    expect([...fhir.simpanan.Encounter.values()].filter((e) => e.identifier[0].value === id)).toHaveLength(1);
  });

  it("layanan bermasalah sementara ditunda dengan jeda lalu berhasil", async () => {
    const id = await finalPemeriksaan(pasienNik);
    fhir.kontrol.gagal503 = 1;
    await majukanJadwal();
    await ss.prosesOutbox();
    const r = (await outbox(id)).find((x) => x.resource_type === "Encounter")!;
    expect(r.status).toBe("MENUNGGU");
    expect(r.error_ringkas).toMatch(/503/);
    const [{ jeda }] = await sql<{ jeda: boolean }>(
      `SELECT bool_and(berikutnya_at > now()) AS jeda FROM satusehat_outbox WHERE pemeriksaan_id = $1 AND resource_type = 'Encounter'`,
      [id],
    );
    expect(jeda).toBe(true);
    await ss.prosesOutbox();
    expect((await ss.statusPemeriksaan(id)).status).toBe("MENUNGGU");
    await majukanJadwal();
    await ss.prosesOutbox();
    expect((await ss.statusPemeriksaan(id)).status).toBe("BERHASIL");
  });

  it("data ditolak menjadi gagal dan dapat dikirim ulang", async () => {
    const id = await finalPemeriksaan(pasienNik);
    fhir.kontrol.tolak400 = "Procedure";
    await majukanJadwal();
    await ss.prosesOutbox();
    const st = await ss.statusPemeriksaan(id);
    expect(st.status).toBe("GAGAL");
    expect(st.rincian.find((r) => r.resourceType === "Procedure")?.error).toMatch(/tidak valid \(uji\)/);
    fhir.kontrol.tolak400 = null;
    expect(await ss.kirimUlang(id)).toBe(1);
    await ss.prosesOutbox();
    expect((await ss.statusPemeriksaan(id)).status).toBe("BERHASIL");
    const audit = await sql<{ aksi: string }>(
      `SELECT aksi FROM audit_log WHERE entitas_id = $1 AND aksi LIKE 'satusehat.%' ORDER BY seq`,
      [id],
    );
    expect(audit.map((a) => a.aksi)).toEqual(["satusehat.bermasalah", "satusehat.kirim_ulang", "satusehat.terkirim"]);
  });
});

describe("perlu tinjauan", () => {
  it("pasien tanpa NIK tidak dikirim", async () => {
    const id = await finalPemeriksaan(pasienTanpaNik);
    await majukanJadwal();
    await ss.prosesOutbox();
    const st = await ss.statusPemeriksaan(id);
    expect(st.status).toBe("PERLU_TINJAUAN");
    expect(st.rincian.every((r) => r.status === "PERLU_TINJAUAN" && /NIK/.test(r.error ?? ""))).toBe(true);
  });

  it("kode ICD-10 sintetis, diagnosis manual, dan tindakan tanpa kode tidak dikirim, sisanya tetap terkirim", async () => {
    const id = await finalPemeriksaan(pasienNik, {
      diagnosis: [
        { icdId: icdKirim[0].id, peran: "UTAMA" },
        { icdId: icdSintetis.id, peran: "SEKUNDER" },
        // Diagnosis manual tidak masuk antrean SATUSEHAT sama sekali.
        { icdId: null, kode: "Z99.9", nama: "Diagnosis manual sintetis", peran: "SEKUNDER" },
      ],
      tindakan: [
        {
          masterTindakanId: master["Tindakan sintetis B (data uji)"],
          nama: "x",
          jumlah: "1",
          gigiFdi: "",
          memerlukanConsent: false,
        },
      ],
    });
    await majukanJadwal();
    await ss.prosesOutbox();
    const rows = await outbox(id);
    expect(rows.map((r) => [r.resource_type, r.status])).toEqual([
      ["Procedure", "PERLU_TINJAUAN"],
      ["Encounter", "TERKIRIM"],
      ["Condition", "TERKIRIM"],
      ["Condition", "PERLU_TINJAUAN"],
    ]);
    expect(rows[0].error_ringkas).toMatch(/kode tindakan/);
    expect(rows[3].error_ringkas).toMatch(/kamus data uji/);
    const enc = [...fhir.simpanan.Encounter.values()].find((e) => e.identifier[0].value === id);
    expect(enc.status).toBe("finished");
    expect(enc.diagnosis).toHaveLength(1);
  });
});

describe("koreksi", () => {
  it("koreksi memperbarui resource yang sama, diagnosis terhapus ditandai untuk ditinjau", async () => {
    const id = await finalPemeriksaan(pasienNik);
    await majukanJadwal();
    await ss.prosesOutbox();
    const sebelum = await outbox(id);
    const encId = sebelum.find((r) => r.resource_type === "Encounter")!.resource_id_remote;
    const jumlahEnc = fhir.simpanan.Encounter.size;

    const k = await sah.buatKoreksi(id, "Diagnosis sekunder dihapus");
    const w = await pem.ambilWorkspace(id);
    const [{ revisi }] = await sql<{ revisi: number }>(`SELECT revisi FROM pemeriksaan_versi WHERE id = $1`, [k.id]);
    const r = await pem.simpanDraf(
      id,
      revisi,
      draf({
        waktuKunjungan: w!.waktuKunjungan.toISOString(),
        diagnosis: [
          { icdId: icdKirim[0].id, peran: "UTAMA" },
          { icdId: icdKirim[2].id, peran: "SEKUNDER" },
        ],
      }),
    );
    await sah.sahkanKoreksi(id, r.revisi);
    await majukanJadwal();
    await ss.prosesOutbox();
    const sesudah = await outbox(id);
    expect(fhir.simpanan.Encounter.size).toBe(jumlahEnc);
    expect(sesudah.find((r) => r.resource_type === "Encounter")!.resource_id_remote).toBe(encId);
    expect(sesudah.map((x) => `${x.resource_type}:${x.status}`).sort()).toEqual([
      "Condition:PERLU_TINJAUAN",
      "Condition:TERKIRIM",
      "Condition:TERKIRIM",
      "Encounter:TERKIRIM",
      "Procedure:TERKIRIM",
    ]);
    const enc = fhir.simpanan.Encounter.get(encId!);
    const kode = enc.diagnosis.map(
      (d: { condition: { reference: string } }) =>
        fhir.simpanan.Condition.get(d.condition.reference.split("/")[1]).code.coding[0].code,
    );
    expect(kode).toEqual(["SIN.K01", "SIN.K03"]);
    expect(fhir.permintaan.some((p) => p.metode === "PUT" && p.jalur === `/fhir-r4/v1/Encounter/${encId}`)).toBe(true);
  });
});

describe("offline", () => {
  it("layanan tidak terjangkau tidak menghambat finalisasi dan antrean tetap menunggu", async () => {
    const asli = process.env.BD_SATUSEHAT_URL;
    process.env.BD_SATUSEHAT_URL = "http://127.0.0.1:1/";
    try {
      const id = await finalPemeriksaan(pasienNik);
      await majukanJadwal();
      await ss.prosesOutbox();
      const st = await ss.statusPemeriksaan(id);
      expect(st.status).toBe("MENUNGGU");
      expect(st.rincian.find((r) => r.resourceType === "Encounter")?.error).toMatch(/tidak dapat dihubungi/);
      const [p] = await sql<{ status: string }>(`SELECT status::text FROM pemeriksaan WHERE id = $1`, [id]);
      expect(p.status).toBe("FINAL");
    } finally {
      process.env.BD_SATUSEHAT_URL = asli;
    }
  });
});
