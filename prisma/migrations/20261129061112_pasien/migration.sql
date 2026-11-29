CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TYPE "StatusInfo" AS ENUM ('BELUM_DIKETAHUI', 'TIDAK_ADA_DILAPORKAN', 'ADA');

CREATE TABLE "master_jenis_pasien" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "urutan" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "master_jenis_pasien_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pasien" (
    "id" UUID NOT NULL,
    "nomor_rm" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "tempat_lahir" TEXT,
    "tanggal_lahir" DATE NOT NULL,
    "jenis_kelamin" TEXT,
    "nik" TEXT,
    "alamat" TEXT,
    "agama" TEXT,
    "pekerjaan" TEXT,
    "status_pernikahan" TEXT,
    "jenis_pasien_id" INTEGER NOT NULL,
    "kontak" TEXT,
    "riwayat_penyakit" TEXT,
    "riwayat_penyakit_status" "StatusInfo" NOT NULL DEFAULT 'BELUM_DIKETAHUI',
    "alergi" TEXT,
    "alergi_status" "StatusInfo" NOT NULL DEFAULT 'BELUM_DIKETAHUI',
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "dinonaktifkan_alasan" TEXT,
    "dinonaktifkan_at" TIMESTAMPTZ(6),
    "ihs_number" TEXT,
    "revisi" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "pasien_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pasien_revisi" (
    "id" UUID NOT NULL,
    "pasien_id" UUID NOT NULL,
    "nilai_sebelum" JSONB NOT NULL,
    "nilai_sesudah" JSONB NOT NULL,
    "alasan" TEXT,
    "sumber" TEXT NOT NULL,
    "pemeriksaan_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pasien_revisi_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "master_jenis_pasien_nama_key" ON "master_jenis_pasien"("nama");

CREATE UNIQUE INDEX "pasien_nomor_rm_key" ON "pasien"("nomor_rm");

CREATE UNIQUE INDEX "pasien_nik_key" ON "pasien"("nik");

CREATE INDEX "pasien_aktif_nama_idx" ON "pasien"("aktif", "nama");

CREATE INDEX "pasien_tanggal_lahir_idx" ON "pasien"("tanggal_lahir");

CREATE INDEX "pasien_revisi_pasien_id_created_at_idx" ON "pasien_revisi"("pasien_id", "created_at");

ALTER TABLE "pasien" ADD CONSTRAINT "pasien_jenis_pasien_id_fkey" FOREIGN KEY ("jenis_pasien_id") REFERENCES "master_jenis_pasien"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "pasien_revisi" ADD CONSTRAINT "pasien_revisi_pasien_id_fkey" FOREIGN KEY ("pasien_id") REFERENCES "pasien"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "pasien_nama_trgm" ON "pasien" USING gin (lower("nama") gin_trgm_ops);
CREATE INDEX "pasien_nomor_rm_trgm" ON "pasien" USING gin (lower("nomor_rm") gin_trgm_ops);

ALTER TABLE "pasien" ADD CONSTRAINT "pasien_nik_format" CHECK ("nik" IS NULL OR "nik" ~ '^[0-9]{16}$');
ALTER TABLE "pasien" ADD CONSTRAINT "pasien_jenis_kelamin" CHECK ("jenis_kelamin" IS NULL OR "jenis_kelamin" IN ('L', 'P'));
ALTER TABLE "pasien" ADD CONSTRAINT "pasien_nama_terisi" CHECK (length(btrim("nama")) > 0);
ALTER TABLE "pasien" ADD CONSTRAINT "pasien_nomor_rm_terisi" CHECK (length(btrim("nomor_rm")) > 0);
ALTER TABLE "pasien" ADD CONSTRAINT "pasien_alergi_terisi" CHECK ("alergi_status" <> 'ADA' OR length(btrim(coalesce("alergi", ''))) > 0);
ALTER TABLE "pasien" ADD CONSTRAINT "pasien_riwayat_terisi" CHECK ("riwayat_penyakit_status" <> 'ADA' OR length(btrim(coalesce("riwayat_penyakit", ''))) > 0);
ALTER TABLE "pasien" ADD CONSTRAINT "pasien_nonaktif_beralasan" CHECK ("aktif" OR length(btrim(coalesce("dinonaktifkan_alasan", ''))) > 0);
ALTER TABLE "pasien" ADD CONSTRAINT "pasien_tanggal_lahir_wajar" CHECK ("tanggal_lahir" >= DATE '1900-01-01');

CREATE FUNCTION "pasien_revisi_tolak_ubah"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'pasien_revisi hanya dapat ditambah' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "pasien_revisi_tanpa_ubah" BEFORE UPDATE OR DELETE ON "pasien_revisi" FOR EACH ROW EXECUTE FUNCTION "pasien_revisi_tolak_ubah"();

CREATE FUNCTION "pasien_tolak_hapus"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'pasien tidak dapat dihapus, gunakan penonaktifan' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "pasien_tanpa_hapus" BEFORE DELETE ON "pasien" FOR EACH ROW EXECUTE FUNCTION "pasien_tolak_hapus"();

INSERT INTO "master_jenis_pasien" ("nama", "aktif", "urutan") VALUES ('Umum', true, 0);

