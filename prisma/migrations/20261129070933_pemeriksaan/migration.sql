CREATE TYPE "StatusPemeriksaan" AS ENUM ('DRAF', 'FINAL', 'BATAL');

CREATE TYPE "JenisVersi" AS ENUM ('AWAL', 'KOREKSI');

CREATE TYPE "StatusVersi" AS ENUM ('DRAF', 'DISAHKAN', 'DIGANTIKAN', 'DIBUANG');

CREATE TYPE "PeranDiagnosis" AS ENUM ('UTAMA', 'SEKUNDER');

CREATE TABLE "icd10_sumber" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "versi" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "jumlah_kode" INTEGER NOT NULL,
    "sintetis" BOOLEAN NOT NULL DEFAULT false,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "tanggal_import" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "icd10_sumber_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "icd10" (
    "id" SERIAL NOT NULL,
    "sumber_id" INTEGER NOT NULL,
    "kode" TEXT NOT NULL,
    "nama" TEXT NOT NULL,

    CONSTRAINT "icd10_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pemeriksaan" (
    "id" UUID NOT NULL,
    "pasien_id" UUID NOT NULL,
    "nomor_kunjungan" INTEGER NOT NULL,
    "waktu_kunjungan" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "StatusPemeriksaan" NOT NULL DEFAULT 'DRAF',
    "versi_aktif_id" UUID,
    "batal_alasan" TEXT,
    "batal_at" TIMESTAMPTZ(6),
    "client_request_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "pemeriksaan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pemeriksaan_versi" (
    "id" UUID NOT NULL,
    "pemeriksaan_id" UUID NOT NULL,
    "nomor_versi" INTEGER NOT NULL,
    "jenis" "JenisVersi" NOT NULL DEFAULT 'AWAL',
    "status" "StatusVersi" NOT NULL DEFAULT 'DRAF',
    "subjektif" TEXT,
    "objektif" TEXT,
    "rencana_perawatan" TEXT,
    "riwayat_dikonfirmasi_at" TIMESTAMPTZ(6),
    "snapshot_identitas" JSONB,
    "snapshot_dokter" JSONB,
    "koreksi_dari_versi_id" UUID,
    "koreksi_alasan" TEXT,
    "disahkan_at" TIMESTAMPTZ(6),
    "revisi" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "pemeriksaan_versi_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "diagnosis" (
    "id" UUID NOT NULL,
    "versi_id" UUID NOT NULL,
    "urutan" INTEGER NOT NULL,
    "peran" "PeranDiagnosis" NOT NULL,
    "icd_kode" TEXT NOT NULL,
    "icd_nama" TEXT NOT NULL,
    "icd_sumber_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "diagnosis_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tindak_lanjut" (
    "id" UUID NOT NULL,
    "versi_id" UUID NOT NULL,
    "tidak_ada" BOOLEAN NOT NULL DEFAULT false,
    "instruksi" TEXT,
    "tanggal_kontrol" DATE,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tindak_lanjut_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "icd10_sumber_id_kode_key" ON "icd10"("sumber_id", "kode");

CREATE UNIQUE INDEX "pemeriksaan_client_request_id_key" ON "pemeriksaan"("client_request_id");

CREATE INDEX "pemeriksaan_status_waktu_kunjungan_idx" ON "pemeriksaan"("status", "waktu_kunjungan");

CREATE INDEX "pemeriksaan_pasien_id_waktu_kunjungan_idx" ON "pemeriksaan"("pasien_id", "waktu_kunjungan");

CREATE UNIQUE INDEX "pemeriksaan_pasien_id_nomor_kunjungan_key" ON "pemeriksaan"("pasien_id", "nomor_kunjungan");

CREATE UNIQUE INDEX "pemeriksaan_versi_pemeriksaan_id_nomor_versi_key" ON "pemeriksaan_versi"("pemeriksaan_id", "nomor_versi");

CREATE UNIQUE INDEX "diagnosis_versi_id_icd_kode_key" ON "diagnosis"("versi_id", "icd_kode");

CREATE UNIQUE INDEX "tindak_lanjut_versi_id_key" ON "tindak_lanjut"("versi_id");

ALTER TABLE "icd10" ADD CONSTRAINT "icd10_sumber_id_fkey" FOREIGN KEY ("sumber_id") REFERENCES "icd10_sumber"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_pasien_id_fkey" FOREIGN KEY ("pasien_id") REFERENCES "pasien"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "pemeriksaan_versi" ADD CONSTRAINT "pemeriksaan_versi_pemeriksaan_id_fkey" FOREIGN KEY ("pemeriksaan_id") REFERENCES "pemeriksaan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "diagnosis" ADD CONSTRAINT "diagnosis_versi_id_fkey" FOREIGN KEY ("versi_id") REFERENCES "pemeriksaan_versi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "tindak_lanjut" ADD CONSTRAINT "tindak_lanjut_versi_id_fkey" FOREIGN KEY ("versi_id") REFERENCES "pemeriksaan_versi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "pemeriksaan_versi_aktif_id_key" ON "pemeriksaan"("versi_aktif_id");
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_versi_aktif_id_fkey" FOREIGN KEY ("versi_aktif_id") REFERENCES "pemeriksaan_versi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_nomor_kunjungan_valid" CHECK ("nomor_kunjungan" >= 1);
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_batal_beralasan" CHECK ("status" <> 'BATAL' OR length(btrim(coalesce("batal_alasan", ''))) > 0);
ALTER TABLE "pemeriksaan_versi" ADD CONSTRAINT "pemeriksaan_versi_nomor_valid" CHECK ("nomor_versi" >= 1);
ALTER TABLE "pemeriksaan_versi" ADD CONSTRAINT "pemeriksaan_versi_koreksi_beralasan" CHECK ("jenis" <> 'KOREKSI' OR length(btrim(coalesce("koreksi_alasan", ''))) > 0);
ALTER TABLE "diagnosis" ADD CONSTRAINT "diagnosis_urutan_valid" CHECK ("urutan" >= 0);
ALTER TABLE "tindak_lanjut" ADD CONSTRAINT "tindak_lanjut_tidak_ada_kosong" CHECK (NOT "tidak_ada" OR ("instruksi" IS NULL AND "tanggal_kontrol" IS NULL));

CREATE UNIQUE INDEX "diagnosis_satu_utama" ON "diagnosis" ("versi_id") WHERE "peran" = 'UTAMA';
CREATE INDEX "icd10_cari_trgm" ON "icd10" USING gin (lower("kode" || ' ' || "nama") gin_trgm_ops);
CREATE INDEX "icd10_kode_awalan" ON "icd10" ("sumber_id", lower("kode") text_pattern_ops);

CREATE FUNCTION "pemeriksaan_tolak_hapus"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'pemeriksaan tidak dapat dihapus' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "pemeriksaan_tanpa_hapus" BEFORE DELETE ON "pemeriksaan" FOR EACH ROW EXECUTE FUNCTION "pemeriksaan_tolak_hapus"();

CREATE FUNCTION "pemeriksaan_versi_jaga"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'versi pemeriksaan tidak dapat dihapus' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD."status" = 'DRAF' THEN
    RETURN NEW;
  END IF;
  IF OLD."status" = 'DISAHKAN' AND NEW."status" = 'DIGANTIKAN'
     AND NEW."subjektif" IS NOT DISTINCT FROM OLD."subjektif"
     AND NEW."objektif" IS NOT DISTINCT FROM OLD."objektif"
     AND NEW."rencana_perawatan" IS NOT DISTINCT FROM OLD."rencana_perawatan"
     AND NEW."riwayat_dikonfirmasi_at" IS NOT DISTINCT FROM OLD."riwayat_dikonfirmasi_at"
     AND NEW."snapshot_identitas" IS NOT DISTINCT FROM OLD."snapshot_identitas"
     AND NEW."snapshot_dokter" IS NOT DISTINCT FROM OLD."snapshot_dokter"
     AND NEW."disahkan_at" IS NOT DISTINCT FROM OLD."disahkan_at"
     AND NEW."nomor_versi" = OLD."nomor_versi"
     AND NEW."pemeriksaan_id" = OLD."pemeriksaan_id" THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'versi pemeriksaan yang sudah disahkan tidak dapat diubah' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "pemeriksaan_versi_terkunci" BEFORE UPDATE OR DELETE ON "pemeriksaan_versi" FOR EACH ROW EXECUTE FUNCTION "pemeriksaan_versi_jaga"();

CREATE FUNCTION "isi_versi_jaga"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  st "StatusVersi";
  vid uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    vid := OLD."versi_id";
  ELSE
    vid := NEW."versi_id";
  END IF;
  SELECT "status" INTO st FROM "pemeriksaan_versi" WHERE "id" = vid;
  IF st IS DISTINCT FROM 'DRAF' THEN
    RAISE EXCEPTION 'isi versi pemeriksaan yang sudah disahkan tidak dapat diubah' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."versi_id" <> OLD."versi_id" THEN
    RAISE EXCEPTION 'isi tidak dapat dipindahkan ke versi lain' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "diagnosis_terkunci" BEFORE INSERT OR UPDATE OR DELETE ON "diagnosis" FOR EACH ROW EXECUTE FUNCTION "isi_versi_jaga"();
CREATE TRIGGER "tindak_lanjut_terkunci" BEFORE INSERT OR UPDATE OR DELETE ON "tindak_lanjut" FOR EACH ROW EXECUTE FUNCTION "isi_versi_jaga"();

CREATE FUNCTION "icd10_tolak_hapus"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'referensi ICD-10 tidak dapat dihapus, nonaktifkan sumbernya' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "icd10_tanpa_hapus" BEFORE DELETE OR TRUNCATE ON "icd10" FOR EACH STATEMENT EXECUTE FUNCTION "icd10_tolak_hapus"();
CREATE TRIGGER "icd10_sumber_tanpa_hapus" BEFORE DELETE OR TRUNCATE ON "icd10_sumber" FOR EACH STATEMENT EXECUTE FUNCTION "icd10_tolak_hapus"();
CREATE TRIGGER "icd10_tanpa_ubah_kode" BEFORE UPDATE OF "kode", "nama", "sumber_id" ON "icd10" FOR EACH STATEMENT EXECUTE FUNCTION "icd10_tolak_hapus"();
