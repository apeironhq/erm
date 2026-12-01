-- Tagihan pembayaran: rincian tindakan dan biaya tambahan, potongan, metode, nomor transaksi.
-- Pembayaran lama tetap utuh: nominal dan tanggal tidak diubah, total dibiarkan NULL (tanpa rincian),
-- dan nomor transaksinya diisi dengan nomor kuitansi yang dulu tercetak.

CREATE TYPE "MetodeBayar" AS ENUM ('TUNAI', 'TRANSFER', 'QRIS', 'DEBIT', 'LAINNYA');

CREATE TYPE "JenisPotongan" AS ENUM ('NOMINAL', 'PERSEN');

CREATE TYPE "JenisItemBayar" AS ENUM ('TINDAKAN', 'OBAT', 'BAHAN', 'LAINNYA');

ALTER TABLE "pembayaran"
    ADD COLUMN "nomor_transaksi" TEXT,
    ADD COLUMN "metode" "MetodeBayar",
    ADD COLUMN "metode_keterangan" TEXT,
    ADD COLUMN "subtotal" BIGINT,
    ADD COLUMN "potongan_jenis" "JenisPotongan",
    ADD COLUMN "potongan_nilai" BIGINT,
    ADD COLUMN "potongan_alasan" TEXT,
    ADD COLUMN "potongan" BIGINT,
    ADD COLUMN "total" BIGINT,
    ADD COLUMN "uang_diterima" BIGINT;

ALTER TABLE "pembayaran" DISABLE TRIGGER "pembayaran_terjaga";

UPDATE "pembayaran" b
SET "nomor_transaksi" = 'KW-' || to_char(b."tanggal_bayar", 'YYYYMMDD') || '-'
    || upper(regexp_replace(ps."nomor_rm", '[^A-Za-z0-9]', '', 'g')) || '-'
    || lpad(p."nomor_kunjungan"::text, 2, '0')
    || CASE WHEN b."revisi" > 1 THEN '-R' || b."revisi" ELSE '' END
FROM "pemeriksaan" p
JOIN "pasien" ps ON ps."id" = p."pasien_id"
WHERE p."id" = b."pemeriksaan_id";

ALTER TABLE "pembayaran" ENABLE TRIGGER "pembayaran_terjaga";

ALTER TABLE "pembayaran" ALTER COLUMN "nomor_transaksi" SET NOT NULL;

CREATE UNIQUE INDEX "pembayaran_nomor_transaksi_key" ON "pembayaran"("nomor_transaksi");

ALTER TABLE "pembayaran_revisi"
    ADD COLUMN "rincian_sebelum" JSONB,
    ADD COLUMN "rincian_sesudah" JSONB;

CREATE TABLE "pembayaran_item" (
    "id" UUID NOT NULL,
    "pembayaran_id" UUID NOT NULL,
    "urutan" INTEGER NOT NULL,
    "jenis" "JenisItemBayar" NOT NULL,
    "master_tindakan_id" INTEGER,
    "nama" TEXT NOT NULL,
    "jumlah" INTEGER NOT NULL,
    "tarif" BIGINT NOT NULL,
    "tarif_master" BIGINT,
    "subtotal" BIGINT NOT NULL,

    CONSTRAINT "pembayaran_item_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pembayaran_item_pembayaran_id_urutan_key" ON "pembayaran_item"("pembayaran_id", "urutan");

ALTER TABLE "pembayaran_item" ADD CONSTRAINT "pembayaran_item_pembayaran_id_fkey" FOREIGN KEY ("pembayaran_id") REFERENCES "pembayaran"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "nomor_transaksi_harian" (
    "tanggal" DATE NOT NULL,
    "terakhir" INTEGER NOT NULL,

    CONSTRAINT "nomor_transaksi_harian_pkey" PRIMARY KEY ("tanggal")
);

ALTER TABLE "pembayaran" ADD CONSTRAINT "pembayaran_tagihan_valid" CHECK (
  ("total" IS NULL AND "subtotal" IS NULL AND "potongan" IS NULL AND "potongan_jenis" IS NULL)
  OR (
    "subtotal" BETWEEN 0 AND 999999999999
    AND "potongan" BETWEEN 0 AND "subtotal"
    AND "total" = "subtotal" - "potongan"
    AND "uang_diterima" BETWEEN 0 AND 999999999999
    AND "nominal" = LEAST("uang_diterima", "total")
    AND "metode" IS NOT NULL
  )
);
ALTER TABLE "pembayaran" ADD CONSTRAINT "pembayaran_potongan_valid" CHECK (
  "potongan_jenis" IS NULL
  OR ("potongan_jenis" = 'PERSEN' AND "potongan_nilai" BETWEEN 1 AND 100 AND length(btrim(coalesce("potongan_alasan", ''))) > 0)
  OR ("potongan_jenis" = 'NOMINAL' AND "potongan_nilai" >= 1 AND length(btrim(coalesce("potongan_alasan", ''))) > 0)
);
ALTER TABLE "pembayaran" ADD CONSTRAINT "pembayaran_nomor_isi" CHECK (length(btrim("nomor_transaksi")) > 0);

ALTER TABLE "pembayaran_item" ADD CONSTRAINT "pembayaran_item_valid" CHECK (
  "jumlah" BETWEEN 1 AND 999
  AND "urutan" >= 0
  AND "tarif" BETWEEN 0 AND 999999999999
  AND ("tarif_master" IS NULL OR "tarif_master" >= 0)
  AND "subtotal" = "jumlah" * "tarif"
  AND length(btrim("nama")) BETWEEN 1 AND 200
);

-- Rincian mengikuti aturan pembayaran induknya: setelah pemeriksaan final, perubahan rincian hanya boleh
-- dalam transaksi yang juga mencatat revisi beralasan, kecuali baris pembayaran induknya dibuat di transaksi yang sama
-- (xmin = transaksi berjalan; pembaruan baris induk setelah final sendiri sudah dijaga pembayaran_jaga).
CREATE FUNCTION "pembayaran_item_jaga"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  bid uuid;
  pid uuid;
  sekarang boolean;
  st "StatusPemeriksaan";
BEGIN
  IF TG_OP = 'DELETE' THEN bid := OLD."pembayaran_id"; ELSE bid := NEW."pembayaran_id"; END IF;
  SELECT b."pemeriksaan_id", b.xmin::text::bigint = pg_current_xact_id()::text::bigint % 4294967296
    INTO pid, sekarang FROM "pembayaran" b WHERE b."id" = bid;
  IF pid IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  SELECT "status" INTO st FROM "pemeriksaan" WHERE "id" = pid;
  IF st = 'BATAL' THEN
    RAISE EXCEPTION 'pembayaran pada kunjungan yang dibatalkan tidak dapat diubah' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF st = 'FINAL' AND NOT sekarang AND NOT EXISTS (
    SELECT 1 FROM "pembayaran_revisi" r WHERE r."pemeriksaan_id" = pid AND r."dibuat_at" = transaction_timestamp()
  ) THEN
    RAISE EXCEPTION 'perubahan pembayaran setelah finalisasi wajib disertai alasan' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "pembayaran_item_terjaga" BEFORE INSERT OR UPDATE OR DELETE ON "pembayaran_item" FOR EACH ROW EXECUTE FUNCTION "pembayaran_item_jaga"();
