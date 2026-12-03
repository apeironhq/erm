import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { siapkanDatabase } from "../support/db";

let url: string;
let svc: typeof import("@/server/backup/service");

async function sql<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

let n = 0;
const pelaksana = async () => {
  n++;
  return {
    lokasi: `C:\\backup\\BrinaDental-harian-${n}.bdbak`,
    ukuran: 1000 + n,
    checksum: "a".repeat(64),
    schemaVersion: "uji",
    dimulaiAt: new Date().toISOString(),
  };
};

beforeAll(async () => {
  url = await siapkanDatabase("uji_backup_layanan");
  svc = await import("@/server/backup/service");
});

describe("layanan backup", () => {
  it("backup otomatis tidak berjalan sebelum setup selesai", async () => {
    expect(await svc.backupOtomatis(new Date(), pelaksana, async () => true)).toMatchObject({ dijalankan: false });
    await sql(
      `INSERT INTO profil_praktik (id, nama_dokter, nama_praktik, alamat_praktik, zona_waktu, idle_menit, updated_at, created_at)
       VALUES (1, 'drg. Uji', 'Praktik Uji', 'Jalan', 'Asia/Jakarta', 10, now(), now() - interval '3 days')`,
    );
    expect((await svc.statusBackup()).terlambat).toBe(true);
  });

  it("menjalankan backup harian sekali, mencatat riwayat dan audit", async () => {
    const r1 = await svc.backupOtomatis(new Date(), pelaksana, async () => true);
    expect(r1.dijalankan).toBe(true);
    const r2 = await svc.backupOtomatis(new Date(), pelaksana, async () => true);
    expect(r2).toMatchObject({ dijalankan: false, alasan: "terbaru" });
    const s = await svc.statusBackup();
    expect(s.terlambat).toBe(false);
    expect(s.terakhir).not.toBeNull();
    const aksi = (await sql<{ aksi: string }>(`SELECT aksi FROM audit_log ORDER BY seq`)).map((a) => a.aksi);
    expect(aksi).toContain("backup.berhasil");
  });

  it("kegagalan backup dicatat dengan pesan dan tidak dihitung sebagai backup terakhir", async () => {
    const sebelum = await svc.statusBackup();
    await expect(
      svc.jalankanBackup("MANUAL", async () => {
        throw new Error("Ruang disk di lokasi backup tidak cukup.");
      }),
    ).rejects.toThrow(/Ruang disk/);
    const [g] = await sql<{ status: string; pesan: string }>(
      `SELECT status::text, pesan FROM backup_riwayat ORDER BY selesai_at DESC LIMIT 1`,
    );
    expect(g).toEqual({ status: "GAGAL", pesan: "Ruang disk di lokasi backup tidak cukup." });
    expect((await svc.statusBackup()).terakhir).toBe(sebelum.terakhir);
  });

  it("retensi menghapus berkas harian lama dan menandai riwayat", async () => {
    for (let i = 0; i < 6; i++) {
      await sql(
        `INSERT INTO backup_riwayat (id, jenis, status, lokasi, ukuran, checksum, dimulai_at, selesai_at)
         VALUES (gen_random_uuid(), 'HARIAN', 'BERHASIL', $1, 1, 'x', now(), now() - ($2 || ' days')::interval)`,
        [`C:\\backup\\lama-${i}.bdbak`, String(i + 1)],
      );
    }
    await sql(
      `INSERT INTO backup_riwayat (id, jenis, status, lokasi, ukuran, checksum, dimulai_at, selesai_at)
       VALUES (gen_random_uuid(), 'MANUAL', 'BERHASIL', 'C:\\backup\\manual.bdbak', 1, 'x', now(), now() - interval '90 days')`,
    );
    const dihapus: string[] = [];
    const jumlah = await svc.terapkanRetensi(3, 0, async (b) => {
      dihapus.push(b);
      return true;
    });
    expect(jumlah).toBe(4);
    expect(dihapus.every((d) => d.includes("lama-"))).toBe(true);
    const sisa = await sql<{ n: number }>(`SELECT count(*)::int AS n FROM backup_riwayat WHERE status = 'BERHASIL'`);
    expect(sisa[0].n).toBe(4);
  });

  it("backup sebelum pembaruan hanya menyimpan lima terbaru (B-07)", async () => {
    for (let i = 0; i < 7; i++) {
      await sql(
        `INSERT INTO backup_riwayat (id, jenis, status, lokasi, ukuran, checksum, dimulai_at, selesai_at)
         VALUES (gen_random_uuid(), 'PRE_UPDATE', 'BERHASIL', $1, 1, 'x', now(), now() - ($2 || ' days')::interval)`,
        [`C:\\backup\\pre-update\\pu-${i}.bdbak`, String(i)],
      );
    }
    const dihapus: string[] = [];
    const jumlah = await svc.terapkanRetensiPraPembaruan(async (b) => {
      dihapus.push(b);
      return true;
    });
    expect(jumlah).toBe(2);
    expect(dihapus.sort()).toEqual([`C:\\backup\\pre-update\\pu-5.bdbak`, `C:\\backup\\pre-update\\pu-6.bdbak`]);
    const sisa = await sql<{ n: number }>(
      `SELECT count(*)::int AS n FROM backup_riwayat WHERE jenis = 'PRE_UPDATE' AND status = 'BERHASIL'`,
    );
    expect(sisa[0].n).toBe(5);
    const harian = await sql<{ n: number }>(
      `SELECT count(*)::int AS n FROM backup_riwayat WHERE jenis <> 'PRE_UPDATE' AND status = 'BERHASIL'`,
    );
    expect(harian[0].n).toBe(4);
  });

  it("pengaturan backup tersimpan dan diaudit", async () => {
    await svc.simpanPengaturanBackup({ lokasi: "E:\\Backup", otomatis: false, retensiHarian: 7, retensiMingguan: 4 });
    expect(await svc.pengaturanBackup()).toMatchObject({ lokasi: "E:\\Backup", otomatis: false, retensiHarian: 7 });
    expect(await svc.backupOtomatis(new Date(Date.now() + 3 * 86_400_000), pelaksana, async () => true)).toMatchObject({
      dijalankan: false,
      alasan: "nonaktif",
    });
    await expect(sql(`UPDATE pengaturan_backup SET retensi_harian = 0`)).rejects.toThrow();
  });
});
