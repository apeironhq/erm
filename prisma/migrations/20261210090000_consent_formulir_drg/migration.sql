-- Isian formulir persetujuan/penolakan tindakan kedokteran gigi. Semua kolom boleh kosong: consent lama tidak
-- berubah, dan sidik isinya tetap sama karena kolom baru hanya ikut dihitung bila terisi.
ALTER TABLE "consent"
  ADD COLUMN "diagnosis" TEXT,
  ADD COLUMN "tata_cara" TEXT,
  ADD COLUMN "risiko_tidak_dilakukan" TEXT,
  ADD COLUMN "prognosis" TEXT,
  ADD COLUMN "perkiraan_biaya" TEXT,
  ADD COLUMN "pemberi_tgl_lahir" DATE,
  ADD COLUMN "saksi_nama" TEXT;
