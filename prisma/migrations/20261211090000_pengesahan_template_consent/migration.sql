-- Pengesahan isi formulir consent oleh penanggung jawab klinik (F-02). Semua kolom boleh kosong: praktik yang
-- sudah berjalan mulai dari status "belum disahkan", sama seperti sebelumnya.
ALTER TABLE "profil_praktik"
  ADD COLUMN "consent_disahkan_oleh" TEXT,
  ADD COLUMN "consent_disahkan_at" TIMESTAMPTZ(6),
  ADD COLUMN "consent_disahkan_versi" TEXT;
