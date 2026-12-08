-- Diagnosis manual: dokter dapat menulis diagnosis yang tidak ada di daftar referensi.
-- Baris manual tidak punya sumber referensi (icd_sumber_id NULL); kodenya opsional.
-- Baris lama tidak berubah.
ALTER TABLE "diagnosis" ALTER COLUMN "icd_kode" DROP NOT NULL;
ALTER TABLE "diagnosis" ALTER COLUMN "icd_sumber_id" DROP NOT NULL;

-- Diagnosis dari referensi selalu membawa kode; nama selalu wajib.
ALTER TABLE "diagnosis" ADD CONSTRAINT "diagnosis_referensi_berkode" CHECK ("icd_sumber_id" IS NULL OR "icd_kode" IS NOT NULL);
ALTER TABLE "diagnosis" ADD CONSTRAINT "diagnosis_nama_terisi" CHECK (length(btrim("icd_nama")) > 0);
