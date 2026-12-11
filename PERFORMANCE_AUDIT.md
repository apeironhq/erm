# Audit Performa BrinaDental ERM

Tanggal: 11 Desember 2026. Versi: 0.0.20 (commit 3c1e774 ditambah perbaikan fokus dialog pembaruan yang belum di-commit).
Tahap: pengukuran saja. Kode aplikasi tidak diubah untuk audit ini. Optimasi menunggu persetujuan.

## 1. Ringkasan

Sebagian besar interaksi sudah cepat di komputer pengujian. Navigasi menu 40–110 ms, pindah tab workspace sekitar 100 ms, popup 50 ms, dan klik odontogram 40 ms. Startup normal sekitar 3 detik sampai halaman login.

Ada satu masalah besar dan beberapa masalah yang muncul seiring bertambahnya data:

| # | Temuan | Dampak terukur | Prioritas |
|---|---|---|---|
| P1 | Model gigi 3D di dashboard terus digambar ulang selama belum disentuh | CPU 34–38% satu inti dan GPU 8–18% **saat aplikasi diam** di dashboard | Tinggi |
| P2 | Daftar riwayat dan pemeriksaan tidak punya indeks untuk urutan waktu kunjungan | Query daftar 36 ms → 0,02 ms dengan indeks (150.000 pemeriksaan). Waktu database halaman Riwayat 36 ms (10 ribu pasien) → 131 ms (30 ribu pasien) | Tinggi |
| P3 | Dashboard menjalankan 27 query per pembukaan, beberapa menghitung seluruh tabel | Waktu database dashboard 35 ms (10 ribu) → 111 ms (30 ribu), tumbuh linear | Sedang |
| P4 | Pustaka 3D (±2,1 MB JS) diurai saat dashboard dibuka, yaitu halaman pertama setelah login | Kerja skrip 182 ms saat membuka dashboard dari menu, dibanding 12–44 ms untuk menu lain | Sedang |
| P5 | Data yang sama dibaca berulang dalam satu permintaan (profil praktik, sesi, riwayat backup) | Profil praktik dibaca ±5 kali per halaman. Masing-masing 0,03 ms, total kecil | Rendah |
| P6 | Pemeriksaan kesehatan database membuka koneksi baru setiap 5 detik | CPU proses utama 0,2–1%, ±14 transaksi per 30 detik | Rendah |

Tidak ditemukan kebocoran memori pada 240 navigasi berturut-turut: heap JS renderer stabil di 6–21 MB. Pemakaian memori total sekitar 0,95 GB, masih jauh di bawah syarat RAM 8 GB.

## 2. Lingkungan dan metode

- **Perangkat uji:** AMD Ryzen 7 7435HS (16 thread), RAM 16 GB, NVIDIA RTX 4060 Laptop, monitor 144 Hz, Windows 11. Perangkat ini jauh lebih kuat dari komputer klinik pada umumnya. Karena itu sebagian pengukuran diulang dengan CPU renderer diperlambat 4× (CDP `Emulation.setCPUThrottlingRate`) sebagai perkiraan komputer kelas bawah. GPU terintegrasi dan HDD tidak dapat ditiru.
- **Build:** server Next.js produksi (`next build`, mode standalone) dan main process hasil `build:electron`. Startup diukur pada aplikasi terpasang hasil `electron-builder --dir` dari kode yang sama.
- **Data:** folder data sementara, bukan data Anda. Setup dilakukan lewat antarmuka, lalu diisi data sintetis lewat SQL dengan pola yang sama seperti `tests/e2e/kinerja.mjs`: 10.000 pasien dan 50.001 pemeriksaan, lalu 30.000 pasien dan 150.001 pemeriksaan. Tidak ada data pasien asli.
- **Alat ukur:** Playwright untuk Electron; CDP `Performance.getMetrics`, `HeapProfiler`, dan `Runtime.getHeapUsage`; `pg_stat_statements` dan `EXPLAIN (ANALYZE, BUFFERS)`, hanya di instance PostgreSQL uji; serta pohon proses Windows untuk CPU dan memori. Skripnya ada di luar repo dan tidak ikut di-commit.
- **Pengulangan:** setiap angka adalah median dari 3 percobaan setelah 1 pemanasan, kecuali bila disebut lain.

## 3. Hasil pengukuran

### 3.1 Startup, setup, dan login (aplikasi terpasang)

| Skenario | Jendela muncul | Halaman login siap | Rincian dari log aplikasi |
|---|---|---|---|
| Pembukaan pertama (membuat database) | 605 ms | 13,5 s | database 10,4 s, migrasi 0,9 s, server 1,1 s, halaman 0,5 s. Pemanasan berkas 8,4 s berjalan paralel dengan pembuatan database |
| Pembukaan berikutnya (3×) | 278–284 ms | 2,9–3,1 s | database 0,76–0,85 s, migrasi 0,23–0,25 s, pemanasan 0,37 s, server 1,05–1,19 s, halaman 0,41–0,48 s |

- Setup: membuat akun dan kunci 58–65 ms; "Selesaikan setup" sampai dashboard 1,6 s.
- Login, dari klik Masuk sampai dashboard: 739–867 ms. Sekitar 256 ms di antaranya adalah hashing kata sandi scrypt (N=2¹⁷) yang sengaja dibuat berat untuk keamanan. Bagian ini tidak akan dikurangi.
- Dari klik ikon sampai dashboard tampil, termasuk mengetik login secara otomatis: 3,7–3,8 s.
- Menutup aplikasi: 0,38 s, atau 1,6 s pada pembukaan pertama.

Pemanasan 8,4 s pada pembukaan pertama terjadi karena antivirus memindai 2.204 berkas server yang baru dipasang. Fitur pemanasan paralel yang sudah ada memang dibuat untuk kasus ini.

### 3.2 Membuka halaman (navigasi penuh)

Waktu dari navigasi sampai judul halaman tampil, beserta jumlah query dan total waktu database per pembukaan.

| Halaman | Kosong | 10 ribu pasien | 30 ribu pasien | Query | DB 10 ribu → 30 ribu |
|---|---|---|---|---|---|
| Dashboard | 149 ms | 140 ms | 203 ms | 27 | 35 → 111 ms |
| Daftar pasien | 137 ms | 170 ms | 191 ms | 14 | 18 → 51 ms |
| Cari pasien (nama) | – | 163 ms | 202 ms | 14 | 23 → 68 ms |
| Cari pasien (nomor RM) | – | 152 ms | 167 ms | 14 | 24 → 70 ms |
| Rekam Medis | 120 ms | 166 ms | 193 ms | 15 | 24 → 75 ms |
| Cari Rekam Medis | – | 131 ms | 176 ms | 15 | 19 → 56 ms |
| Riwayat | 144 ms | 171 ms | 230 ms | 14 | 36 → 131 ms |
| Cari Riwayat | – | 177 ms | 239 ms | 14 | 30 → 128 ms |
| Detail pasien | – | 149 ms | – | 22 | 0,5 ms |
| Detail riwayat | – | 142 ms | – | 28 | 0,8 ms |
| Rekam medis final (workspace) | – | 155 ms | – | 33 | 0,6 ms |
| Data Master | 140 ms | 118 ms | – | 10 | 2 ms |
| Pengaturan | 143 ms | 118 ms | – | 6 | 0,1 ms |

Semua halaman memenuhi target lama ±2 detik (`tests/e2e/kinerja.mjs`) dengan margin besar. Yang perlu diperhatikan adalah pertumbuhannya: waktu database halaman daftar naik sekitar 3× ketika data naik 3×.

### 3.3 Navigasi menu (klik sidebar, tanpa memuat ulang)

| Menu | CPU normal | CPU 4× lebih lambat | Query | Kerja skrip (normal) |
|---|---|---|---|---|
| Data Pasien | 94 ms | 696 ms (maks 1.171) | 8 | 44 ms |
| Rekam Medis | 90 ms | 842 ms | 9 | 40 ms |
| Riwayat Pemeriksaan | 107 ms | 839 ms | 8 | 32 ms |
| Data Master | 38 ms | 214 ms | 4 | 12 ms |
| Pengaturan | 46 ms | 309 ms | 0 | 12 ms |
| Dashboard | 80 ms | 434 ms | 21 | 182 ms |

Dataset 10 ribu pasien, median dari 3 putaran. Di CPU yang diperlambat, pindah menu ke halaman daftar mendekati 0,7–0,85 s. Sebagian dari angka itu diduga karena CPU sedang dipakai animasi 3D dashboard (P1) ketika navigasi dimulai dari dashboard.

### 3.4 Interaksi

| Interaksi | Waktu | Catatan |
|---|---|---|
| Cari pasien sambil mengetik nomor RM (9 karakter) sampai 1 hasil | 419 ms | Termasuk jeda 300 ms setelah ketikan terakhir yang disengaja; kerja nyata ±120 ms |
| Cari pasien sambil mengetik nama | ±460 ms (perkiraan) | Angka mentah 959 ms termasuk 500 ms tunggu jaringan sepi dari alat ukur; ±460 ms itu masih termasuk jeda 300 ms |
| Detail pasien: tab Riwayat Pemeriksaan | ±150 ms | Angka mentah 651 ms termasuk 500 ms tunggu jaringan sepi dari alat ukur |
| Mulai pemeriksaan sampai workspace tampil | 355 ms | 53 query (membuat kunjungan, versi, dan salinan data) |
| Pindah tab workspace (6 tab) | 90–105 ms | Tanpa query |
| Buka popup "Tulis diagnosis manual" | 49 ms (maks 97) | |
| Simpan diagnosis manual sampai tampil di daftar | 52 ms | |
| Mengetik di Subjektif sampai "Tersimpan pukul …" | 1,9 s | Jeda autosave 1,5 s disengaja agar tidak menyimpan setiap ketukan |
| Latensi per ketukan di Subjektif | ±6 ms | |
| Pratinjau dokumen rekam medis | 192 ms | 23 query, 0,7 ms DB |
| Odontogram: buka tab | 65 ms | |
| Odontogram: pilih dentisi sampai diagram tampil | 85 ms | |
| Odontogram: pindah ke diagram 2D | 522 ms | 258 ms kerja skrip (membangun SVG 32 gigi) |
| Odontogram: klik permukaan gigi (2D) | 38 ms (maks 44) | |
| Odontogram: pindah ke 3D sampai model tampil | 288 ms | |
| Odontogram 3D: diputar 3 detik | 144 fps (frame terlama 14 ms); CPU 4×: 133 fps (frame terlama 28 ms) | Tidak ada frame di atas 34 ms |
| Model 3D dashboard tampil | 569 ms | |
| IPC `window.brinadental.info()` | median 0,1 ms, p95 0,3 ms | 200 panggilan |

### 3.5 Memori

Diukur setelah login, di dashboard, dengan data 10 ribu pasien.

| Komponen | Working set | Private |
|---|---|---|
| Electron proses utama | 133 MB | 94 MB |
| Renderer (halaman) | 209 MB | 126 MB |
| Utility (server Next.js dan layanan jaringan) | 273 MB | 192 MB |
| GPU | 136 MB | 214 MB |
| **Electron total** | **751 MB** | **626 MB** |
| PostgreSQL (16 proses, aplikasi terpasang) | 248–253 MB | 65–66 MB |

Working set PostgreSQL sebagian besar adalah memori bersama yang terhitung di setiap proses, jadi angka private lebih mewakili. Total nyata sekitar 0,7–1,0 GB. Pada 30 ribu pasien, Electron naik menjadi ±1,36 GB working set setelah rangkaian uji yang panjang.

**Uji kebocoran:** 40 putaran × 6 menu (240 navigasi).
- Heap JS renderer setelah garbage collection: 6 → 14 → 15 → 21 → 16 MB. Stabil, tidak terus naik.
- Working set renderer: 350 → 381 → 391 → 407 → 410 MB. Kenaikan melambat.
- Server Next: 260 → 330 MB.

Tidak ada kebocoran yang jelas. Uji pemakaian panjang (misalnya 8 jam praktik) belum dilakukan.

### 3.6 CPU saat diam

Diukur 20–31 detik tanpa interaksi, dari pohon proses aplikasi uji, dalam persen satu inti.

| Keadaan | Total | Renderer | GPU | Proses utama |
|---|---|---|---|---|
| Dashboard (model 3D terlihat) | 34–38% | 12–28% | 10–18% | 0,2–3,5% |
| Dashboard, kanvas 3D disembunyikan lewat CSS | 33% | 25% | 8% | 0,2% |
| Dashboard, kanvas disembunyikan dan loop berhenti | 1,4% | 0,5% | 0,8% | 0,2% |
| Daftar pasien (tanpa 3D) | 2,6% | 0,3% | 1,0% | 1,1% |
| Jendela diminimalkan | 0,8% | 0,1% | 0% | 0,5% |

Di dashboard yang diam, halaman memanggil `requestAnimationFrame` 433 kali per detik, yaitu tiga loop yang masing-masing berjalan di 144 Hz, dan menjalankan skrip ±380 ms setiap 5 detik. Tidak ada animasi CSS yang berjalan.

### 3.7 Database

Query terberat selama uji pada 10 ribu pasien, diurutkan menurut total waktu:

| Query | Panggilan | Rata-rata | Total |
|---|---|---|---|
| Statistik pasien baru per hari (`seriPasienBaru`, dashboard) | 102 | 10,7 ms | 1.088 ms |
| Daftar pemeriksaan dengan filter dan urutan waktu (Riwayat/Rekam Medis) | 37 | 28,2 ms | 1.044 ms |
| Daftar pemeriksaan untuk dashboard | 41 | 13,5 ms | 554 ms |
| Daftar pemeriksaan lain | 37 | 14,8 ms | 549 ms |
| `COUNT` pasien beralergi aktif | 122 | 2,6 ms | 314 ms |
| `COUNT` pemeriksaan per status (`OFFSET`) | 41 | 7,5 ms | 306 ms |

Pada 30 ribu pasien, query daftar pemeriksaan rata-rata 86 ms (maks 148 ms) dan `COUNT` pemeriksaan 56 ms.

**`EXPLAIN ANALYZE` pada 30 ribu pasien dan 150 ribu pemeriksaan.** Indeks kandidat dibuat hanya di database uji.

| Query | Sekarang | Dengan indeks uji | Rencana sekarang |
|---|---|---|---|
| Riwayat (FINAL/BATAL), 25 terbaru | 36,3 ms | 0,02 ms | Seq Scan + Sort (top-N) |
| Riwayat semua status, 25 terbaru | 34,4 ms | 0,02 ms | Seq Scan + Sort |
| Cari riwayat berdasarkan nama pasien | 34,7 ms | 2,3 ms | Hash Join + Sort |
| Jumlah riwayat (`COUNT`) | 19,4 ms | 18,5 ms | Seq Scan, tidak terbantu indeks |
| Cari pasien berdasarkan nama | 15,9 ms | 15,7 ms | Seq Scan; indeks trigram tidak dipakai karena pencarian memakai `OR` di tiga kolom |
| Statistik pasien baru per hari | 27,3 ms | 27,6 ms | Seq Scan. Data uji tidak mewakili: semua pasien sintetis dibuat di hari yang sama |

Indeks uji yang dibuat: `pemeriksaan (waktu_kunjungan DESC)`, `pasien (created_at)`, dan `pasien USING gin (nama gin_trgm_ops)`.

Pembacaan berulang yang paling sering: `profil_praktik` 305 kali dan `sesi` 108 kali selama ±70 pembukaan halaman, masing-masing 0,03 ms. `SELECT 1` dari pemeriksaan kesehatan database 105 kali.

### 3.8 Ukuran bundel

- `.next/static/chunks`: 4,8 MB dalam 62 berkas. Tiga terbesar adalah three.js (1.161 KB dan 1.005 KB) dan pdf.js (459 KB). Ketiganya sudah dimuat terpisah: model 3D lewat `next/dynamic`, pdf.js lewat `import()` saat pratinjau dibuka.
- Model `public/model/gigi-lengkap.glb`: 1,18 MB.
- Server standalone: 42 MB, 2.204 berkas.

## 4. Analisis akar masalah dan rekomendasi

### P1 · Animasi model 3D di dashboard tidak pernah berhenti (Tinggi)

- **Lokasi:** `src/components/dashboard/gerak-model.ts:72`. Kondisi lanjut loop adalah `kIntro < 1 || bergerak || sisaDenyut > 0 || (!interaksi && !document.hidden)`.
- **Penyebab:** gerakan ayun pelan (`sway`) berjalan selama pengguna belum pernah menekan atau menggulir model. Setiap frame meminta render WebGL penuh mengikuti refresh rate monitor (144 Hz di perangkat uji). Loop tetap berjalan ketika kartu sudah tergulir keluar layar dan ketika jendela tidak aktif tetapi tidak diminimalkan. Kanvas memakai `frameloop="demand"`, tetapi loop ini memanggil `invalidate()` setiap frame sehingga efeknya sama dengan render terus-menerus.
- **Dampak:** 34–38% satu inti dan GPU terus bekerja selama dashboard terbuka, padahal dashboard adalah halaman awal yang sering dibiarkan terbuka. Di komputer klinik dengan GPU terintegrasi, dampaknya kemungkinan lebih besar: kipas berbunyi, baterai laptop cepat habis, dan interaksi lain ikut melambat.
- **Rekomendasi**, tanpa menghilangkan tampilan:
  1. Hentikan ayun setelah beberapa detik, atau jalankan dengan batas 30 fps.
  2. Hentikan loop ketika kartu tidak terlihat (`IntersectionObserver`) atau jendela tidak fokus (`blur`).
  3. Lanjutkan ketika terlihat atau fokus lagi.
- **Estimasi dampak:** CPU saat diam di dashboard turun dari ±35% menjadi ±2%, berdasarkan pengukuran dengan loop dihentikan (1,4%).

### P2 · Tidak ada indeks untuk urutan waktu kunjungan (Tinggi)

- **Lokasi:** `prisma/schema.prisma`, model `Pemeriksaan`. Indeks yang ada `[status, waktuKunjungan]` dan `[pasienId, waktuKunjungan]` tidak bisa melayani filter `status IN (...)` atau tanpa filter status yang diurutkan `waktu_kunjungan DESC`. Query di `src/server/riwayat.ts` dan `src/server/pemeriksaan/service.ts`.
- **Dampak:** PostgreSQL membaca dan mengurutkan seluruh tabel pemeriksaan setiap kali daftar Riwayat atau Rekam Medis dibuka atau dicari. Biayanya tumbuh linear: 28 ms pada 50 ribu pemeriksaan dan 86 ms pada 150 ribu.
- **Rekomendasi:** migrasi baru yang hanya menambah indeks `pemeriksaan (waktu_kunjungan DESC)`. Data dan logika tidak berubah.
- **Estimasi dampak:** query daftar 36 ms → 0,02 ms, pencarian 35 ms → 2,3 ms. Halaman Riwayat pada 30 ribu pasien diperkirakan turun dari 230 ms menjadi ±130 ms.
- `COUNT` total untuk paginasi (19 ms) tidak terbantu indeks ini. Bila perlu, angka total bisa dihitung terpisah atau ditampilkan sebagai perkiraan, tetapi itu mengubah tampilan dan sebaiknya diputuskan dulu.

### P3 · Dashboard menjalankan 27 query (Sedang)

- **Lokasi:** `src/server/dashboard.ts` dan `src/server/statistik.ts`.
- **Penyebab:** beberapa `COUNT` terpisah atas seluruh tabel pasien dan pemeriksaan (aktif, beralergi, per status), `COUNT` dengan `OFFSET`, dan seri harian.
- **Dampak:** waktu database 35 ms pada 10 ribu pasien dan 111 ms pada 30 ribu. Dashboard tampil setelah setiap login dan setiap kembali ke menu Dashboard.
- **Rekomendasi:**
  1. Gabungkan hitungan menjadi satu query (`count(*) FILTER (WHERE …)`).
  2. Pakai indeks P2 untuk daftar kunjungan hari ini.
  3. Tambahkan indeks `pasien (created_at)` untuk seri pasien baru. Manfaatnya di data nyata belum terbukti oleh data uji ini, jadi perlu diukur ulang.
- **Estimasi:** waktu database dashboard pada 30 ribu pasien 111 ms → ±30–40 ms.

### P4 · Pustaka 3D diurai saat dashboard dibuka (Sedang)

- Membuka dashboard dari menu menjalankan skrip 182 ms, sedangkan menu lain 12–44 ms. Model baru tampil 569 ms setelah halaman dibuka.
- **Rekomendasi:** muat model setelah halaman selesai tampil dan peramban luang (`requestIdleCallback`), atau hanya ketika kartu terlihat. Ruang kartu tetap disiapkan agar tata letak tidak bergeser.
- **Estimasi:** kerja skrip saat membuka dashboard turun ±150 ms. Model tetap tampil kurang dari 1 detik.

### P5 · Pembacaan berulang dalam satu permintaan (Rendah)

- `profil_praktik` dibaca sekitar 5 kali per halaman, ditambah `sesi` dan `backup_riwayat`. Total waktunya di bawah 1 ms per halaman.
- **Rekomendasi:** bungkus pembacaan profil dan sesi dengan `cache()` dari React agar dibaca sekali per permintaan.
- **Estimasi:** 5–10 query lebih sedikit per halaman. Penghematan waktunya kecil, jadi kerjakan bersamaan dengan P3.

### P6 · Pemeriksaan kesehatan database membuka koneksi baru setiap 5 detik (Rendah)

- **Lokasi:** `electron/main.ts`, fungsi `cekDatabase` dan `awasiDatabase`. Di Windows, setiap koneksi berarti PostgreSQL membuat proses baru dan melakukan autentikasi SCRAM.
- **Dampak terukur:** CPU proses utama 0,2–1%. Kecil.
- **Rekomendasi:** pakai satu koneksi tetap untuk `SELECT 1`, dan buka ulang hanya bila koneksi itu gagal. Logika pemulihan otomatis yang sudah diuji E2E tidak boleh berubah. Prioritas rendah.

### Yang tidak perlu dioptimasi sekarang

- **Startup ±3 s:** terbagi rata antara database (0,8 s), server Next (1,1 s), dan halaman (0,45 s), dan tidak ada satu bagian yang dominan. Pembukaan pertama 13,5 s didominasi pembuatan database dan pemindaian antivirus, yang hanya terjadi sekali.
- **Hashing kata sandi saat login (±256 ms):** disengaja untuk keamanan.
- **Jeda autosave 1,5 s dan jeda pencarian 300 ms:** disengaja dan wajar.
- **Odontogram 2D dan 3D:** cepat, 133–144 fps saat diputar walaupun CPU diperlambat 4×. Satu-satunya yang agak lambat adalah pindah ke diagram 2D (522 ms), bisa ditinjau setelah P1–P3.
- **IPC:** di bawah 1 ms.
- **Code splitting:** sudah diterapkan untuk three.js dan pdf.js.

## 5. Target performa yang realistis

| Ukuran | Sekarang (perangkat uji) | Target |
|---|---|---|
| CPU saat diam di dashboard | 34–38% satu inti | di bawah 3% |
| Halaman Riwayat, 30 ribu pasien | 230 ms (DB 131 ms) | di bawah 150 ms (DB di bawah 30 ms) |
| Dashboard, 30 ribu pasien | 203 ms (DB 111 ms) | di bawah 150 ms (DB di bawah 40 ms) |
| Pindah menu, CPU 4× lebih lambat | 210–840 ms | di bawah 500 ms |
| Startup berikutnya sampai login | ±3,0 s | tetap di bawah 3,5 s (tidak dikejar) |
| Interaksi (tab, popup, klik odontogram) | 40–105 ms | tetap di bawah 150 ms |
| Memori total | ±0,95 GB | tetap di bawah 1,5 GB |

## 6. Urutan implementasi yang diusulkan

1. **P1:** hentikan loop 3D saat diam atau tidak terlihat. Perubahan kecil di satu berkas, dampak terbesar.
2. **P2:** migrasi indeks `pemeriksaan (waktu_kunjungan DESC)`. Hanya menambah indeks, tanpa mengubah data.
3. **P3 dan P5:** gabungkan hitungan dashboard dan cache pembacaan profil per permintaan.
4. **P4:** tunda pemuatan model 3D dashboard.
5. **P6:** koneksi tetap untuk pemeriksaan kesehatan database.

Setelah implementasi, skrip ukur yang sama dijalankan ulang di build produksi untuk membandingkan sebelum dan sesudah. E2E penuh juga dijalankan untuk memastikan fungsi, keamanan, dan integritas data tidak berubah.

## 7. Batasan audit

- Diukur di perangkat yang jauh lebih kuat dari komputer klinik. Perlambatan CPU 4× hanya meniru renderer, tidak meniru GPU terintegrasi, HDD, atau RAM 8 GB. Angka sebenarnya di klinik sebaiknya diukur langsung di perangkat klinik.
- Antivirus pihak ketiga tidak diuji. Pembukaan pertama sudah menunjukkan dampak pemindaian berkas (8,4 s).
- Re-render React tidak diprofil per komponen. Build produksi tidak menyertakan profiler React, jadi yang diukur adalah total kerja skrip, layout, dan gaya per interaksi lewat CDP.
- Data sintetis berbeda dari data nyata. Contohnya, semua pasien dibuat di hari yang sama, sehingga manfaat indeks `pasien (created_at)` tidak terukur.
- Uji kebocoran memori berlangsung sekitar 3 menit (240 navigasi), bukan satu hari praktik penuh.

## 8. Hasil setelah implementasi P1 dan P2

Diukur ulang dengan build produksi dari kode yang sudah diubah, memakai perangkat, ukuran jendela (1366×722), dan skrip ukur yang sama. P3–P6 belum dikerjakan.

### P1 · Animasi model 3D dashboard (`src/components/dashboard/gerak-model.ts`)

Perubahan:
- Ayun saat diam hanya berjalan ketika kartu 3D terlihat di layar (`IntersectionObserver`), jendela aktif, dan ada aktivitas pengguna (gerak mouse atau tombol) dalam 12 detik terakhir. Setelah itu ayun mereda pelan lalu berhenti, dan model diam di posisi istirahatnya.
- Selama mengayun, frame dijadwalkan dengan timer ±30 fps, bukan `requestAnimationFrame` di setiap refresh monitor.
- Intro, sorotan gigi yang dipilih, dan memutar atau zoom model tetap berjalan penuh seperti sebelumnya. Pengaturan reduced motion tetap dihormati.

Temuan tambahan saat mengukur ulang: pada jendela 1366×722, kartu 3D berada di bawah lipatan layar. Jadi 34–38% CPU pada pengukuran awal habis untuk menggambar model yang bahkan tidak terlihat.

| Keadaan dashboard | Sebelum | Sesudah |
|---|---|---|
| Kartu 3D di bawah layar (belum digulir) | 34–38% satu inti, 433 rAF/dtk | 2,3–3,1% |
| Kartu 3D terlihat, ayun aktif (≤12 dtk setelah aktivitas) | 34–39%, 433 rAF/dtk | 24,6%, 73 rAF/dtk |
| Kartu 3D terlihat, >15 dtk tanpa aktivitas | 34–38% | 0,4–0,5%, 0 rAF/dtk |
| Ayun kembali setelah mouse digerakkan | – | ya (72 rAF/dtk) |
| Model masih bisa diputar setelah ayun berhenti | ya | ya (gambar kanvas berubah setelah diseret) |

Ayun aktif masih memakai sekitar 25% CPU. Angka ini bisa diturunkan lagi dengan frame rate ayun yang lebih rendah, tetapi gerakannya akan tampak patah-patah. Karena hanya berlangsung paling lama 12 detik setelah aktivitas, angka itu dibiarkan.

### P2 · Indeks waktu kunjungan (`prisma/migrations/20261212090000_indeks_waktu_kunjungan`)

Perubahan: `CREATE INDEX "pemeriksaan_waktu_kunjungan_idx" ON "pemeriksaan"("waktu_kunjungan" DESC)`, juga dicatat di `schema.prisma` sebagai `@@index([waktuKunjungan(sort: Desc)])`. Hanya menambah indeks; data, query, dan logika tidak berubah. `prisma migrate diff` antara database hasil migrasi dan skema: tidak ada selisih.

`EXPLAIN ANALYZE` pada 30 ribu pasien dan 150 ribu pemeriksaan:

| Query | Sebelum | Sesudah | Rencana sesudah |
|---|---|---|---|
| Riwayat (FINAL/BATAL), 25 terbaru | 36,3 ms | 0,024 ms | Index Scan `pemeriksaan_waktu_kunjungan_idx` |
| Riwayat semua status, 25 terbaru | 34,4 ms | 0,032 ms | Index Scan `pemeriksaan_waktu_kunjungan_idx` |

Halaman pada 30 ribu pasien, diukur di sesi aplikasi yang sama. Indeks dihapus sementara di database uji untuk kolom "tanpa indeks". Median dari 5 pembukaan.

| Halaman | Tanpa indeks: waktu / DB | Dengan indeks (2 putaran): waktu / DB |
|---|---|---|
| Riwayat | 249 ms / 129 ms | 200–233 ms / 44–55 ms |
| Cari Riwayat | 234 ms / 123 ms | 195–208 ms / 51–54 ms |
| Rekam Medis | 209 ms / 97 ms | 188–190 ms / 33–36 ms |
| Dashboard | 213 ms / 129 ms | 195–196 ms / 56–62 ms |
| Daftar pasien (pembanding, tidak terpengaruh) | 194 ms / 62 ms | 200–215 ms / 65–69 ms |

Waktu database halaman yang memakai daftar pemeriksaan turun 55–65%. Waktu tampil halaman turun 15–50 ms, karena sisanya adalah render server dan browser. Daftar pasien tidak memakai indeks ini, dan selisihnya masih dalam batas variasi pengukuran.

### Verifikasi fungsi

- Unit dan integrasi: 389/389 lulus. Percobaan pertama gagal 1 tes, tetapi kegagalan itu tidak muncul lagi saat diulang.
- E2E penuh (`npm run test:e2e`) pada build produksi: "Semua skenario lulus", termasuk skenario dashboard, odontogram, riwayat, keamanan CSP, dan aksesibilitas.
- Typecheck, ESLint, dan Prettier: bersih.

## 9. Hasil setelah implementasi P3–P6

Diukur dengan build produksi dari kode yang sudah diubah, memakai perangkat dan skrip ukur yang sama. Ukuran jendela disebut di tiap bagian.

### Koreksi atas temuan awal

- **P5 dilebih-lebihkan.** `profilPraktik()` ternyata sudah di-cache per permintaan dengan `cache()` dari React. Rincian query per halaman menunjukkan hanya 3 pembacaan `profil_praktik` per halaman, masing-masing kurang dari 0,03 ms. Angka 305 panggilan di §3.7 adalah total selama seluruh audit, bukan per halaman.
- **Waktu database pada 30 ribu pasien di §3.2 terlalu tinggi.** Data uji di audit awal baru saja dimasukkan dan belum di-`VACUUM`, sehingga PostgreSQL tidak bisa memakai index-only scan. Di aplikasi yang berjalan, autovacuum melakukan ini sendiri. Setelah `VACUUM ANALYZE`, waktu database Dashboard pada 30 ribu pasien hanya 10–18 ms, bukan 111 ms. Pertumbuhan linear yang disebut di P3 sebagian besar berasal dari kondisi data uji tersebut.

### P3 · Query Dashboard dan Data Pasien

Perubahan:
- `src/server/dashboard.ts`: jumlah pasien aktif dan pasien baru 30 hari digabung menjadi satu query (`count(*) FILTER`).
- `src/server/pasien/service.ts` (`statistikPasien`) dan `src/components/pasien/halaman-daftar.tsx`: lima hitungan kartu Data Pasien (aktif, total, ada alergi, alergi belum diketahui, baru bulan ini) digabung menjadi satu query dengan definisi yang sama.
- Migrasi `20261212100000_indeks_pasien_dibuat`: indeks `pasien(created_at)`. Hanya menambah indeks.

Rincian query per pembukaan halaman (10 ribu pasien, data dan metode sama dengan audit awal):

| Halaman | Sebelum: query / DB | Sesudah: query / DB |
|---|---|---|
| Dashboard | 29 / 21,7 ms | 26 / 17,8 ms |
| Daftar pasien | 15 / 15,5 ms | 10 / 13,1 ms |
| Riwayat (pembanding) | 16 / 15,7 ms | 14 / 16,1 ms |

Jumlah query juga mencakup `SELECT 1` dari pemeriksaan database proses utama bila kebetulan jatuh di jendela pengukuran, jadi selisih ±1 adalah variasi. Riwayat berkurang 1 karena P5.

Dengan 30 ribu pasien yang tanggal daftarnya tersebar 5 tahun (lebih mirip data nyata), setelah `VACUUM ANALYZE`, diukur di sesi yang sama dengan dan tanpa indeks `created_at`:

| Halaman | Tanpa indeks `created_at`: waktu / DB | Dengan indeks (2 putaran): waktu / DB |
|---|---|---|
| Dashboard | 181 ms / 17,9 ms | 168–191 ms / 9,8–14,5 ms |
| Daftar pasien | 153 ms / 10,5 ms | 153–158 ms / 6,4–6,5 ms |

Seri pasien baru 14 hari sekarang memakai Index Only Scan `pasien_created_at_idx` (1,5 ms). Waktu database turun 20–45%. Waktu tampil halaman tidak berubah secara berarti, karena database ternyata hanya sebagian kecil dari waktu tampil (lihat koreksi di atas).

### P4 · Model 3D dashboard dimuat ketika kartunya mendekati layar (`src/components/dashboard/kartu-model-gigi.tsx`)

Perubahan: selain menunggu halaman selesai dilukis, kode 3D dan konteks WebGL baru dibuat ketika kartu berada dalam 240 px dari layar (`IntersectionObserver`). Di tab Odontogram komponen yang sama tetap langsung dimuat karena kartunya terlihat. Langkah E2E "model 3D tampil" sekarang menggulir ke kartu dulu, seperti pengguna.

Jendela 1366×722 (kartu 3D berada di bawah lipatan layar), 10 ribu pasien, buka Dashboard dari menu:

| Ukuran | Sebelum | Sesudah |
|---|---|---|
| Kerja skrip saat membuka Dashboard | 182 ms | 80–100 ms |
| Konteks WebGL dibuat sebelum kartu terlihat | ya | tidak |
| Model tampil | 569 ms setelah dashboard dibuka | ±0,9 s setelah kartu digulir ke layar |

Pada jendela yang cukup tinggi (1366×1032), kartu langsung terlihat sehingga model dimuat seperti sebelumnya. Berkas model `.glb` tetap diunduh lebih awal dari server lokal; yang ditunda hanya pemrosesan kode dan WebGL.

Konsekuensinya, pada layar pendek pengguna yang menggulir ke kartu melihat "Memuat model 3D…" sekitar 0,9 detik.

### P5 · Pembacaan profil (`src/server/backup/service.ts`, `src/server/profil.ts`)

`statusBackup()` memakai `profilPraktik()` yang sudah di-cache, tidak lagi membaca `profil_praktik` sendiri. Hasilnya satu query kurang per halaman (±0,02 ms). Dampaknya dapat diabaikan, sesuai koreksi di atas. Pembacaan `idle_menit` di pengecekan sesi tidak diubah karena berada di jalur keamanan dan penghematannya hanya hitungan mikrodetik.

### P6 · Koneksi tetap untuk pemeriksaan database (`electron/main.ts`)

Perubahan: `awasiDatabase()` memakai satu koneksi tetap untuk `SELECT 1`. Koneksi dibuang begitu terjadi galat, sehingga pemeriksaan berikutnya mencoba koneksi baru dan batas gagal beruntun serta pemulihan otomatis tetap sama. Koneksi ditutup saat layanan dihentikan dan sebelum pemulihan. Pemulihan tetap memeriksa dengan koneksi baru.

| Ukuran (30 detik diam di Daftar pasien) | Sebelum | Sesudah |
|---|---|---|
| Koneksi baru ke PostgreSQL | 6 (satu setiap 5 detik, sesuai kode lama) | 0 |
| CPU proses utama | 0,2–1,1% | 0,6% |

Penghematan CPU tidak terlihat jelas di perangkat uji. Manfaat utamanya adalah tidak lagi membuat proses PostgreSQL baru setiap 5 detik. Skenario E2E database mati lalu pulih otomatis (AC-18) dan layar galat dengan "Coba lagi" tetap lulus.

### Verifikasi fungsi

- Unit dan integrasi: 389/389 lulus.
- E2E penuh (`npm run test:e2e`) pada build produksi: "Semua skenario lulus".
  - Percobaan pertama gagal di langkah model 3D yang baru disesuaikan: tes menggulir placeholder tepat saat React menggantinya.
  - Tes diubah agar menggulir wadah kartu yang tidak berubah, lalu seluruh E2E dijalankan ulang dan lulus.
- `prisma migrate diff` antara database hasil migrasi dan skema: tidak ada selisih.
- Typecheck, ESLint, dan Prettier: bersih.
