CREATE TYPE "LingkunganSatusehat" AS ENUM ('SANDBOX', 'PRODUCTION');

CREATE TYPE "StatusOutbox" AS ENUM ('MENUNGGU', 'TERKIRIM', 'GAGAL', 'PERLU_TINJAUAN');

CREATE TABLE "satusehat_config" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "environment" "LingkunganSatusehat" NOT NULL DEFAULT 'SANDBOX',
    "organization_id" TEXT NOT NULL,
    "lokasi_id" TEXT NOT NULL,
    "practitioner_ihs" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "client_secret_terenkripsi" TEXT NOT NULL,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "diuji_at" TIMESTAMPTZ(6),
    "hasil_uji" TEXT,
    "diubah_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "satusehat_config_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "satusehat_outbox" (
    "id" UUID NOT NULL,
    "pemeriksaan_id" UUID NOT NULL,
    "versi_id" UUID NOT NULL,
    "resource_type" TEXT NOT NULL,
    "kunci_lokal" TEXT NOT NULL,
    "urutan" INTEGER NOT NULL DEFAULT 0,
    "payload" JSONB,
    "status" "StatusOutbox" NOT NULL DEFAULT 'MENUNGGU',
    "percobaan" INTEGER NOT NULL DEFAULT 0,
    "berikutnya_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "error_ringkas" TEXT,
    "resource_id_remote" TEXT,
    "dikirim_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "satusehat_outbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "satusehat_outbox_pemeriksaan_id_resource_type_kunci_lokal_key" ON "satusehat_outbox"("pemeriksaan_id", "resource_type", "kunci_lokal");

CREATE INDEX "satusehat_outbox_status_berikutnya_at_idx" ON "satusehat_outbox"("status", "berikutnya_at");

ALTER TABLE "satusehat_outbox" ADD CONSTRAINT "satusehat_outbox_pemeriksaan_id_fkey" FOREIGN KEY ("pemeriksaan_id") REFERENCES "pemeriksaan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "satusehat_outbox" ADD CONSTRAINT "satusehat_outbox_versi_id_fkey" FOREIGN KEY ("versi_id") REFERENCES "pemeriksaan_versi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "satusehat_config" ADD CONSTRAINT "satusehat_config_satu_baris" CHECK ("id" = 1);
ALTER TABLE "satusehat_outbox" ADD CONSTRAINT "satusehat_outbox_resource" CHECK ("resource_type" IN ('Encounter', 'Condition', 'Procedure'));
ALTER TABLE "satusehat_outbox" ADD CONSTRAINT "satusehat_outbox_terkirim_lengkap" CHECK ("status" <> 'TERKIRIM' OR "resource_id_remote" IS NOT NULL);
