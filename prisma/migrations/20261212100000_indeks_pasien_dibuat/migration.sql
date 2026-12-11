-- Indeks waktu pasien dibuat untuk grafik dan hitungan pasien baru di Dashboard dan Data Pasien (PERFORMANCE_AUDIT P3).
-- Query itu hanya membaca pasien 14–30 hari terakhir, tetapi tanpa indeks seluruh tabel pasien dibaca.
-- Hanya menambah indeks; data tidak berubah.
CREATE INDEX "pasien_created_at_idx" ON "pasien"("created_at");
