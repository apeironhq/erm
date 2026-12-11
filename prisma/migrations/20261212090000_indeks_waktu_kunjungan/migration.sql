-- Indeks urutan waktu kunjungan untuk daftar Riwayat dan Rekam Medis (PERFORMANCE_AUDIT P2). Daftar itu memfilter
-- beberapa status sekaligus atau tanpa status lalu mengurutkan waktu_kunjungan DESC, sehingga indeks
-- [status, waktu_kunjungan] tidak terpakai dan seluruh tabel dibaca lalu diurutkan. Hanya menambah indeks; data tidak berubah.
CREATE INDEX "pemeriksaan_waktu_kunjungan_idx" ON "pemeriksaan"("waktu_kunjungan" DESC);
