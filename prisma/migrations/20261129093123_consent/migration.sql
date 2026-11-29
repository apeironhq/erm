CREATE TYPE "KeputusanConsent" AS ENUM ('SETUJU', 'MENOLAK', 'DITARIK', 'TIDAK_DIPERLUKAN');

CREATE TYPE "PemberiConsent" AS ENUM ('PASIEN', 'WALI');

CREATE TYPE "MetodeBukti" AS ENUM ('TANDA_TANGAN_LAYAR', 'FORMULIR_KERTAS', 'LAINNYA');

CREATE TYPE "JalurConsent" AS ENUM ('WORKSPACE', 'LAYAR_PASIEN');

ALTER TABLE "sesi" ADD COLUMN     "mode_pasien_consent_id" UUID;

CREATE TABLE "consent" (
    "id" UUID NOT NULL,
    "pemeriksaan_id" UUID NOT NULL,
    "tindakan_terkait" JSONB NOT NULL DEFAULT '[]',
    "indikasi" TEXT,
    "manfaat" TEXT,
    "risiko" TEXT,
    "alternatif" TEXT,
    "pemberi_hubungan" "PemberiConsent",
    "pemberi_nama" TEXT,
    "wali_keterangan" TEXT,
    "metode_bukti" "MetodeBukti",
    "bukti_keterangan" TEXT,
    "keputusan" "KeputusanConsent",
    "alasan" TEXT,
    "dokter_penjelas" JSONB,
    "diputuskan_at" TIMESTAMPTZ(6),
    "dicatat_melalui" "JalurConsent",
    "tanda_tangan_png" BYTEA,
    "tanda_tangan_strokes" JSONB,
    "hash_isi" TEXT,
    "consent_sebelumnya_id" UUID,
    "revisi" INTEGER NOT NULL DEFAULT 1,
    "dibuat_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "diubah_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "consent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "consent_consent_sebelumnya_id_key" ON "consent"("consent_sebelumnya_id");

CREATE INDEX "consent_pemeriksaan_id_dibuat_at_idx" ON "consent"("pemeriksaan_id", "dibuat_at");

ALTER TABLE "sesi" ADD CONSTRAINT "sesi_mode_pasien_consent_id_fkey" FOREIGN KEY ("mode_pasien_consent_id") REFERENCES "consent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "consent" ADD CONSTRAINT "consent_pemeriksaan_id_fkey" FOREIGN KEY ("pemeriksaan_id") REFERENCES "pemeriksaan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "consent" ADD CONSTRAINT "consent_consent_sebelumnya_id_fkey" FOREIGN KEY ("consent_sebelumnya_id") REFERENCES "consent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "consent" ADD CONSTRAINT "consent_keputusan_lengkap" CHECK (
  ("keputusan" IS NULL) = ("diputuskan_at" IS NULL)
  AND ("keputusan" IS NULL) = ("hash_isi" IS NULL)
  AND ("keputusan" IS NULL) = ("dicatat_melalui" IS NULL)
  AND ("keputusan" IS NULL) = ("dokter_penjelas" IS NULL)
);

ALTER TABLE "consent" ADD CONSTRAINT "consent_penarikan" CHECK (
  ("keputusan" = 'DITARIK' AND "consent_sebelumnya_id" IS NOT NULL)
  OR ("keputusan" IS DISTINCT FROM 'DITARIK' AND ("consent_sebelumnya_id" IS NULL OR "keputusan" IS NULL))
);

ALTER TABLE "consent" ADD CONSTRAINT "consent_pemberi" CHECK (
  "keputusan" IS NULL OR "keputusan" = 'TIDAK_DIPERLUKAN'
  OR ("pemberi_nama" IS NOT NULL AND "pemberi_hubungan" IS NOT NULL AND "metode_bukti" IS NOT NULL
      AND jsonb_array_length("tindakan_terkait") > 0
      AND ("pemberi_hubungan" = 'PASIEN' OR "wali_keterangan" IS NOT NULL))
);

ALTER TABLE "consent" ADD CONSTRAINT "consent_penjelasan" CHECK (
  "keputusan" IS NULL OR "keputusan" NOT IN ('SETUJU', 'MENOLAK')
  OR ("indikasi" IS NOT NULL AND "manfaat" IS NOT NULL AND "risiko" IS NOT NULL AND "alternatif" IS NOT NULL)
);

ALTER TABLE "consent" ADD CONSTRAINT "consent_alasan_tidak_diperlukan" CHECK (
  "keputusan" IS DISTINCT FROM 'TIDAK_DIPERLUKAN' OR "alasan" IS NOT NULL
);

ALTER TABLE "consent" ADD CONSTRAINT "consent_bukti_tanda_tangan" CHECK (
  "keputusan" IS NULL OR "keputusan" = 'TIDAK_DIPERLUKAN' OR "metode_bukti" IS DISTINCT FROM 'TANDA_TANGAN_LAYAR'
  OR ("tanda_tangan_png" IS NOT NULL AND "tanda_tangan_strokes" IS NOT NULL AND "dicatat_melalui" = 'LAYAR_PASIEN')
);

ALTER TABLE "consent" ADD CONSTRAINT "consent_bukti_lainnya" CHECK (
  "keputusan" IS NULL OR "metode_bukti" IS DISTINCT FROM 'LAINNYA' OR "bukti_keterangan" IS NOT NULL
);

ALTER TABLE "consent" ADD CONSTRAINT "consent_ukuran_tanda_tangan" CHECK (
  "tanda_tangan_png" IS NULL OR octet_length("tanda_tangan_png") <= 524288
);

ALTER TABLE "consent" ADD CONSTRAINT "consent_tindakan_array" CHECK (jsonb_typeof("tindakan_terkait") = 'array');

CREATE FUNCTION "consent_jaga"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  sebelum RECORD;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD."diputuskan_at" IS NOT NULL THEN
    RAISE EXCEPTION 'consent yang sudah diputuskan tidak dapat diubah atau dihapus' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF TG_OP = 'UPDATE' AND NEW."pemeriksaan_id" <> OLD."pemeriksaan_id" THEN
    RAISE EXCEPTION 'consent tidak dapat dipindahkan ke pemeriksaan lain' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW."consent_sebelumnya_id" IS NOT NULL THEN
    SELECT "pemeriksaan_id", "keputusan" INTO sebelum FROM "consent" WHERE "id" = NEW."consent_sebelumnya_id";
    IF sebelum."pemeriksaan_id" IS DISTINCT FROM NEW."pemeriksaan_id" OR sebelum."keputusan" IS DISTINCT FROM 'SETUJU' THEN
      RAISE EXCEPTION 'penarikan hanya untuk persetujuan pada pemeriksaan yang sama' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "consent_terkunci" BEFORE INSERT OR UPDATE OR DELETE ON "consent" FOR EACH ROW EXECUTE FUNCTION "consent_jaga"();

CREATE FUNCTION "consent_tolak_truncate"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'consent tidak dapat dikosongkan' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "consent_tanpa_truncate" BEFORE TRUNCATE ON "consent" FOR EACH STATEMENT EXECUTE FUNCTION "consent_tolak_truncate"();
