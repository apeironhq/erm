-- B-01: consent ditautkan ke tindakan lewat kunci tetap, bukan lewat nama.
--
-- 1. Setiap baris tindakan mendapat "kunci" yang bertahan saat autosave dan disalin ke versi koreksi.
--    Untuk data lama, baris di versi koreksi mewarisi kunci baris versi asal hanya bila urutan, nama, gigi,
--    dan master tindakannya sama persis; selain itu mendapat kunci baru.
-- 2. Tabel consent_tindakan menyimpan tindakan yang dicakup consent beserta salinannya saat ditautkan.
-- 3. Consent lama ditautkan otomatis hanya bila satu nama tindakan cocok dengan tepat satu baris tindakan
--    pada versi yang berlaku saat consent itu dibuat/diputuskan. Yang ambigu (nama sama lebih dari satu baris,
--    atau tidak ada yang cocok) dibiarkan tanpa tautan. Isi consent, tanda tangan, dan sidik isi tidak diubah.

ALTER TABLE "tindakan" ADD COLUMN "kunci" UUID;

ALTER TABLE "tindakan" DISABLE TRIGGER "tindakan_terkunci";

DO $$
DECLARE
  v RECORD;
  t RECORD;
  k UUID;
BEGIN
  FOR v IN
    SELECT "id", "koreksi_dari_versi_id" FROM "pemeriksaan_versi" ORDER BY "pemeriksaan_id", "nomor_versi"
  LOOP
    FOR t IN
      SELECT "id", "urutan", "nama", "gigi_fdi", "master_tindakan_id" FROM "tindakan" WHERE "versi_id" = v."id"
    LOOP
      k := NULL;
      IF v."koreksi_dari_versi_id" IS NOT NULL THEN
        SELECT s."kunci" INTO k FROM "tindakan" s
        WHERE s."versi_id" = v."koreksi_dari_versi_id"
          AND s."urutan" = t."urutan"
          AND s."nama" = t."nama"
          AND s."gigi_fdi" IS NOT DISTINCT FROM t."gigi_fdi"
          AND s."master_tindakan_id" IS NOT DISTINCT FROM t."master_tindakan_id";
      END IF;
      UPDATE "tindakan" SET "kunci" = COALESCE(k, gen_random_uuid()) WHERE "id" = t."id";
    END LOOP;
  END LOOP;
END;
$$;

ALTER TABLE "tindakan" ENABLE TRIGGER "tindakan_terkunci";

ALTER TABLE "tindakan" ALTER COLUMN "kunci" SET NOT NULL;

CREATE UNIQUE INDEX "tindakan_versi_id_kunci_key" ON "tindakan"("versi_id", "kunci");

CREATE INDEX "tindakan_kunci_idx" ON "tindakan"("kunci");

CREATE TYPE "SumberTautanConsent" AS ENUM ('DOKTER', 'MIGRASI');

CREATE TABLE "consent_tindakan" (
    "consent_id" UUID NOT NULL,
    "tindakan_kunci" UUID NOT NULL,
    "urutan" INTEGER NOT NULL,
    "nama" TEXT NOT NULL,
    "gigi_fdi" SMALLINT,
    "jumlah" INTEGER NOT NULL,
    "master_tindakan_id" INTEGER,
    "sumber" "SumberTautanConsent" NOT NULL DEFAULT 'DOKTER',
    "dibuat_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_tindakan_pkey" PRIMARY KEY ("consent_id","tindakan_kunci")
);

CREATE INDEX "consent_tindakan_tindakan_kunci_idx" ON "consent_tindakan"("tindakan_kunci");

ALTER TABLE "consent_tindakan" ADD CONSTRAINT "consent_tindakan_consent_id_fkey" FOREIGN KEY ("consent_id") REFERENCES "consent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "consent_tindakan" ADD CONSTRAINT "consent_tindakan_jumlah_positif" CHECK ("jumlah" >= 1);

-- Tautan consent lama. Versi acuan: versi terakhir pemeriksaan yang sudah ada saat consent diputuskan
-- (atau versi terakhir bila consent masih draf).
WITH acuan AS (
  SELECT c."id" AS consent_id, (
    SELECT v."id" FROM "pemeriksaan_versi" v
    WHERE v."pemeriksaan_id" = c."pemeriksaan_id"
      AND (c."diputuskan_at" IS NULL OR v."created_at" <= c."diputuskan_at")
    ORDER BY v."nomor_versi" DESC
    LIMIT 1
  ) AS versi_id
  FROM "consent" c
  WHERE c."consent_sebelumnya_id" IS NULL
),
nama_consent AS (
  SELECT DISTINCT a.consent_id, a.versi_id,
    lower(regexp_replace(btrim(e->>'nama'), '\s+', ' ', 'g')) AS kunci_nama
  FROM acuan a
  JOIN "consent" c ON c."id" = a.consent_id
  CROSS JOIN LATERAL jsonb_array_elements(c."tindakan_terkait") e
  WHERE a.versi_id IS NOT NULL AND coalesce(btrim(e->>'nama'), '') <> ''
),
cocok AS (
  SELECT n.consent_id, t."kunci", t."urutan", t."nama", t."gigi_fdi", t."jumlah", t."master_tindakan_id",
    count(*) OVER (PARTITION BY n.consent_id, n.kunci_nama) AS jumlah_cocok
  FROM nama_consent n
  JOIN "tindakan" t ON t."versi_id" = n.versi_id
    AND lower(regexp_replace(btrim(t."nama"), '\s+', ' ', 'g')) = n.kunci_nama
)
INSERT INTO "consent_tindakan" ("consent_id", "tindakan_kunci", "urutan", "nama", "gigi_fdi", "jumlah", "master_tindakan_id", "sumber")
SELECT consent_id, "kunci", "urutan", "nama", "gigi_fdi", "jumlah", "master_tindakan_id", 'MIGRASI'
FROM cocok
WHERE jumlah_cocok = 1
ON CONFLICT DO NOTHING;

-- Penarikan mewarisi tautan persetujuan yang ditariknya.
WITH RECURSIVE rantai AS (
  SELECT c."id", c."consent_sebelumnya_id", c."id" AS akar FROM "consent" c WHERE c."consent_sebelumnya_id" IS NULL
  UNION ALL
  SELECT c."id", c."consent_sebelumnya_id", r.akar FROM "consent" c JOIN rantai r ON c."consent_sebelumnya_id" = r."id"
)
INSERT INTO "consent_tindakan" ("consent_id", "tindakan_kunci", "urutan", "nama", "gigi_fdi", "jumlah", "master_tindakan_id", "sumber")
SELECT r."id", ct."tindakan_kunci", ct."urutan", ct."nama", ct."gigi_fdi", ct."jumlah", ct."master_tindakan_id", 'MIGRASI'
FROM rantai r
JOIN "consent_tindakan" ct ON ct."consent_id" = r.akar
WHERE r."consent_sebelumnya_id" IS NOT NULL
ON CONFLICT DO NOTHING;

-- Tautan hanya dapat diubah selama consent masih draf.
CREATE FUNCTION "consent_tindakan_jaga"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  cid UUID;
  diputuskan TIMESTAMPTZ;
BEGIN
  IF TG_OP = 'DELETE' THEN cid := OLD."consent_id"; ELSE cid := NEW."consent_id"; END IF;
  SELECT "diputuskan_at" INTO diputuskan FROM "consent" WHERE "id" = cid;
  IF diputuskan IS NOT NULL THEN
    RAISE EXCEPTION 'tautan tindakan consent yang sudah diputuskan tidak dapat diubah' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."consent_id" <> OLD."consent_id" THEN
    RAISE EXCEPTION 'tautan tidak dapat dipindahkan ke consent lain' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "consent_tindakan_terkunci" BEFORE INSERT OR UPDATE OR DELETE ON "consent_tindakan" FOR EACH ROW EXECUTE FUNCTION "consent_tindakan_jaga"();
