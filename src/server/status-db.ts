import "server-only";
import { db } from "./db";

export async function statusDatabase() {
  try {
    const [[info], [skema], pasien, pemeriksaan, audit] = await Promise.all([
      db.$queryRaw<{ versi: string; ukuran: string; nama: string }[]>`
        SELECT current_setting('server_version') AS versi,
               pg_database_size(current_database())::text AS ukuran,
               current_database() AS nama`,
      db.$queryRaw<{ nama: string | null; jumlah: number }[]>`
        SELECT max(migration_name) AS nama, count(*)::int AS jumlah
        FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
      db.pasien.count(),
      db.pemeriksaan.count(),
      db.auditLog.count(),
    ]);
    return {
      terhubung: true as const,
      versiPostgres: info.versi,
      ukuran: Number(info.ukuran),
      namaDatabase: info.nama,
      versiSkema: skema.nama,
      jumlahMigrasi: skema.jumlah,
      jumlah: { pasien, pemeriksaan, audit },
    };
  } catch {
    return { terhubung: false as const };
  }
}
