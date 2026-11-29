CREATE TYPE "Dentisi" AS ENUM ('PERMANEN', 'SULUNG', 'CAMPURAN');

CREATE TYPE "StatusGigi" AS ENUM ('BELUM_DIPERIKSA', 'NORMAL', 'ADA_TEMUAN');

CREATE TYPE "Permukaan" AS ENUM ('M', 'D', 'O_I', 'B_L', 'L_P', 'UTUH');

CREATE TYPE "CakupanKondisi" AS ENUM ('GIGI', 'PERMUKAAN');

CREATE TABLE "master_kondisi_gigi" (
    "id" SERIAL NOT NULL,
    "kode" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "cakupan" "CakupanKondisi" NOT NULL,
    "simbol" TEXT NOT NULL,
    "warna" TEXT NOT NULL,
    "singkatan" TEXT NOT NULL,
    "urutan" INTEGER NOT NULL DEFAULT 0,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "sintetis" BOOLEAN NOT NULL DEFAULT false,
    "kamus_versi" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "master_kondisi_gigi_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "odontogram" (
    "id" UUID NOT NULL,
    "versi_id" UUID NOT NULL,
    "dentisi" "Dentisi" NOT NULL,
    "baseline_dari_versi_id" UUID,
    "baseline_dikonfirmasi_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "odontogram_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "odontogram_gigi" (
    "id" UUID NOT NULL,
    "odontogram_id" UUID NOT NULL,
    "gigi_fdi" SMALLINT NOT NULL,
    "status" "StatusGigi" NOT NULL,

    CONSTRAINT "odontogram_gigi_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "odontogram_temuan" (
    "id" UUID NOT NULL,
    "odontogram_id" UUID NOT NULL,
    "gigi_fdi" SMALLINT NOT NULL,
    "permukaan" "Permukaan" NOT NULL,
    "kondisi_id" INTEGER NOT NULL,
    "kondisi_kode" TEXT NOT NULL,
    "kondisi_nama" TEXT NOT NULL,
    "catatan" TEXT,
    "dari_baseline" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "odontogram_temuan_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "master_kondisi_gigi_kode_key" ON "master_kondisi_gigi"("kode");

CREATE UNIQUE INDEX "odontogram_versi_id_key" ON "odontogram"("versi_id");

CREATE UNIQUE INDEX "odontogram_gigi_odontogram_id_gigi_fdi_key" ON "odontogram_gigi"("odontogram_id", "gigi_fdi");

CREATE INDEX "odontogram_temuan_odontogram_id_gigi_fdi_idx" ON "odontogram_temuan"("odontogram_id", "gigi_fdi");

ALTER TABLE "odontogram" ADD CONSTRAINT "odontogram_versi_id_fkey" FOREIGN KEY ("versi_id") REFERENCES "pemeriksaan_versi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "odontogram_gigi" ADD CONSTRAINT "odontogram_gigi_odontogram_id_fkey" FOREIGN KEY ("odontogram_id") REFERENCES "odontogram"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "odontogram_temuan" ADD CONSTRAINT "odontogram_temuan_odontogram_id_fkey" FOREIGN KEY ("odontogram_id") REFERENCES "odontogram"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "odontogram_temuan" ADD CONSTRAINT "odontogram_temuan_kondisi_id_fkey" FOREIGN KEY ("kondisi_id") REFERENCES "master_kondisi_gigi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "odontogram_temuan_odontogram_id_gigi_fdi_permukaan_kondisi__key" ON "odontogram_temuan"("odontogram_id", "gigi_fdi", "permukaan", "kondisi_id");

ALTER TABLE "odontogram_gigi" ADD CONSTRAINT "odontogram_gigi_fdi_valid" CHECK (
  ("gigi_fdi" / 10 BETWEEN 1 AND 4 AND "gigi_fdi" % 10 BETWEEN 1 AND 8)
  OR ("gigi_fdi" / 10 BETWEEN 5 AND 8 AND "gigi_fdi" % 10 BETWEEN 1 AND 5)
);
ALTER TABLE "odontogram_temuan" ADD CONSTRAINT "odontogram_temuan_fdi_valid" CHECK (
  ("gigi_fdi" / 10 BETWEEN 1 AND 4 AND "gigi_fdi" % 10 BETWEEN 1 AND 8)
  OR ("gigi_fdi" / 10 BETWEEN 5 AND 8 AND "gigi_fdi" % 10 BETWEEN 1 AND 5)
);
ALTER TABLE "master_kondisi_gigi" ADD CONSTRAINT "master_kondisi_gigi_simbol" CHECK ("simbol" IN ('isi', 'arsir', 'titik', 'kotak', 'silang', 'lingkaran', 'segitiga'));
ALTER TABLE "master_kondisi_gigi" ADD CONSTRAINT "master_kondisi_gigi_warna" CHECK ("warna" IN ('merah', 'biru', 'hijau', 'kuning', 'netral'));
ALTER TABLE "master_kondisi_gigi" ADD CONSTRAINT "master_kondisi_gigi_singkatan" CHECK (length("singkatan") BETWEEN 1 AND 4);

CREATE FUNCTION "odontogram_jaga"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  st "StatusVersi";
  oid uuid;
  vid uuid;
BEGIN
  IF TG_TABLE_NAME = 'odontogram' THEN
    IF TG_OP = 'DELETE' THEN vid := OLD."versi_id"; ELSE vid := NEW."versi_id"; END IF;
    IF TG_OP = 'UPDATE' AND NEW."versi_id" <> OLD."versi_id" THEN
      RAISE EXCEPTION 'odontogram tidak dapat dipindahkan ke versi lain' USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSE
    IF TG_OP = 'DELETE' THEN oid := OLD."odontogram_id"; ELSE oid := NEW."odontogram_id"; END IF;
    IF TG_OP = 'UPDATE' AND NEW."odontogram_id" <> OLD."odontogram_id" THEN
      RAISE EXCEPTION 'isi odontogram tidak dapat dipindahkan' USING ERRCODE = 'insufficient_privilege';
    END IF;
    SELECT "versi_id" INTO vid FROM "odontogram" WHERE "id" = oid;
  END IF;
  SELECT "status" INTO st FROM "pemeriksaan_versi" WHERE "id" = vid;
  IF st IS DISTINCT FROM 'DRAF' THEN
    RAISE EXCEPTION 'odontogram pada versi yang sudah disahkan tidak dapat diubah' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "odontogram_terkunci" BEFORE INSERT OR UPDATE OR DELETE ON "odontogram" FOR EACH ROW EXECUTE FUNCTION "odontogram_jaga"();
CREATE TRIGGER "odontogram_gigi_terkunci" BEFORE INSERT OR UPDATE OR DELETE ON "odontogram_gigi" FOR EACH ROW EXECUTE FUNCTION "odontogram_jaga"();
CREATE TRIGGER "odontogram_temuan_terkunci" BEFORE INSERT OR UPDATE OR DELETE ON "odontogram_temuan" FOR EACH ROW EXECUTE FUNCTION "odontogram_jaga"();

CREATE FUNCTION "master_kondisi_tolak_hapus"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'kondisi gigi tidak dapat dihapus, nonaktifkan saja' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "master_kondisi_tanpa_hapus" BEFORE DELETE OR TRUNCATE ON "master_kondisi_gigi" FOR EACH STATEMENT EXECUTE FUNCTION "master_kondisi_tolak_hapus"();
