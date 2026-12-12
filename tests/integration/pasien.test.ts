import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { siapkanDatabase } from "../support/db";
import { pasienSchema, type PasienInput } from "@/lib/schemas/pasien";

let url: string;

type Svc = typeof import("@/server/pasien/service");
let svc: Svc;
let jenisId: number;

async function sql<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

function input(patch: Partial<PasienInput> = {}) {
  return pasienSchema.parse({
    nama: "Pasien Sintetis",
    nomorRmManual: "",
    nik: "",
    tempatLahir: "",
    tanggalLahir: "1990-05-17",
    jenisKelamin: "",
    alamat: "",
    agama: "",
    pekerjaan: "",
    statusPernikahan: "",
    kontak: "",
    jenisPasienId: String(jenisId),
    riwayatPenyakitStatus: "BELUM_DIKETAHUI",
    riwayatPenyakit: "",
    alergiStatus: "BELUM_DIKETAHUI",
    alergi: "",
    ...patch,
  });
}

beforeAll(async () => {
  url = await siapkanDatabase("uji_pasien");
  await sql(
    `INSERT INTO format_rm (id, prefix, panjang_angka, nomor_berikutnya, updated_at) VALUES (1, 'UJI-', 5, 1, now()) ON CONFLICT (id) DO NOTHING`,
  );
  await sql(`UPDATE format_rm SET prefix = 'UJI-', panjang_angka = 5, nomor_berikutnya = 1`);
  jenisId = (await sql<{ id: number }>(`SELECT id FROM master_jenis_pasien WHERE nama = 'Umum'`))[0].id;
  svc = await import("@/server/pasien/service");
});

describe("nomor RM", () => {
  it("dibuat berurutan sesuai format", async () => {
    const a = await svc.buatPasien(input({ nama: "Andi Urutan", tanggalLahir: "1980-01-01" }), {
      konfirmasiDuplikat: false,
    });
    const b = await svc.buatPasien(input({ nama: "Budi Urutan", tanggalLahir: "1981-01-01" }), {
      konfirmasiDuplikat: false,
    });
    expect(a.nomorRm).toBe("UJI-00001");
    expect(b.nomorRm).toBe("UJI-00002");
  });

  it("tetap unik pada 20 pendaftaran paralel", async () => {
    const hasil = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        svc.buatPasien(
          input({
            nama: `Paralel ${String.fromCharCode(65 + i)}${i * 7} Xq`,
            tanggalLahir: `2000-01-${String(i + 1).padStart(2, "0")}`,
          }),
          {
            konfirmasiDuplikat: true,
          },
        ),
      ),
    );
    expect(new Set(hasil.map((h) => h.nomorRm)).size).toBe(20);
  });

  it("melewati nomor yang sudah dipakai lewat input manual", async () => {
    const [{ nomor_berikutnya }] = await sql<{ nomor_berikutnya: number }>(`SELECT nomor_berikutnya FROM format_rm`);
    const bentrok = `UJI-${String(nomor_berikutnya).padStart(5, "0")}`;
    await svc.buatPasien(input({ nama: "Manual Lama", nomorRmManual: bentrok, tanggalLahir: "1970-02-02" }), {
      konfirmasiDuplikat: false,
    });
    const otomatis = await svc.buatPasien(input({ nama: "Setelah Manual", tanggalLahir: "1971-03-03" }), {
      konfirmasiDuplikat: false,
    });
    expect(otomatis.nomorRm).not.toBe(bentrok);
  });

  it("nomor RM manual yang sudah dipakai ditolak", async () => {
    await expect(
      svc.buatPasien(input({ nama: "Pemakai Ganda", nomorRmManual: "UJI-00001", tanggalLahir: "1972-04-04" }), {
        konfirmasiDuplikat: false,
      }),
    ).rejects.toThrow(/Nomor RM sudah dipakai/);
  });
});

describe("deteksi duplikat", () => {
  it("nama mirip dan tanggal lahir sama perlu konfirmasi", async () => {
    await svc.buatPasien(input({ nama: "Siti Rahmawati", tanggalLahir: "1985-07-20" }), { konfirmasiDuplikat: false });
    await expect(
      svc.buatPasien(input({ nama: "Siti Rahmawaty", tanggalLahir: "1985-07-20" }), { konfirmasiDuplikat: false }),
    ).rejects.toBeInstanceOf(svc.DuplikatError);
    const ok = await svc.buatPasien(input({ nama: "Siti Rahmawaty", tanggalLahir: "1985-07-20" }), {
      konfirmasiDuplikat: true,
    });
    expect(ok.id).toBeTruthy();
    const audit = await sql<{ ringkasan: { duplikatDikonfirmasi: boolean } }>(
      `SELECT ringkasan FROM audit_log WHERE aksi = 'pasien.buat' AND entitas_id = $1`,
      [ok.id],
    );
    expect(audit[0].ringkasan.duplikatDikonfirmasi).toBe(true);
  });

  it("nama berbeda dengan tanggal lahir sama tidak dianggap duplikat", async () => {
    await expect(
      svc.buatPasien(input({ nama: "Bambang Sutejo", tanggalLahir: "1985-07-20" }), { konfirmasiDuplikat: false }),
    ).resolves.toBeTruthy();
  });

  it("NIK sama tidak dapat dikonfirmasi", async () => {
    await svc.buatPasien(input({ nama: "Pemilik NIK", nik: "9901010101010001", tanggalLahir: "1990-01-01" }), {
      konfirmasiDuplikat: false,
    });
    await expect(
      svc.buatPasien(input({ nama: "Orang Lain Sekali", nik: "9901010101010001", tanggalLahir: "2001-01-01" }), {
        konfirmasiDuplikat: true,
      }),
    ).rejects.toThrow(/data serupa/);
  });
});

describe("perubahan dan riwayat", () => {
  it("mencatat field yang berubah dan menolak revisi usang", async () => {
    const p = await svc.buatPasien(input({ nama: "Ubah Nama Awal", tanggalLahir: "1960-06-06" }), {
      konfirmasiDuplikat: false,
    });
    const r = await svc.ubahPasien(
      p.id,
      1,
      input({ nama: "Ubah Nama Akhir", tanggalLahir: "1960-06-06", alergiStatus: "ADA", alergi: "Penisilin" }),
      {
        alasan: "koreksi ejaan",
        konfirmasiDuplikat: false,
      },
    );
    expect(r.berubah).toEqual(expect.arrayContaining(["nama", "alergiStatus", "alergi"]));
    const rev = await sql<{
      nilai_sebelum: Record<string, unknown>;
      nilai_sesudah: Record<string, unknown>;
      alasan: string;
    }>(`SELECT nilai_sebelum, nilai_sesudah, alasan FROM pasien_revisi WHERE pasien_id = $1`, [p.id]);
    expect(rev).toHaveLength(1);
    expect(rev[0].nilai_sebelum.nama).toBe("Ubah Nama Awal");
    expect(rev[0].nilai_sesudah.alergi).toBe("Penisilin");
    expect(rev[0].alasan).toBe("koreksi ejaan");
    await expect(
      svc.ubahPasien(p.id, 1, input({ nama: "Lagi", tanggalLahir: "1960-06-06" }), {
        alasan: null,
        konfirmasiDuplikat: false,
      }),
    ).rejects.toThrow(/diubah di tempat lain/);
  });

  it("status selain ADA mengosongkan rincian", async () => {
    const p = await svc.buatPasien(
      input({
        nama: "Rincian Kosong",
        tanggalLahir: "1961-06-06",
        alergiStatus: "TIDAK_ADA_DILAPORKAN",
        alergi: "sisa teks",
      }),
      {
        konfirmasiDuplikat: false,
      },
    );
    const [row] = await sql<{ alergi: string | null }>(`SELECT alergi FROM pasien WHERE id = $1`, [p.id]);
    expect(row.alergi).toBeNull();
  });

  it("riwayat perubahan dan pasien tidak dapat dihapus", async () => {
    await expect(sql(`DELETE FROM pasien_revisi`)).rejects.toThrow(/hanya dapat ditambah/);
    await expect(sql(`DELETE FROM pasien`)).rejects.toThrow(/tidak dapat dihapus/);
  });

  it("database menolak status ADA tanpa rincian", async () => {
    await expect(sql(`UPDATE pasien SET alergi_status = 'ADA', alergi = NULL`)).rejects.toThrow(/pasien_alergi_terisi/);
  });

  it("tanggal lahir di masa depan ditolak", async () => {
    await expect(
      svc.buatPasien(input({ nama: "Belum Lahir", tanggalLahir: "2999-01-01" }), { konfirmasiDuplikat: false }),
    ).rejects.toThrow(/masa depan/);
  });
});

describe("penonaktifan", () => {
  it("wajib alasan dan tetap dapat dicari", async () => {
    const p = await svc.buatPasien(input({ nama: "Nonaktif Sintetis", tanggalLahir: "1955-05-05" }), {
      konfirmasiDuplikat: false,
    });
    await expect(svc.ubahStatusAktif(p.id, false, " ")).rejects.toThrow(/Alasan/);
    await svc.ubahStatusAktif(p.id, false, "data ganda");
    const aktif = await svc.cariPasien({ q: "Nonaktif Sintetis", status: "aktif", cursor: null });
    const nonaktif = await svc.cariPasien({ q: "Nonaktif Sintetis", status: "nonaktif", cursor: null });
    expect(aktif.data).toHaveLength(0);
    expect(nonaktif.data).toHaveLength(1);
    await svc.ubahStatusAktif(p.id, true, null);
    expect((await svc.cariPasien({ q: "Nonaktif Sintetis", status: "aktif", cursor: null })).data).toHaveLength(1);
  });
});

describe("pencarian", () => {
  it("nama tanpa membedakan huruf, awalan nomor RM, dan NIK persis", async () => {
    expect((await svc.cariPasien({ q: "siti", status: "semua", cursor: null })).data.length).toBeGreaterThanOrEqual(2);
    expect((await svc.cariPasien({ q: "uji-0000", status: "semua", cursor: null })).data.length).toBeGreaterThan(0);
    const nik = await svc.cariPasien({ q: "9901010101010001", status: "semua", cursor: null });
    expect(nik.cocokNik).toBe(true);
    expect(nik.data.map((d) => d.nama)).toEqual(["Pemilik NIK"]);
  });

  it("persen, garis bawah, dan garis miring terbalik dicari sebagai teks biasa", async () => {
    await svc.buatPasien(input({ nama: "Diskon_50% Sintetis", tanggalLahir: "1975-03-03" }), {
      konfirmasiDuplikat: false,
    });
    const cari = async (q: string) =>
      (await svc.cariPasien({ q, status: "semua", cursor: null })).data.map((d) => d.nama);
    expect(await cari("%")).toEqual(["Diskon_50% Sintetis"]);
    expect(await cari("_")).toEqual(["Diskon_50% Sintetis"]);
    expect(await cari("n_50%")).toEqual(["Diskon_50% Sintetis"]);
    expect(await cari("s_ti")).toEqual([]);
    expect(await cari("\\")).toEqual([]);
  });

  it("paginasi keyset tanpa duplikat", async () => {
    const semua: string[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < 10; i++) {
      const h: Awaited<ReturnType<Svc["cariPasien"]>> = await svc.cariPasien({ q: "", status: "semua", cursor });
      semua.push(...h.data.map((d) => d.id));
      if (!h.berikutnya) break;
      cursor = h.berikutnya;
    }
    const [{ n }] = await sql<{ n: number }>(`SELECT count(*)::int AS n FROM pasien`);
    expect(new Set(semua).size).toBe(n);
    expect(semua).toHaveLength(n);
  });
});
