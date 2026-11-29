import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { seedKondisiSintetis } from "../../scripts/kondisi-gigi.mjs";
import { siapkanDatabase } from "../support/db";
import { pasienSchema } from "@/lib/schemas/pasien";

let url: string;
type Svc = typeof import("@/server/pemeriksaan/odontogram");
let odo: Svc;
let pem: typeof import("@/server/pemeriksaan/service");
let pasienA: string;
let pasienB: string;
let kondisi: Record<string, number>;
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

async function periksa(pasienId: string) {
  nomor++;
  return (await pem.buatPemeriksaan(pasienId, `uji-odontogram-${String(nomor).padStart(4, "0")}`)).id;
}

async function finalkan(id: string) {
  const [{ versi_aktif_id: v }] = await sql<{ versi_aktif_id: string }>(
    `SELECT versi_aktif_id FROM pemeriksaan WHERE id = $1`,
    [id],
  );
  await sql(`UPDATE pemeriksaan_versi SET status = 'DISAHKAN', disahkan_at = now() WHERE id = $1`, [v]);
  await sql(`UPDATE pemeriksaan SET status = 'FINAL' WHERE id = $1`, [id]);
  return v;
}

async function versiAktif(id: string) {
  return (await sql<{ v: string }>(`SELECT versi_aktif_id AS v FROM pemeriksaan WHERE id = $1`, [id]))[0].v;
}

beforeAll(async () => {
  url = await siapkanDatabase("uji_odontogram");
  await sql(
    `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'P-', 4, 1, now())`,
  );
  const c = new Client({ connectionString: url });
  await c.connect();
  await seedKondisiSintetis(c);
  await c.end();
  kondisi = Object.fromEntries(
    (await sql<{ id: number; kode: string }>(`SELECT id, kode FROM master_kondisi_gigi`)).map((r) => [r.kode, r.id]),
  );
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
  const buat = async (nama: string) =>
    (
      await pasien.buatPasien(pasienSchema.parse({ ...dasar, nama, tanggalLahir: "1990-01-01" }), {
        konfirmasiDuplikat: true,
      })
    ).id;
  pasienA = await buat("Pasien Odontogram A");
  pasienB = await buat("Pasien Odontogram B");
  pem = await import("@/server/pemeriksaan/service");
  odo = await import("@/server/pemeriksaan/odontogram");
});

describe("kamus kondisi", () => {
  it("memuat kondisi sintetis aktif dengan cakupan", async () => {
    const k = await odo.kamusKondisi();
    expect(k.map((x) => x.kode)).toEqual(expect.arrayContaining(["SIN-P1", "SIN-G1"]));
    expect(k.every((x) => x.sintetis)).toBe(true);
  });

  it("master kondisi tidak dapat dihapus", async () => {
    await expect(sql(`DELETE FROM master_kondisi_gigi WHERE kode = 'SIN-P3'`)).rejects.toThrow();
  });

  it("menolak simbol dan warna di luar daftar", async () => {
    await expect(
      sql(
        `INSERT INTO master_kondisi_gigi (kode, nama, cakupan, simbol, warna, singkatan, urutan, aktif, sintetis, kamus_versi)
         VALUES ('SIN-X', 'x', 'PERMUKAAN', 'bintang', 'ungu', 'X', 9, true, true, 'uji')`,
      ),
    ).rejects.toThrow();
  });
});

describe("pencatatan odontogram", () => {
  it("wajib memilih dentisi sebelum mencatat", async () => {
    const id = await periksa(pasienA);
    await expect(odo.aturStatusGigi(id, 11, "NORMAL")).rejects.toThrow(/dentisi/);
    const d = await odo.pilihDentisi(id, "PERMANEN");
    expect(d.dentisi).toBe("PERMANEN");
    await expect(odo.aturStatusGigi(id, 51, "NORMAL")).rejects.toThrow(/tidak termasuk/);
  });

  it("mencatat status dan beberapa temuan per gigi secara independen", async () => {
    const id = await periksa(pasienA);
    await odo.pilihDentisi(id, "PERMANEN");
    await odo.aturStatusGigi(id, 11, "NORMAL");
    await odo.tambahTemuan(id, { fdi: 26, permukaan: "O_I", kondisiId: kondisi["SIN-P1"], catatan: null });
    await odo.tambahTemuan(id, { fdi: 26, permukaan: "O_I", kondisiId: kondisi["SIN-P2"], catatan: "uji" });
    const d = await odo.tambahTemuan(id, { fdi: 26, permukaan: "M", kondisiId: kondisi["SIN-P1"], catatan: null });
    expect(d.temuan.filter((t) => t.fdi === 26)).toHaveLength(3);
    expect(new Map(d.gigi.map((g) => [g.fdi, g.status]))).toEqual(
      new Map([
        [11, "NORMAL"],
        [26, "ADA_TEMUAN"],
      ]),
    );
    expect(d.temuan.some((t) => t.fdi === 11 || t.fdi === 27)).toBe(false);
  });

  it("menolak temuan ganda dan cakupan yang tidak sesuai", async () => {
    const id = await periksa(pasienA);
    await odo.pilihDentisi(id, "PERMANEN");
    await odo.tambahTemuan(id, { fdi: 36, permukaan: "D", kondisiId: kondisi["SIN-P1"], catatan: null });
    await expect(
      odo.tambahTemuan(id, { fdi: 36, permukaan: "D", kondisiId: kondisi["SIN-P1"], catatan: null }),
    ).rejects.toThrow();
    await expect(
      odo.tambahTemuan(id, { fdi: 36, permukaan: "UTUH", kondisiId: kondisi["SIN-P1"], catatan: null }),
    ).rejects.toThrow();
    await expect(
      odo.tambahTemuan(id, { fdi: 36, permukaan: "M", kondisiId: kondisi["SIN-G1"], catatan: null }),
    ).rejects.toThrow();
    const d = await odo.tambahTemuan(id, { fdi: 36, permukaan: "UTUH", kondisiId: kondisi["SIN-G1"], catatan: null });
    expect(d.temuan.find((t) => t.permukaan === "UTUH")?.kondisiKode).toBe("SIN-G1");
  });

  it("menjaga konsistensi status dengan temuan", async () => {
    const id = await periksa(pasienA);
    await odo.pilihDentisi(id, "PERMANEN");
    await expect(odo.aturStatusGigi(id, 14, "ADA_TEMUAN")).rejects.toThrow();
    const d1 = await odo.tambahTemuan(id, { fdi: 14, permukaan: "B_L", kondisiId: kondisi["SIN-P3"], catatan: null });
    await expect(odo.aturStatusGigi(id, 14, "NORMAL")).rejects.toThrow();
    const t = d1.temuan[0];
    const d2 = await odo.ubahCatatanTemuan(id, t.id, "catatan baru");
    expect(d2.temuan[0].catatan).toBe("catatan baru");
    const d3 = await odo.hapusTemuan(id, t.id);
    expect(d3.temuan).toHaveLength(0);
    expect(d3.gigi.find((g) => g.fdi === 14)).toBeUndefined();
    const d4 = await odo.aturStatusGigi(id, 14, "NORMAL");
    expect(d4.gigi).toEqual([{ fdi: 14, status: "NORMAL" }]);
    const d5 = await odo.aturStatusGigi(id, 14, "BELUM_DIPERIKSA");
    expect(d5.gigi).toHaveLength(0);
  });

  it("tidak dapat mengganti dentisi jika gigi tercatat di luar dentisi baru", async () => {
    const id = await periksa(pasienA);
    await odo.pilihDentisi(id, "CAMPURAN");
    await odo.aturStatusGigi(id, 55, "NORMAL");
    await expect(odo.pilihDentisi(id, "PERMANEN")).rejects.toThrow(/55/);
    await odo.aturStatusGigi(id, 55, "BELUM_DIPERIKSA");
    expect((await odo.pilihDentisi(id, "PERMANEN")).dentisi).toBe("PERMANEN");
  });
});

describe("titik awal dari kunjungan sebelumnya", () => {
  it("menyalin temuan ke odontogram kosong tanpa mengubah yang lama", async () => {
    const lama = await periksa(pasienB);
    await odo.pilihDentisi(lama, "PERMANEN");
    await odo.aturStatusGigi(lama, 21, "NORMAL");
    await odo.tambahTemuan(lama, { fdi: 46, permukaan: "O_I", kondisiId: kondisi["SIN-P1"], catatan: "lama" });
    await odo.tambahTemuan(lama, { fdi: 18, permukaan: "UTUH", kondisiId: kondisi["SIN-G2"], catatan: null });
    const vLama = await finalkan(lama);
    const sebelum = await odo.ambilOdontogram(vLama);

    const baru = await periksa(pasienB);
    const riwayat = await odo.riwayatOdontogram(pasienB, baru);
    expect(riwayat.map((r) => r.versiId)).toEqual([vLama]);

    const d = await odo.salinBaseline(baru, vLama);
    expect(d.baselineDariVersiId).toBe(vLama);
    expect(d.temuan).toHaveLength(2);
    expect(d.temuan.every((t) => t.dariBaseline)).toBe(true);
    expect(d.gigi).toHaveLength(0);
    await expect(odo.salinBaseline(baru, vLama)).rejects.toThrow(/sudah berisi/);

    const t46 = d.temuan.find((t) => t.fdi === 46)!;
    await odo.hapusTemuan(baru, t46.id);
    expect(await odo.ambilOdontogram(vLama)).toEqual(sebelum);
    const audit = await sql(`SELECT 1 FROM audit_log WHERE aksi = 'odontogram.baseline' AND entitas_id = $1`, [baru]);
    expect(audit).toHaveLength(1);
  });

  it("menolak sumber dari pasien lain", async () => {
    const lain = await periksa(pasienA);
    await odo.pilihDentisi(lain, "PERMANEN");
    const vLain = await finalkan(lain);
    const id = await periksa(pasienB);
    await expect(odo.salinBaseline(id, vLain)).rejects.toThrow(/tidak valid/);
  });
});

describe("penguncian versi", () => {
  it("odontogram versi non-draf tidak dapat diubah melalui layanan maupun SQL", async () => {
    const id = await periksa(pasienA);
    await odo.pilihDentisi(id, "PERMANEN");
    await odo.tambahTemuan(id, { fdi: 47, permukaan: "D", kondisiId: kondisi["SIN-P2"], catatan: null });
    const v = await finalkan(id);
    await expect(odo.aturStatusGigi(id, 11, "NORMAL")).rejects.toThrow(/final/);
    await expect(sql(`UPDATE odontogram SET dentisi = 'SULUNG' WHERE versi_id = $1`, [v])).rejects.toThrow();
    await expect(
      sql(
        `UPDATE odontogram_temuan SET catatan = 'ubah' WHERE odontogram_id = (SELECT id FROM odontogram WHERE versi_id = $1)`,
        [v],
      ),
    ).rejects.toThrow();
    await expect(
      sql(`DELETE FROM odontogram_temuan WHERE odontogram_id = (SELECT id FROM odontogram WHERE versi_id = $1)`, [v]),
    ).rejects.toThrow();
    expect((await odo.ambilOdontogram(await versiAktif(id))).temuan).toHaveLength(1);
  });

  it("menolak nomor FDI tidak valid di basis data", async () => {
    const id = await periksa(pasienA);
    await odo.pilihDentisi(id, "PERMANEN");
    const v = await versiAktif(id);
    await expect(
      sql(
        `INSERT INTO odontogram_gigi (id, odontogram_id, gigi_fdi, status) SELECT gen_random_uuid(), id, 19, 'NORMAL' FROM odontogram WHERE versi_id = $1`,
        [v],
      ),
    ).rejects.toThrow();
  });
});
