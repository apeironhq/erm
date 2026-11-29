CREATE TABLE "master_tindakan" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "kode_icd9cm" TEXT,
    "memerlukan_consent" BOOLEAN NOT NULL,
    "tarif" BIGINT,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "sintetis" BOOLEAN NOT NULL DEFAULT false,
    "urutan" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "master_tindakan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tindakan" (
    "id" UUID NOT NULL,
    "versi_id" UUID NOT NULL,
    "urutan" INTEGER NOT NULL,
    "master_tindakan_id" INTEGER,
    "nama" TEXT NOT NULL,
    "kode_icd9cm" TEXT,
    "jumlah" INTEGER NOT NULL,
    "gigi_fdi" SMALLINT,
    "memerlukan_consent" BOOLEAN,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tindakan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pembayaran" (
    "id" UUID NOT NULL,
    "pemeriksaan_id" UUID NOT NULL,
    "nominal" BIGINT NOT NULL,
    "tanggal_bayar" DATE NOT NULL,
    "catatan" TEXT,
    "revisi" INTEGER NOT NULL DEFAULT 1,
    "dibuat_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "diubah_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "pembayaran_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pembayaran_revisi" (
    "id" UUID NOT NULL,
    "pemeriksaan_id" UUID NOT NULL,
    "nominal_sebelum" BIGINT,
    "nominal_sesudah" BIGINT,
    "tanggal_sebelum" DATE,
    "tanggal_sesudah" DATE,
    "catatan_sebelum" TEXT,
    "catatan_sesudah" TEXT,
    "alasan" TEXT NOT NULL,
    "dibuat_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pembayaran_revisi_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tindakan_versi_id_urutan_key" ON "tindakan"("versi_id", "urutan");

CREATE UNIQUE INDEX "pembayaran_pemeriksaan_id_key" ON "pembayaran"("pemeriksaan_id");

CREATE INDEX "pembayaran_tanggal_bayar_idx" ON "pembayaran"("tanggal_bayar");

CREATE INDEX "pembayaran_revisi_pemeriksaan_id_dibuat_at_idx" ON "pembayaran_revisi"("pemeriksaan_id", "dibuat_at");

ALTER TABLE "tindakan" ADD CONSTRAINT "tindakan_versi_id_fkey" FOREIGN KEY ("versi_id") REFERENCES "pemeriksaan_versi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "tindakan" ADD CONSTRAINT "tindakan_master_tindakan_id_fkey" FOREIGN KEY ("master_tindakan_id") REFERENCES "master_tindakan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "pembayaran" ADD CONSTRAINT "pembayaran_pemeriksaan_id_fkey" FOREIGN KEY ("pemeriksaan_id") REFERENCES "pemeriksaan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "pembayaran_revisi" ADD CONSTRAINT "pembayaran_revisi_pemeriksaan_id_fkey" FOREIGN KEY ("pemeriksaan_id") REFERENCES "pemeriksaan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "master_tindakan" ADD CONSTRAINT "master_tindakan_nama_isi" CHECK (length(btrim("nama")) BETWEEN 1 AND 200);
ALTER TABLE "master_tindakan" ADD CONSTRAINT "master_tindakan_tarif_valid" CHECK ("tarif" IS NULL OR "tarif" >= 0);
CREATE UNIQUE INDEX "master_tindakan_nama_unik" ON "master_tindakan" (lower(btrim("nama")));

ALTER TABLE "tindakan" ADD CONSTRAINT "tindakan_jumlah_valid" CHECK ("jumlah" BETWEEN 1 AND 999);
ALTER TABLE "tindakan" ADD CONSTRAINT "tindakan_urutan_valid" CHECK ("urutan" >= 0);
ALTER TABLE "tindakan" ADD CONSTRAINT "tindakan_nama_isi" CHECK (length(btrim("nama")) BETWEEN 1 AND 200);
ALTER TABLE "tindakan" ADD CONSTRAINT "tindakan_gigi_fdi" CHECK (
  "gigi_fdi" IS NULL
  OR ("gigi_fdi" / 10 BETWEEN 1 AND 4 AND "gigi_fdi" % 10 BETWEEN 1 AND 8)
  OR ("gigi_fdi" / 10 BETWEEN 5 AND 8 AND "gigi_fdi" % 10 BETWEEN 1 AND 5)
);
CREATE TRIGGER "tindakan_terkunci" BEFORE INSERT OR UPDATE OR DELETE ON "tindakan" FOR EACH ROW EXECUTE FUNCTION "isi_versi_jaga"();

ALTER TABLE "pembayaran" ADD CONSTRAINT "pembayaran_nominal_valid" CHECK ("nominal" BETWEEN 0 AND 999999999999);
ALTER TABLE "pembayaran_revisi" ADD CONSTRAINT "pembayaran_revisi_beralasan" CHECK (length(btrim("alasan")) > 0);

CREATE UNIQUE INDEX "pemeriksaan_versi_satu_draf" ON "pemeriksaan_versi" ("pemeriksaan_id") WHERE "status" = 'DRAF';

CREATE FUNCTION "master_tindakan_tolak_hapus"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'master tindakan tidak dapat dihapus, nonaktifkan saja' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "master_tindakan_tanpa_hapus" BEFORE DELETE OR TRUNCATE ON "master_tindakan" FOR EACH STATEMENT EXECUTE FUNCTION "master_tindakan_tolak_hapus"();

CREATE FUNCTION "pembayaran_jaga"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  pid uuid;
  st "StatusPemeriksaan";
BEGIN
  IF TG_OP = 'DELETE' THEN pid := OLD."pemeriksaan_id"; ELSE pid := NEW."pemeriksaan_id"; END IF;
  IF TG_OP = 'UPDATE' AND NEW."pemeriksaan_id" <> OLD."pemeriksaan_id" THEN
    RAISE EXCEPTION 'pembayaran tidak dapat dipindahkan ke kunjungan lain' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT "status" INTO st FROM "pemeriksaan" WHERE "id" = pid;
  IF st = 'BATAL' THEN
    RAISE EXCEPTION 'pembayaran pada kunjungan yang dibatalkan tidak dapat diubah' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF st = 'FINAL' AND TG_OP IN ('UPDATE', 'DELETE') AND NOT EXISTS (
    SELECT 1 FROM "pembayaran_revisi" r WHERE r."pemeriksaan_id" = pid AND r."dibuat_at" = transaction_timestamp()
  ) THEN
    RAISE EXCEPTION 'perubahan pembayaran setelah finalisasi wajib disertai alasan' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "pembayaran_terjaga" BEFORE INSERT OR UPDATE OR DELETE ON "pembayaran" FOR EACH ROW EXECUTE FUNCTION "pembayaran_jaga"();

CREATE FUNCTION "pembayaran_revisi_tolak_ubah"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'riwayat perubahan pembayaran tidak dapat diubah atau dihapus' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "pembayaran_revisi_tetap" BEFORE UPDATE OR DELETE OR TRUNCATE ON "pembayaran_revisi" FOR EACH STATEMENT EXECUTE FUNCTION "pembayaran_revisi_tolak_ubah"();

CREATE FUNCTION "pemeriksaan_jaga"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  st_versi "StatusVersi";
  pid_versi uuid;
BEGIN
  IF OLD."status" = 'BATAL' THEN
    RAISE EXCEPTION 'pemeriksaan yang dibatalkan tidak dapat diubah' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD."status" = 'FINAL' AND (
    NEW."status" <> 'FINAL'
    OR NEW."waktu_kunjungan" IS DISTINCT FROM OLD."waktu_kunjungan"
    OR NEW."pasien_id" <> OLD."pasien_id"
    OR NEW."nomor_kunjungan" <> OLD."nomor_kunjungan"
  ) THEN
    RAISE EXCEPTION 'pemeriksaan final hanya dapat diubah melalui koreksi' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW."status" = 'FINAL' THEN
    SELECT "status", "pemeriksaan_id" INTO st_versi, pid_versi FROM "pemeriksaan_versi" WHERE "id" = NEW."versi_aktif_id";
    IF st_versi IS DISTINCT FROM 'DISAHKAN' OR pid_versi IS DISTINCT FROM NEW."id" THEN
      RAISE EXCEPTION 'versi aktif pemeriksaan final harus versi yang disahkan' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "pemeriksaan_terjaga" BEFORE UPDATE ON "pemeriksaan" FOR EACH ROW EXECUTE FUNCTION "pemeriksaan_jaga"();
