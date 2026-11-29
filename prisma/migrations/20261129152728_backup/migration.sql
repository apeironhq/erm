CREATE TYPE "JenisBackup" AS ENUM ('HARIAN', 'MANUAL', 'PRE_RESTORE', 'PRE_UPDATE');

CREATE TYPE "StatusBackup" AS ENUM ('BERHASIL', 'GAGAL', 'DIHAPUS');

CREATE TABLE "backup_riwayat" (
    "id" UUID NOT NULL,
    "jenis" "JenisBackup" NOT NULL,
    "status" "StatusBackup" NOT NULL,
    "lokasi" TEXT,
    "ukuran" BIGINT,
    "checksum" TEXT,
    "schema_version" TEXT,
    "pesan" TEXT,
    "dimulai_at" TIMESTAMPTZ(6) NOT NULL,
    "selesai_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "backup_riwayat_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pengaturan_backup" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "lokasi" TEXT,
    "otomatis" BOOLEAN NOT NULL DEFAULT true,
    "retensi_harian" SMALLINT NOT NULL DEFAULT 14,
    "retensi_mingguan" SMALLINT NOT NULL DEFAULT 8,
    "diubah_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pengaturan_backup_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "backup_riwayat_jenis_status_selesai_at_idx" ON "backup_riwayat"("jenis", "status", "selesai_at");

ALTER TABLE "pengaturan_backup" ADD CONSTRAINT "pengaturan_backup_satu_baris" CHECK ("id" = 1);
ALTER TABLE "pengaturan_backup" ADD CONSTRAINT "pengaturan_backup_retensi" CHECK ("retensi_harian" BETWEEN 1 AND 365 AND "retensi_mingguan" BETWEEN 0 AND 104);
ALTER TABLE "backup_riwayat" ADD CONSTRAINT "backup_riwayat_berhasil_lengkap" CHECK (
  "status" <> 'BERHASIL' OR ("lokasi" IS NOT NULL AND "ukuran" IS NOT NULL AND "checksum" IS NOT NULL)
);
INSERT INTO "pengaturan_backup" ("id") VALUES (1) ON CONFLICT DO NOTHING;
