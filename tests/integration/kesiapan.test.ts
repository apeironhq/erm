import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { entriSintetis, importIcd10 } from "../../scripts/icd10.mjs";
import { siapkanDatabase } from "../support/db";
import { kondisiBaruSchema, masterTindakanSchema } from "@/lib/schemas/master";

let url: string;
let svc: typeof import("@/server/kesiapan");

async function sql<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

async function status() {
  return Object.fromEntries((await svc.kesiapanInstalasi()).map((i) => [i.kode, i.selesai]));
}

beforeAll(async () => {
  url = await siapkanDatabase("uji_kesiapan");
  svc = await import("@/server/kesiapan");
});

describe("kesiapan instalasi (A-08, R-01)", () => {
  it("instalasi baru belum siap; data sintetis tidak dihitung", async () => {
    const c = new Client({ connectionString: url });
    await c.connect();
    try {
      await importIcd10(c, { nama: "Sintetis", versi: "uji", entri: entriSintetis(), sintetis: true });
    } finally {
      await c.end();
    }
    expect(await status()).toEqual({
      diagnosis: false,
      kondisi: false,
      tarif: false,
      // Tanpa proses utama, lokasi backup tidak dapat diperiksa dan tidak dianggap selesai.
      "lokasi-backup": null,
      "backup-pertama": false,
      // Status BitLocker dibaca proses utama; tanpa proses utama tidak dianggap selesai.
      "perlindungan-disk": null,
    });
  });

  it("setiap butir selesai dari data yang diisi dokter", async () => {
    const icd = await import("@/server/icd10/importer");
    const { entri } = icd.bacaIcdCsv("SIN.991;Kondisi kesiapan (data uji)");
    await icd.imporIcd(entri, { nama: "Referensi uji", versi: "1" });

    const master = await import("@/server/master/service");
    await master.buatKondisi(
      kondisiBaruSchema.parse({
        kode: "sin-k1",
        nama: "Kondisi kesiapan uji",
        cakupan: "PERMUKAAN",
        simbol: "kotak",
        warna: "kuning",
        singkatan: "KU",
      }),
    );
    await master.simpanMasterTindakan(
      null,
      masterTindakanSchema.parse({
        nama: "Tindakan tanpa tarif",
        kodeIcd9cm: "",
        memerlukanConsent: false,
        aktif: true,
      }),
    );
    expect((await status()).tarif).toBe(false);
    await master.simpanMasterTindakan(
      null,
      masterTindakanSchema.parse({
        nama: "Tindakan bertarif",
        kodeIcd9cm: "",
        memerlukanConsent: false,
        tarif: "150.000",
        aktif: true,
      }),
    );
    await sql(
      `INSERT INTO backup_riwayat (id, jenis, status, lokasi, ukuran, checksum, dimulai_at, selesai_at)
       VALUES (gen_random_uuid(), 'MANUAL', 'BERHASIL', 'D:\\backup\\uji.bdbak', 1, 'x', now(), now())`,
    );
    expect(await status()).toEqual({
      diagnosis: true,
      kondisi: true,
      tarif: true,
      "lokasi-backup": null,
      "backup-pertama": true,
      "perlindungan-disk": null,
    });
  });
});
