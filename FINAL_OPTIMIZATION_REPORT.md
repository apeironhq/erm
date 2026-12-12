# Laporan Optimasi Akhir BrinaDental ERM

Tanggal: 12 Desember 2026. Basis: versi 0.0.21 (commit bd47f02) plus perubahan di laporan ini, yang belum di-commit.

## 1. Ringkasan

Keluhan: perpindahan menu Dashboard, Data Pasien, Rekam Medis, dan Pengaturan, serta beberapa tab dan tombol, terasa lambat.

Hasil pengukuran pada build produksi:

- Server bukan penyebabnya. Respons RSC selesai dalam 20–30 ms, TTFB ±10 ms, dan query database 1–4 ms per halaman pada 2.000 pasien dan 10.000 pemeriksaan.
- Halaman baru sudah tampil kurang dari 100 ms setelah klik. Namun tampilannya baru diam ±1 detik kemudian. Penyebabnya dua gerak dekoratif yang berjalan setiap kali halaman atau tab dibuka:
  - angka dashboard dihitung naik dari 0 selama 0,9 detik, dengan render ulang di setiap frame;
  - animasi masuk bertahap `.bertahap` (0,6 detik plus jeda hingga 490 ms per elemen) di hampir semua halaman dan tab.
  Selama itu isi belum bisa dibaca utuh, sehingga aplikasi terasa lambat walaupun datanya sudah ada.
- Ditemukan regresi dari optimasi P1. Setiap gerakan mouse di dashboard menyetel ulang jadwal frame model 3D, sehingga loop berjalan ±104 frame per detik, bukan 60.

Ketiganya sudah diperbaiki di sumbernya. Tidak ada animasi yang dipercepat atau disembunyikan di balik skeleton: gerak dekoratifnya dihapus, angka langsung tampil dengan nilai akhir, dan jadwal frame tidak lagi diganggu.

Waktu sampai tampilan stabil setelah klik menu turun dari 653–1.004 ms menjadi 39–88 ms. Dengan CPU diperlambat 4×, angkanya turun dari 825–1.223 ms menjadi 201–365 ms.

## 2. Metode

- **Build:** produksi. `npm run build:next` dan `npm run build:electron` dijalankan dengan Electron asli. Smoke test memakai `release/win-unpacked` yang dibangun ulang dari kode terkini.
- **Data:** sepenuhnya sintetis. Benchmark navigasi memakai 2.000 pasien dan 10.000 pemeriksaan (sudah VACUUM). Uji kinerja bawaan memakai 10.000 pasien, 50.000 pemeriksaan, dan 38.119 pembayaran.
- **Lingkungan:** setiap uji memakai direktori data dan instance PostgreSQL sementara yang dihapus setelah selesai. Data dan aplikasi terpasang milik pengguna tidak disentuh.
- **Mesin:** laptop pengembang dengan Windows 11 dan GPU RTX 4060, jendela 1366×720. Untuk meniru PC klinik yang lebih lemah, CPU diperlambat 4× lewat CDP `Emulation.setCPUThrottlingRate`.
- **Alat ukur:**
  - CDP `Performance.getMetrics` untuk waktu skrip, style, dan layout.
  - Event jaringan untuk RSC dan TTFB.
  - `pg_stat_statements` untuk jumlah dan durasi query per navigasi.
  - Profiler CPU V8.
  - Penghitung `requestAnimationFrame`.
  - `document.getAnimations()`.
  - CPU dan memori seluruh pohon proses Electron lewat `Win32_Process`.
- **Definisi:**
  - "Judul": waktu sampai judul halaman baru tampil.
  - "Stabil": waktu sampai tidak ada lagi animasi CSS atau perubahan DOM yang berjalan.
  - Nilai adalah median dari beberapa percobaan setelah satu pemanasan.

## 3. Temuan dan perbaikan

### T-1. Angka dashboard dihitung naik (akar penyebab, diperbaiki)

`AngkaBerjalan` adalah komponen klien. Ia menghitung dari 0 ke nilai akhir selama 900 ms dengan `setState` di setiap `requestAnimationFrame`. Akibatnya:

- empat KPI dirender ulang ±54 kali setiap kali Dashboard dibuka;
- angka yang belum final sempat tampil, sehingga dokter bisa membaca angka yang salah sekilas.

**Perbaikan:** komponen kini berjalan di server dan langsung menampilkan nilai akhir dengan format yang sama (`formatAngka` / `formatRupiah`).
- Tidak ada state dan tidak ada JavaScript klien.
- Atribut `data-nilai` dan `data-selesai` dipertahankan untuk pengujian.

Berkas: `src/components/dashboard/angka-berjalan.tsx`.

### T-2. Animasi masuk bertahap di setiap halaman dan tab (akar penyebab, diperbaiki)

Kelas `.bertahap` menganimasikan setiap anak elemen: 0,6 detik ditambah jeda 70 ms per urutan, hingga 490 ms. Kelas ini terpasang di:

- Dashboard, Pengaturan, dan detail riwayat;
- detail pasien;
- tab workspace Identitas, Anamnesis, Odontogram, dan Tindak Lanjut;
- komponen `Ringkasan`.

Halaman Riwayat, yang tidak memakai animasi ini, sudah stabil dalam 86 ms. Ini menegaskan bahwa animasi itulah pembedanya, bukan data.

**Perbaikan:**
- Kelas `bertahap` dan `muncul` dihapus dari halaman dan tab tersebut.
- Aturan `.bertahap` dihapus dari `globals.css`.
- `muncul` dipertahankan di dua tempat yang memberi umpan balik atas tindakan pengguna, yaitu onboarding dan panel gigi odontogram.

Berkas:
- `src/app/(app)/dashboard/page.tsx`
- `src/app/(app)/pengaturan/page.tsx`
- `src/app/(app)/riwayat/[id]/page.tsx`
- `src/components/pasien/halaman-detail.tsx`
- `src/components/rekam-medis/tab-anamnesis.tsx`
- `src/components/rekam-medis/tab-identitas.tsx`
- `src/components/rekam-medis/tab-odontogram.tsx`
- `src/components/rekam-medis/tab-tindak-lanjut.tsx`
- `src/components/ui/ringkasan.tsx`
- `src/app/globals.css`

### T-3. Regresi P1: gerakan mouse mempercepat loop model 3D (diperbaiki)

Optimasi P1 menurunkan model 3D dashboard ke 30 fps saat idle. Akan tetapi `aktif()`, yang dipanggil pada setiap `pointermove` di jendela, membatalkan jeda 30 fps dan langsung meminta frame baru. Selama mouse bergerak, loop berjalan ±104 rAF per detik dan CPU seluruh proses mencapai 34,9% dari satu inti.

**Perbaikan:** `aktif()` kini hanya memperpanjang masa ayun dan memulai loop yang sedang berhenti. Jadwal frame yang sedang berjalan tidak diganggu.
- Mouse bergerak di luar kanvas: kembali 60–61 rAF per detik.
- Di atas kanvas: tetap ±103 rAF per detik, karena tooltip gigi memang mengikuti kursor. Ini interaksi yang disengaja.

Berkas: `src/components/dashboard/gerak-model.ts`.

### T-4. Uji integrasi bergantung tanggal (bug pada tes, diperbaiki)

Saat regression test, `tests/integration/pemeriksaan.test.ts` gagal hari ini.
- Penyebab: tanggal kontrol ditulis tetap `2026-12-01`, sedangkan kunjungan dibuat "10 hari lalu", yaitu 2 Desember 2026. Validasi aplikasi benar menolak tanggal kontrol sebelum kunjungan, jadi aturan aplikasinya sendiri benar.
- Bom waktu yang sama ada di `tests/integration/pengesahan.test.ts`: tanggal tetap `2026-12-20` akan gagal mulai 21 Desember.

**Perbaikan:** kedua tes kini menghitung tanggal relatif terhadap hari ini memakai `tanggalKey` dan `ZONA_DEFAULT`. Tidak ada perubahan pada kode aplikasi. Tanggal tetap lain di tes sudah diperiksa: semuanya memakai waktu "sekarang" yang disuntikkan, atau tanggal lampau yang tetap valid.

### T-5. "Tambah pasien" di Data Pasien (diperbaiki setelah analisis, lihat ANALISIS_T5_T6.md)

Versi awal laporan ini menyebut akar penyebabnya struktur rute dan menyarankan intercepting route. Analisis lanjutan dengan prototipe yang diukur di build produksi mengoreksi kedua hal itu:
- Dari 141 ms saat membuka dialog, sekitar 90 ms adalah biaya merender formulir pasien sendiri. Rute terpisah `/pasien/baru` menambah ±45 ms saat buka dan ±40 ms saat tutup.
- Rute terpisah juga membuat pencarian dan filter daftar hilang saat dialog dibuka dan setelah Batal.
- Intercepting route lebih lambat daripada modal berbasis state React dan lebih rumit, sehingga tidak dipakai.

**Perbaikan (disetujui):** tombol "Tambah pasien" di halaman Data Pasien kini membuka formulir yang sama sebagai modal berbasis state React, tanpa berpindah halaman. Ini pola yang sama dengan dialog lain di aplikasi.
- Data awal formulir dimuat bersama daftar: 2 query kecil tambahan.
- Fokus kembali ke tombol setelah dialog ditutup.
- Rute `/pasien/baru` tidak diubah dan tetap dipakai dari Dashboard dan Rekam Medis › Pemeriksaan baru.
- Server action, validasi, konfirmasi perubahan belum disimpan, dan alur Simpan tidak berubah.

| CPU normal, median | Sebelum | Sesudah |
|---|---|---|
| Buka dari daftar terfilter | 141 ms | 100–103 ms |
| Batal kembali ke daftar | 78–81 ms | 39 ms |
| Request server saat buka/tutup | 1 + 1 | tidak ada |
| Pencarian dan filter setelah Batal | hilang | tetap |

Pada CPU 4×: buka 646–874 → 438–559 ms, dan Batal 427–484 → 148–198 ms.

Berkas:
- `src/components/pasien/tombol-tambah-pasien.tsx`
- `data-form-baru.ts`
- `judul-form.ts`
- `dialog-form-pasien.tsx` (properti opsional `onTutup`)
- `halaman-daftar.tsx`
- `src/app/(app)/pasien/baru/page.tsx` (memakai pemuat data yang sama)

"Ubah data" di detail pasien masih memakai rute `/pasien/[id]/ubah` (144 ms). Pola yang sama dapat diterapkan di sana bila disetujui.

### T-6. URL tertinggal saat navigasi sangat cepat (bukan bug aplikasi)

Dalam uji tanpa jeda antarklik (satu navigasi per ±17 ms), 3–9 dari 900–1.800 klik membuat isi halaman berganti sementara URL tertinggal ±10,6 detik.

Versi awal laporan ini menduga penyebabnya router Next. Investigasi lanjutan membuktikan penyebabnya **proteksi bawaan Chromium**:
- Chromium mengabaikan perubahan riwayat bila jumlahnya melebihi ±200 dalam 10 detik.
- Log konsol mencatat "Throttling navigation to prevent the browser from hanging".
- Next memanggil `pushState` tepat sekali per navigasi.
- Kondisi ini butuh ±20 perpindahan halaman per detik secara terus-menerus, mustahil dilakukan manusia.

Tidak ada perubahan kode, dan proteksi tersebut tidak boleh dimatikan.

### Diperiksa dan dipertahankan

- **`backdrop-filter: blur` pada panel:** uji A/B dengan CPU 4× tidak menunjukkan perbedaan waktu navigasi maupun scroll (p50 16,7 ms per frame pada keduanya). Dipertahankan. Belum diuji di GPU terintegrasi.
- **Layout paksa oleh `ScrollAndFocusHandler` Next:** ±42 ms per navigasi pada CPU 4×. Ini biaya layout halaman itu sendiri di dalam framework, bukan kode aplikasi.
- **CSS:** 75 KB dengan ±1.122 aturan. Wajar.
- **Polling:** status bar memanggil `/api/health` setiap 15 detik dan penjaga sesi berdetak setiap 15 detik. CPU saat diam tetap rendah (lihat §5).

## 4. Perbandingan sebelum dan sesudah

### 4.1 Waktu sampai tampilan stabil setelah klik menu (2.000 pasien)

CPU normal:

| Menu | Sebelum: judul / stabil | Sesudah: judul / stabil |
|---|---|---|
| Data Pasien | 75 / 994 ms | 60 / 62 ms |
| Rekam Medis | 81 / 998 ms | 70 / 73 ms |
| Riwayat Pemeriksaan | 83 / 86 ms | 86 / 88 ms |
| Data Master | 51 / 968 ms | 38 / 42 ms |
| Pengaturan | 53 / 653 ms | 36 / 39 ms |
| Dashboard | 83 / 1.004 ms | 63 / 67 ms |

CPU 4×, waktu sampai stabil:

| Menu | Sebelum | Sesudah |
|---|---|---|
| Data Pasien | 1.223 ms | 356 ms |
| Rekam Medis | 1.203 ms | 365 ms |
| Riwayat Pemeriksaan | 385 ms | 364 ms |
| Data Master | 1.089 ms | 218 ms |
| Pengaturan | 825 ms | 201 ms |
| Dashboard | 1.201 ms | 286 ms |

Riwayat Pemeriksaan tidak memakai animasi sejak awal, sehingga angkanya praktis sama. Ini berfungsi sebagai kontrol pembanding.

### 4.2 Biaya navigasi menu (render sampai judul, median)

| | Sebelum | Sesudah |
|---|---|---|
| CPU normal | 52–103 ms | 37–71 ms |
| CPU 4× | 247–581 ms (maks 919) | 213–390 ms (maks 435) |
| RSC server | 22–30 ms | 7–29 ms |
| Query per navigasi | 1–21, total DB 0–4 ms | sama |

Pada CPU 4×, sisa waktunya adalah skrip React/Next (58–113 ms) dan style recalc (88–130 ms) untuk merender halaman itu sendiri. Ini biaya render yang wajar dan tidak lagi diperpanjang animasi.

### 4.3 Tab dan tombol (sesudah, CPU normal)

| Aksi | Waktu |
|---|---|
| Tab Data Master (4 tab) | 26–30 ms |
| Tab detail pasien (3 tab) | 22–35 ms |
| Tab workspace rekam medis (6 tab) | 29–36 ms (CPU 4×: 129–162 ms) |
| Bagian Pengaturan (6 bagian) | 97–114 ms, termasuk jeda tunggu skrip |
| Buka detail pasien dari daftar | 86 ms |
| Tombol Tambah pasien | 165 ms (CPU 4×: 845 ms); setelah T-5: 100–103 ms |

### 4.4 Uji kinerja bawaan (`npm run test:kinerja`, 10.000 pasien / 50.000 pemeriksaan)

Waktu sampai judul tampil, median dari 3 percobaan. Target ≤2.000 ms. Semua memenuhi.

| Halaman | Median | Maks |
|---|---|---|
| Dashboard | 163 ms | 190 ms |
| Daftar pasien | 189 ms | 199 ms |
| Cari pasien (nama) | 189 ms | 193 ms |
| Cari pasien (nomor RM) | 143 ms | 147 ms |
| Detail pasien | 162 ms | 168 ms |
| Rekam Medis | 201 ms | 206 ms |
| Cari Rekam Medis | 155 ms | 171 ms |
| Riwayat | 185 ms | 227 ms |
| Cari Riwayat | 189 ms | 190 ms |
| Detail riwayat | 181 ms | 191 ms |
| Cari pasien sambil mengetik | 397 ms | 398 ms |

## 5. Pemakaian jangka panjang: memori dan CPU

**Kebocoran memori.** Aplikasi dijalankan tanpa Playwright, dengan port debug dan hanya `Runtime`/`HeapProfiler`. Navigasi dilakukan lewat klik menu sebanyak 1.500 kali (250 putaran × 6 menu), dengan GC paksa sebelum setiap pengukuran.

| Putaran | Memori privat renderer | Node DOM |
|---|---|---|
| 0 | 47 MB | 480 |
| 25 | 89 MB | 494 |
| 100 | 93 MB | 494 |
| 150 | 84 MB | 494 |
| 250 | 89 MB | 494 |

Kenaikan terjadi sekali di awal (pemanasan cache halaman), lalu datar. Heap JS tetap 10–11 MB dan jumlah event listener tetap. **Tidak ada kebocoran.**

Pengukuran awal lewat Playwright sempat menunjukkan renderer naik terus hingga 448 MB. Pada pengukuran tanpa Playwright kenaikan itu tidak muncul, jadi kenaikan tersebut berasal dari instrumentasi alat uji, bukan dari aplikasi.

**CPU saat diam** (persen satu inti, seluruh pohon proses Electron):

| Kondisi | CPU |
|---|---|
| Dashboard, model 3D terlihat, >15 detik tanpa aktivitas | 1,5% |
| Daftar pasien, dibuka langsung | 0,8% |
| Daftar pasien setelah dari Dashboard (model sudah dimuat) | 2,4% |
| Daftar pasien setelah 300 navigasi | 4,0% |

Pada ketiga kondisi daftar pasien tidak ada animasi CSS maupun `requestAnimationFrame` yang berjalan.

Satu pengukuran lain di daftar pasien mencatat 25,4%, yaitu sesaat setelah loop navigasi Playwright. Angka itu tidak muncul lagi pada tiga pengukuran ulang, jadi dianggap derau dari alat uji.

## 6. Regression testing (semua dijalankan ulang pada kode akhir)

| Uji | Cakupan | Hasil |
|---|---|---|
| `tsc` (aplikasi dan Electron) | tipe | Lulus |
| `npm run lint`, `npm run format:check` | gaya dan aturan | Lulus |
| `npm test` (Vitest) | unit dan integrasi dengan PostgreSQL nyata: pasien, pemeriksaan, pengesahan dan koreksi, odontogram, consent, pembayaran, dokumen, ekspor, backup dan retensi, audit, keamanan | 42 berkas, **389/389 lulus** |
| `npm run test:e2e` | 86 skenario di Electron produksi, lihat daftar di bawah | **Semua lulus** |
| `npm run test:e2e:offline` | 85 skenario tanpa jaringan | **Semua lulus** |
| `npm run test:kinerja` | 10.000 pasien, §4.4 | **Semua memenuhi target** |
| `npm run test:pkg` | 11 skenario pada build terpasang `win-unpacked` yang dibangun ulang dari kode akhir, lihat daftar di bawah | **Lulus** |

Skenario E2E mencakup:
- setup;
- kunci manual, kunci otomatis, dan kunci saat Windows dikunci;
- pasien beserta audit;
- odontogram AC-07 dan AC-08, plus navigasi keyboard;
- consent setuju, tolak, dan tarik, tanda tangan di layar pasien, serta formulir F-02;
- pembayaran: klik ganda, kembalian, dan perubahan setelah final AC-12;
- dokumen PDF dan cetak;
- ekspor;
- data master dan impor ICD-10;
- backup terenkripsi;
- restore berkas rusak ditolak, serta restore ke instalasi baru AC-19;
- database mati lalu pulih AC-18;
- verifikasi rantai audit AC-26;
- aksesibilitas F-19.

Smoke test build terpasang mencakup scrypt dan DPAPI, kunci dan masuk, pencarian `pg_trgm`, autosave, consent kiosk, pembayaran, backup terenkripsi, verifikasi audit, dan log bebas kata sandi.

Kesimpulan regresi:
- Tidak ada perubahan pada skema database, query, validasi, perhitungan pembayaran, atau logika klinis. Diff kode aplikasi hanya menyentuh tampilan (kelas animasi dan komponen angka) dan jadwal frame model 3D.
- Nilai KPI dashboard yang diuji E2E tetap cocok dengan data.
- Bukti E2E di `tests/evidence` dikembalikan ke versi yang ter-commit setelah pengujian.

## 7. Belum diuji atau di luar jangkauan lokal

- **Installer dan auto-update:** tidak dijalankan di mesin ini. `pembaruan.mjs` menulis ke cache updater yang dipakai aplikasi terpasang pengguna, sedangkan `instal-bersih.mjs` dan `tanda-tangan.mjs` khusus CI. Ketiganya diverifikasi oleh workflow CI "Uji instalasi bersih" dan "Uji tanda tangan" setelah rilis. Perubahan ini tidak menyentuh kode installer, updater, maupun proses utama Electron.
- **Perangkat keras klinik:** PC lemah dan GPU terintegrasi hanya disimulasikan dengan CPU 4×. Efek `backdrop-filter` di GPU terintegrasi belum terukur.
- **Pemakaian nyata berjam-jam:** uji kebocoran setara 1.500 navigasi dalam beberapa menit. Sesi kerja nyata sepanjang hari, dengan pola campuran input dan cetak, belum diuji.
- **Data klinik asli:** tidak digunakan, sesuai ketentuan. Semua angka berasal dari data sintetis.
- **"Ubah data" pasien:** masih memakai rute terpisah (lihat T-5).
- **Muat ulang (Ctrl+R):** semula dicatat sebagai risiko dari analisis T-5/T-6. Validasi akhir 13 Desember tidak dapat mereproduksinya: `win.removeMenu()` menghapus akselerator menu bawaan, sehingga Ctrl+R, F5, Alt+Kiri, dan DevTools tidak berpengaruh (lihat `FINAL_RELEASE_VALIDATION.md` V-04).

## 8. Penilaian ulang kesiapan rilis

**Siap dirilis sebagai pembaruan patch (0.0.22), dengan catatan.**

- Keluhan utama terselesaikan di akar penyebabnya: tampilan stabil turun dari ±1 detik menjadi di bawah 90 ms (CPU normal) dan di bawah 370 ms (CPU 4×).
- Regresi gerak model 3D dari optimasi sebelumnya sudah diperbaiki.
- Seluruh uji lokal yang relevan lulus pada kode akhir, termasuk build terpasang.
- Tidak ditemukan kebocoran memori maupun beban CPU saat diam.

Syarat sebelum dan sesudah rilis:
1. Workflow CI Rilis, Uji tanda tangan, dan Uji instalasi bersih (versi, non-admin, pembaruan, bersih) harus lulus untuk versi baru, karena installer dan auto-update tidak diuji lokal.
2. Disarankan uji singkat di satu PC klinik nyata. Ukur perpindahan menu dan buka-tutup dialog di perangkat dengan GPU terintegrasi.
3. ~~Opsional dan perlu persetujuan: konfirmasi atau penonaktifan Muat ulang (Ctrl+R) di build produksi.~~ Tidak diperlukan, lihat `FINAL_RELEASE_VALIDATION.md` V-04.
