# Hasil uji kinerja

Dataset: 10000 pasien, 50000 pemeriksaan, 37933 pembayaran. Jendela 1366×720.
Waktu dari navigasi sampai judul halaman tampil, median dari 3 percobaan setelah satu pemanasan. Target ±2000 ms.

| Halaman | Median (ms) | Maks (ms) | Status |
|---|---|---|---|
| Dashboard | 178 | 195 | Memenuhi |
| Daftar pasien | 171 | 171 | Memenuhi |
| Cari pasien (nama) | 178 | 193 | Memenuhi |
| Cari pasien (nomor RM) | 143 | 159 | Memenuhi |
| Detail pasien | 174 | 193 | Memenuhi |
| Rekam Medis | 188 | 272 | Memenuhi |
| Cari Rekam Medis | 189 | 201 | Memenuhi |
| Riwayat | 193 | 214 | Memenuhi |
| Cari Riwayat | 172 | 186 | Memenuhi |
| Detail riwayat | 159 | 165 | Memenuhi |
| Cari pasien sambil mengetik | 405 | 409 | Memenuhi |

Memori proses Electron (working set, tanpa PostgreSQL dan server Next): 1177 MB. Total uji 34 detik.
