# BrinaDental ERM — Audit Kesiapan Rilis

| Informasi | Keterangan |
|---|---|
| Tanggal audit | 3 Desember 2026 |
| Versi yang diaudit | `main` @ `8b6ae35`, `package.json` 0.0.3. Rilis terbit terakhir `v0.0.3` (2 Desember 2026). Ada 18 commit sesudahnya yang belum dirilis, termasuk migrasi database `20261203090000_consent_tindakan` |
| Pertanyaan audit | Seberapa siap aplikasi dirilis, didistribusikan, diinstal, dan dipakai klien dalam praktik dokter gigi sehari-hari |
| Acuan | `PRD.md` (AC-01 sampai AC-28), `KEPUTUSAN.md`, `IMPLEMENTATION_PLAN.md`, `docs/GATE-PRODUKSI.md`, `docs/SATUSEHAT-KEBUTUHAN-DATA.md`, `APPLICATION_AUDIT.md`, `EXPORT_AUDIT.md` |
| Batasan | Hanya analisis. Tidak ada perubahan pada source code, database, konfigurasi, maupun berkas yang belum di-commit. Semua pengujian memakai data sintetis di folder data sementara; data pasien asli tidak disentuh |
| Perangkat uji | Windows 11 Home 10.0.26100, AMD Ryzen 7 7435HS, RAM 16 GB, SSD. Ruang kosong drive C: 2,5 GB saat audit |

## 1. Keputusan

**NO GO untuk distribusi kepada klien sebagai aplikasi rekam medis harian (v1.0.0).**

Perangkat lunaknya sendiri sudah matang. Semua uji otomatis lulus, alur dokter berjalan utuh, kinerja jauh di bawah target, dan eksplorasi kasus ekstrem hanya menemukan bug kecil. Yang menahan rilis adalah gate di luar kode yang oleh PRD sendiri dinyatakan wajib sebelum data pasien nyata dipakai:

1. Installer dan paket pembaruan belum ditandatangani, sehingga verifikasi penerbit pada pembaruan dimatikan (PRD §14.3).
2. Isi klinis belum divalidasi dokter: kamus odontogram, template dan metode bukti consent, field wajib finalisasi, dan ICD-10 resmi. UAT (AC-28) belum dilakukan.
3. Integrasi SATUSEHAT baru sandbox, belum pernah dikirim ke sandbox resmi, dan data klinis wajibnya belum ada di formulir (AC-27). PRD §15.1 menyatakan mode offline bukan pengecualian kewajiban ini.
4. Pembaruan dari installer resmi ke installer resmi berikutnya (AC-21 penuh) dan uninstall/instal ulang (AC-24) belum pernah diuji pada instalasi sungguhan.

**Yang boleh dilakukan sekarang:** memasang build uji di komputer praktik untuk UAT bersama dokter dengan pasien sintetis. Ini bukan distribusi produksi dan tidak boleh berisi data pasien nyata.

### Kesiapan per aspek

Persentase menunjukkan seberapa banyak kriteria PRD untuk aspek itu yang **sudah terbukti** dengan uji atau pemeriksaan di audit ini. Kriteria yang belum diuji tidak dihitung, walaupun kodenya mungkin sudah benar.

| Aspek | Kesiapan | Dasar penilaian |
|---|---|---|
| Kelengkapan fitur terhadap PRD | 85% | Enam kebutuhan inti klien dan semua fitur pendukung ada. Kurang: data klinis SATUSEHAT, pencatatan kunjungan susulan (R-12), panduan pengguna (R-13) |
| Fungsionalitas alur dokter | 85% | 83 skenario E2E, 11 skenario build terpasang, dan eksplorasi lulus. Belum disetujui dokter lewat UAT |
| Bug, crash, regresi | 90% | Tidak ada crash, galat halaman, atau respons 5xx selama eksplorasi. Empat bug kecil terverifikasi (R-05 sampai R-08) |
| Business logic dan integritas data | 85% | Versi, koreksi, consent bertaut kunci, audit berantai, dan migrasi teruji. Validasi tanggal bayar dan tanggal kontrol masih longgar |
| UI/UX dan tema terang/gelap | 85% | Tata letak di 4 ukuran layar dan tema gelap diuji E2E. Pembaca layar dan persetujuan dokter belum |
| Keamanan dan privasi | 70% | Isolasi Electron, CSP, bind 127.0.0.1, enkripsi backup, dan pembatasan login terbukti. Kurang: tanda tangan kode, keluar dari layar pasien tanpa autentikasi (R-09), repo publik (R-10) |
| Stabilitas, kinerja, sumber daya | 80% | Semua halaman ±150–400 ms pada 10.000 pasien. Memori Electron ±1,2 GB, belum diuji di perangkat RAM 4 GB (R-11) |
| Database lokal, backup, restore | 80% | Backup terenkripsi, restore lintas instalasi, pemulihan database mati, dan retensi teruji. Lokasi backup terpisah dan uji restore di perangkat praktik belum |
| Pembayaran, cetak, PDF, ekspor | 80% | Perhitungan, revisi beralasan, PDF, XLSX/CSV, dan laporan teruji. Printer fisik belum diuji. Tanggal bayar masa depan diterima (R-05) |
| Installer, auto update, distribusi | 50% | Alur pembaruan lulus 8/8 setelah versi uji disesuaikan, dan rilis GitHub berjalan. Kurang: tanda tangan kode, AC-21 penuh, AC-24, uji pembaruan di repo usang (R-04) |
| Integrasi SATUSEHAT | 25% | Konfigurasi, outbox, kirim ulang tanpa ganda, dan status teruji terhadap server FHIR tiruan. Belum ada uji sandbox resmi; data wajib belum ada |
| Kesiapan klinis, regulasi, dokumentasi, pemeliharaan | 30% | Semua gate di `docs/GATE-PRODUKSI.md` kecuali BitLocker di perangkat pengembang masih terbuka. Tidak ada panduan pengguna, README, atau lisensi |
| **Keseluruhan** | **71%** | Rata-rata tertimbang (1.200 / 17). Berbobot dua: kelengkapan fitur, alur dokter, business logic, keamanan, dan kesiapan klinis. Aspek lain berbobot satu. Angka ini mengukur kematangan, bukan izin rilis: satu gate yang terbuka sudah cukup untuk NO GO |

## 2. Metode dan bukti

Semua perintah dijalankan pada 3 Desember 2026 terhadap `8b6ae35`.

| Pemeriksaan | Hasil |
|---|---|
| `prettier --check`, `eslint .`, `tsc --noEmit` (Next dan Electron) | Lulus tanpa galat |
| `vitest run` (unit dan integrasi, database PostgreSQL nyata) | 34 berkas, 342 test lulus |
| `npm audit --omit=dev` | 0 kerentanan |
| CI GitHub untuk `8b6ae35` | Lulus (lint, format, typecheck, test, build, E2E) |
| `npm run test:e2e` (Playwright + Electron) | 83 skenario lulus, mencakup AC-03 sampai AC-19, AC-25, AC-26 |
| `npm run test:pkg` (build terpasang `release/win-unpacked`) | 11 skenario lulus. Build dibuat di folder sementara lalu disalin karena penyalinan langsung ke `release/` gagal EBUSY (R-15) |
| `npm run test:update` apa adanya | 6 dari 8 langkah gagal karena uji terkunci ke versi 0.0.1 → 0.0.2 (R-04) |
| Salinan uji pembaruan di scratchpad, versi 0.0.3 → 0.0.4, dengan rilis uji `release-uji/` | 8 dari 8 langkah lulus: rilis terdeteksi, catatan tampil, dapat ditunda, unduhan dengan progres, draf aktif memblokir, verifikasi paket, backup PRE_UPDATE, paket rusak ditolak, server tidak terjangkau tampil offline (AC-20, AC-22) |
| `npm run test:kinerja` | 10.000 pasien, 50.000 pemeriksaan, 38.150 pembayaran. Median semua halaman 145–211 ms, cari sambil mengetik 398 ms (target 2.000 ms) |
| `npm run test:e2e:offline` (AC-17) | 82 skenario lulus, lihat bagian 2.1 |
| Eksplorasi kasus ekstrem (skrip terpisah, Electron + build standalone) | Lihat bagian 2.2 |

Skrip dan tangkapan layar eksplorasi ada di folder scratchpad sesi, bukan bagian repo:
`C:\Users\mamay\AppData\Local\Temp\claude\3a9c0681809a6f87\9814bced-285d-4889-9000-f7ee45d54c8b\scratchpad\audit-rilis\`. Folder itu dapat terhapus saat pembersihan sistem; setiap temuan memuat langkah reproduksi agar dapat diulang.

### 2.1 Uji offline

`npm run test:e2e:offline` menjalankan seluruh skenario E2E dengan semua lalu lintas Chromium/Electron diarahkan ke proxy mati (`--proxy-server=http://127.0.0.1:9`). Hasil: **82 skenario lulus** (satu skenario yang memerlukan jaringan tidak dijalankan dalam mode ini), status bar menampilkan "Internet: Offline", dan semua fungsi klinis inti tetap berjalan: login, registrasi, pemeriksaan, consent, pembayaran, dokumen, backup, dan restore (AC-17).

### 2.2 Eksplorasi kasus ekstrem

| Skenario | Hasil | Penilaian |
|---|---|---|
| Waktu mulai aplikasi sampai layar setup | 9,3 detik (instalasi baru, termasuk membuat cluster PostgreSQL) | Wajar |
| Tanggal lahir 01/01/2099 | Ditolak: "Tanggal lahir tidak boleh di masa depan", tidak tersimpan | Benar |
| Nama 151 karakter | Ditolak: "Nama maksimal 150 karakter" | Benar |
| Nama dan alamat berisi `<img onerror>`, `<script>`, emoji, huruf beraksen | Tersimpan dan tampil sebagai teks di detail pasien dan pratinjau dokumen; tidak ada elemen tersisip dan tidak ada dialog JavaScript | Benar |
| Subjektif 5.000 karakter, teks berisi `<b>` dan tanda kutip | Tersimpan dan tampil sebagai teks | Benar |
| Tindakan jumlah 1000 dan gigi FDI 99 | Ditolak: "Nomor gigi FDI tidak valid" | Benar |
| Tanggal kontrol 01/01/2020 pada kunjungan 3 Desember 2026 | Tersimpan tanpa peringatan dan lolos finalisasi | Bug (R-06) |
| Tanggal bayar 31/12/2099 | Tersimpan dengan nomor `TRX-20991231-0001` | Bug (R-05) |
| Login salah 7 kali berturut-turut | Setelah percobaan ke-5 muncul "Terlalu banyak percobaan yang gagal. Coba lagi dalam 27 detik."; sandi benar pun ditolak selama jeda | Benar |
| Galat konsol, galat halaman, respons HTTP 5xx | Tidak ada | Benar |
| Memori setelah setup / setelah semua skenario | Electron 690 → 791 MB (5 proses), Node 174 → 206 MB (3 proses), PostgreSQL 291 → 183 MB | Lihat R-11 |

### 2.3 Yang tidak diuji

Tidak diuji dalam audit ini, sehingga tidak dihitung sebagai siap:

- Instalasi pada Windows bersih atau VM (AC-01), uninstall lalu instal ulang (AC-24), dan pembaruan dari installer resmi ke installer resmi berikutnya sampai aplikasi baru berjalan (AC-21 penuh). Ketiganya mengubah instalasi di komputer ini.
- Perangkat kelas Core i3 dengan RAM 4 GB, dan HDD.
- Printer termal atau A4 fisik.
- Pembaca layar (Narrator/NVDA).
- Pengiriman ke SATUSEHAT sandbox resmi (kredensial belum ada).
- Status BitLocker di perangkat praktik.
- Penilaian klinis oleh dokter (kamus kondisi, template consent, field wajib).

## 3. Release blocker

Butir ini harus selesai sebelum aplikasi dipakai dengan data pasien nyata. Sebagian besar bukan pekerjaan kode.

### R-01 · High · Installer dan pembaruan belum ditandatangani

- **Jenis:** Fitur belum lengkap (gate produksi).
- **Lokasi:** `.github/workflows/rilis.yml` baris 60–64, `electron-builder.yml` (`verifyUpdateCodeSignature: true`), rilis `v0.0.3` di GitHub.
- **Deskripsi:** Secret `WIN_CSC_LINK` belum ada. Workflow lalu membangun installer tanpa tanda tangan dan menambahkan `-c.win.verifyUpdateCodeSignature=false`.
- **Reproduksi:** Unduh `BrinaDental-Setup-0.0.3.exe` dari rilis → Properti → tidak ada tab Tanda Tangan Digital. Saat dijalankan, SmartScreen menampilkan "penerbit tidak dikenal".
- **Aktual:** Integritas pembaruan hanya bergantung pada HTTPS GitHub dan SHA-512 di `latest.yml`. Siapa pun yang mengendalikan repo rilis dapat menerbitkan paket yang diterima aplikasi.
- **Seharusnya:** PRD §14.3: paket produksi memiliki verifikasi keaslian penerbit; paket yang gagal diverifikasi tidak dipasang.
- **Akar penyebab:** Sertifikat code signing belum dibeli.
- **Dampak:** Risiko rantai pasok pada aplikasi yang menyimpan data medis. Dokter dilatih mengabaikan peringatan SmartScreen.
- **Rekomendasi:** Beli sertifikat OV/EV dan ikuti `docs/GATE-PRODUKSI.md` §1. Rilis v1.0.0 sebaiknya gagal di CI bila sertifikat tidak ada, bukan hanya memberi peringatan, agar build tanpa tanda tangan tidak terbit sebagai rilis produksi.

### R-02 · High · Validasi klinis dan UAT belum dilakukan

- **Jenis:** Fitur belum lengkap (gate produksi).
- **Lokasi:** `docs/GATE-PRODUKSI.md` tabel gate; `KEPUTUSAN.md` #10 dan #17 berstatus **[menunggu]**; banner "Template dan metode bukti menunggu validasi SOP" di tab consent dan layar pasien (`src/components/consent/layar-pasien.tsx`).
- **Deskripsi:** Kamus kondisi odontogram dan simbolnya, template dan metode bukti consent, field wajib finalisasi, makna Status/Jenis pasien, dan ICD-10 resmi belum disetujui dokter. Lembar UAT (`docs/GATE-PRODUKSI.md` §5) masih kosong.
- **Aktual:** Aplikasi berjalan dengan kamus sintetis dan asumsi pengembang.
- **Seharusnya:** PRD §4.3 dan §19: asumsi tidak boleh dijadikan fakta klinis sebelum divalidasi; AC-28 mensyaratkan persetujuan dokter.
- **Dampak:** Catatan medis dapat memakai istilah atau kode yang tidak sesuai SOP praktik; consent mungkin tidak memenuhi syarat bukti.
- **Rekomendasi:** Jadwalkan satu sesi UAT dengan lembar §5. Hasilnya menentukan perubahan kecil yang masih perlu, sebelum v1.0.0 dibekukan.

### R-03 · High · SATUSEHAT belum terverifikasi dan data klinis wajib belum ada

- **Jenis:** Fitur belum lengkap.
- **Lokasi:** `src/server/satusehat/`, `docs/SATUSEHAT-KEBUTUHAN-DATA.md` § "Perlu konfirmasi dokter" dan § "Perlu verifikasi di sandbox".
- **Deskripsi:** Encounter, Condition, dan Procedure sudah dipetakan dan teruji terhadap server FHIR tiruan. Observation odontogram, golongan darah/kehamilan, OHIS, `dischargeDisposition`, dan Composition resume belum ada di formulir. Tidak pernah ada pengiriman ke sandbox resmi.
- **Aktual:** Aplikasi mengunci lingkungan ke sandbox. Status per pemeriksaan jujur.
- **Seharusnya:** PRD §15.1 dan AC-27: registrasi, kelengkapan data, sandbox, dan akses produksi diverifikasi sebelum penggunaan resmi.
- **Dampak:** Bila praktik wajib terintegrasi, penggunaan tanpa SATUSEHAT berisiko secara regulasi.
- **Rekomendasi:** Minta kredensial sandbox dari praktik, jalankan langkah verifikasi di dokumen tersebut, lalu putuskan bersama dokter isian klinis mana yang ditambah. Jangan menyatakan "terintegrasi" sebelum lolos.

### R-04 · High · Pembaruan dan pemasangan ulang belum diuji pada instalasi sungguhan; uji pembaruan di repo usang

- **Jenis:** Bug terverifikasi (uji) dan fitur belum terbukti.
- **Lokasi:** `tests/e2e/pembaruan.mjs` baris 98, 116, 125, 130, 147 (versi 0.0.1 dan 0.0.2 ditulis tetap); `.github/workflows/` tidak menjalankan `test:update`.
- **Deskripsi:** Uji pembaruan mengharapkan aplikasi terpasang berversi 0.0.1 dan rilis baru 0.0.2. Sejak versi naik ke 0.0.3, uji ini tidak dapat lulus dan tidak dijalankan CI, sehingga regresi pada alur pembaruan tidak akan terdeteksi.
- **Reproduksi:** `npm run test:update` → "GAGAL pembaruan: setup instalasi versi 0.0.1: versi 0.0.3" dan 5 langkah berikutnya gagal.
- **Bukti tambahan:** Salinan uji dengan versi 0.0.3 → 0.0.4 dan rilis uji baru lulus 8/8. Jadi **kode pembaruan saat ini benar**; yang rusak adalah ujinya.
- **Belum terbukti:** AC-21 penuh (installer resmi lama → pembaruan → aplikasi baru berjalan dengan data utuh) dan AC-24 (uninstall + instal ulang mempertahankan data). Keduanya baru diuji di tingkat database (`tests/integration/migrasi.test.ts`).
- **Dampak:** Pembaruan pertama ke klien membawa migrasi database (`20261203090000_consent_tindakan`). Bila gagal di lapangan, pemulihan bergantung pada prosedur yang belum pernah dijalankan dengan installer sungguhan.
- **Rekomendasi:** Ambil versi lama dan baru dari `package.json` dan argumen, bukan teks tetap; jalankan uji ini di workflow rilis. Sebelum v1.0.0, uji AC-21 dan AC-24 di VM Windows 11 bersih dengan installer bertanda tangan.
- **Status (3 Desember 2026):** Bagian uji **sudah diperbaiki**, lihat bagian 8. Bagian AC-21 penuh dan AC-24 **masih terbuka** dan tetap menjadi release blocker.

## 4. Temuan terverifikasi

### R-05 · Medium · Tanggal bayar di masa depan diterima

- **Jenis:** Bug terverifikasi.
- **Lokasi:** `src/lib/schemas/pembayaran.ts` (`tanggalBayar: z.string().refine(isTanggalValid)`), `src/server/pembayaran/service.ts` `susunTagihan` (tidak ada pemeriksaan rentang), `src/components/rekam-medis/panel-pembayaran.tsx:1358`.
- **Reproduksi:** Finalisasi pemeriksaan → tab Tindakan → Buat tagihan → isi tarif, Tunai, uang diterima → Tanggal bayar `31/12/2099` → Simpan pembayaran.
- **Aktual:** Tersimpan dengan `tanggal_bayar = 2099-12-31` dan nomor `TRX-20991231-0001`. Tidak ada peringatan.
- **Seharusnya:** Tanggal bayar tidak boleh setelah hari ini (zona praktik), dan sebaiknya tidak jauh sebelum tanggal kunjungan tanpa konfirmasi.
- **Akar penyebab:** Validasi hanya memeriksa format tanggal. Berbeda dengan tanggal lahir yang sudah dijaga di `pastikanTanggalLahir`.
- **Dampak:** Salah ketik tahun membuat pembayaran hilang dari "Pembayaran hari ini", rekap periode, dan laporan, serta memakai nomor transaksi bertanggal salah pada kuitansi. PRD §10.10: validasi mencegah input tidak masuk akal.
- **Rekomendasi:** Tolak tanggal setelah hari ini di server (sumber kebenaran) dan beri batas `max` di input. Perubahan kecil dan murah dibanding merapikan laporan yang sudah tercetak.
- **Status (3 Desember 2026):** **Diperbaiki**, lihat bagian 8.

### R-06 · Low · Tanggal kontrol sebelum tanggal kunjungan diterima dan lolos finalisasi

- **Jenis:** Bug terverifikasi.
- **Lokasi:** `src/lib/schemas/pemeriksaan.ts` `tindakLanjutSchema.tanggalKontrol`, `src/components/rekam-medis/tab-tindak-lanjut.tsx:60`.
- **Reproduksi:** Pemeriksaan baru → Tindak Lanjut → instruksi "Kontrol" → Tanggal kontrol `01/01/2020` → Simpan draf → Finalisasi.
- **Aktual:** Tersimpan `2020-01-01`, tanpa peringatan, dan finalisasi lolos.
- **Seharusnya:** Tanggal kontrol tidak lebih awal dari tanggal kunjungan, atau minimal ada peringatan.
- **Dampak:** Salah ketik tahun menghasilkan jadwal kontrol yang tidak pernah muncul sebagai kontrol mendatang, dan tercetak di dokumen final.
- **Rekomendasi:** Validasi di skema server terhadap tanggal kunjungan; tampilkan pesan di bawah isian.

### R-07 · Low · Nama berkas dokumen memakai tanggal UTC

- **Jenis:** Bug terverifikasi lewat analisis kode dan perhitungan.
- **Lokasi:** `src/server/dokumen.ts:225` (`new Date().toISOString().slice(0, 10)`) dan `:255` (`p.waktuKunjungan.toISOString().slice(0, 10)`).
- **Reproduksi:** Kunjungan pukul 06:30 WIB atau 08:30 WIT pada 3 Desember 2026 → pratinjau dokumen → nama berkas berakhiran `_2026-12-02.pdf`.
- **Aktual:** Tanggal di nama berkas mundur sehari untuk kunjungan sebelum 07:00 WIB, 08:00 WITA, atau 09:00 WIT.
- **Seharusnya:** Memakai zona praktik, seperti fungsi `tanggalKey(…, zona)` yang sudah dipakai di modul ekspor.
- **Dampak:** Berkas PDF tersimpan dengan tanggal yang tidak cocok dengan isi dokumen; membingungkan saat mencari arsip.
- **Rekomendasi:** Ganti dengan `tanggalKey(waktu, zona)`.

### R-08 · Low · Total tagihan kehilangan presisi pada nilai ekstrem

- **Jenis:** Bug terverifikasi lewat perhitungan; tidak realistis dalam praktik.
- **Lokasi:** `src/lib/tagihan.ts` `hitungTagihan` (penjumlahan `number`), `src/lib/schemas/pembayaran.ts` (`NOMINAL_MAKS` per tarif, `ITEM_MAKS = 100`, jumlah maks 999).
- **Reproduksi:** 100 rincian × jumlah 999 × tarif Rp999.999.999.999 → subtotal `99899999999900240` (seharusnya `99899999999900100`).
- **Akar penyebab:** Batas dikenakan per tarif, bukan pada subtotal, sehingga subtotal dapat melampaui `Number.MAX_SAFE_INTEGER`.
- **Rekomendasi:** Tolak subtotal di atas `NOMINAL_MAKS`. Prioritas rendah.

### R-09 · Medium · Layar pasien kembali ke sesi dokter tanpa autentikasi

- **Jenis:** Masalah keamanan/privasi dari keputusan produk (commit `9f61a31`).
- **Lokasi:** `src/components/consent/layar-pasien.tsx:105` dan `:167`, `src/app/(layar)/layar-pasien/actions.ts` `aksiKembaliKeDokter`. E2E `keluarLayarPasien` di `tests/e2e/run.mjs` menegaskan tidak ada kata sandi.
- **Reproduksi:** Tampilkan consent ke pasien → pasien menekan "Kembalikan ke dokter" (sebelum atau sesudah memutuskan) → kembali ke workspace rekam medis dengan sesi dokter aktif.
- **Aktual:** Siapa pun yang memegang perangkat dalam mode layar pasien dapat keluar ke sesi dokter dan membuka seluruh data pasien lain.
- **Seharusnya:** Tujuan mode kiosk adalah membatasi pasien pada layar persetujuan. PRD §15: seluruh data medis terlindungi autentikasi.
- **Akar penyebab:** Permintaan kata sandi ulang dihapus atas permintaan pengguna untuk mengurangi gesekan.
- **Dampak:** Risiko nyata bila perangkat diserahkan ke pasien atau wali tanpa diawasi.
- **Rekomendasi:** Pertahankan kemudahan, tetapi minta faktor ringan saat keluar, misalnya PIN 4–6 digit dokter atau kata sandi hanya bila layar pasien terbuka lebih dari beberapa menit. Bila praktik menerima risiko ini, catat sebagai keputusan di `KEPUTUSAN.md` beserta syarat perangkat selalu diawasi.

### R-10 · Medium · Repo source publik dan tanpa lisensi

- **Jenis:** Ketidaksesuaian dengan PRD.
- **Lokasi:** `gh repo view` → `apeironhq/erm`, `visibility: PUBLIC`; tidak ada `LICENSE` atau `README` di akar repo.
- **Deskripsi:** PRD §14.2 mengusulkan repo source privat dan repo rilis terpisah. Saat ini source, tangkapan layar uji, dan rilis berada di satu repo publik. Pemindaian berkas yang dilacak tidak menemukan kredensial, kunci privat, atau data pasien; semua bukti di `tests/evidence` berisi data sintetis.
- **Dampak:** Kode dan rincian keamanan (alur autentikasi, format backup) terbuka untuk umum. Tanpa lisensi, status hukum penggunaan ulang tidak jelas bagi pemilik produk.
- **Rekomendasi:** Putuskan bersama pemilik produk: jadikan repo source privat dan terbitkan rilis dari repo publik terpisah (workflow sudah mendukung `RELEASES_OWNER`/`RELEASES_REPO`), atau tetap publik dengan lisensi yang jelas.

### R-11 · Medium · Pemakaian memori tinggi untuk target RAM 4 GB

- **Jenis:** Potensi masalah kinerja, terukur di perangkat 16 GB.
- **Lokasi:** Hasil `npm run test:kinerja` dan eksplorasi.
- **Data:** Proses Electron (5 proses) 690–791 MB pada data kecil dan ±1.187 MB setelah menelusuri 10.000 pasien. Ditambah server Node ±200 MB dan PostgreSQL ±180–290 MB, total ±1,1–1,7 GB.
- **Dampak:** Pada perangkat RAM 4 GB dengan Windows 11 (±2–2,5 GB untuk sistem), sisa memori sempit; aplikasi dapat melambat karena paging. PRD §16.1 sudah melarang menjanjikan 4 GB sebelum diuji.
- **Rekomendasi:** Uji di perangkat sekelas target. Bila perlu, batasi cache renderer dan pastikan model 3D dashboard dilepas saat berpindah halaman. Tetapkan spesifikasi minimum resmi 8 GB sampai terbukti.

### R-12 · Medium · Waktu kunjungan tidak dapat diatur (pencatatan susulan)

- **Jenis:** Fitur belum lengkap / tidak sesuai kebutuhan pengguna.
- **Lokasi:** `src/server/pemeriksaan/service.ts` `buatPemeriksaan` (waktu kunjungan selalu saat dibuat); tidak ada aksi yang mengubah `waktuKunjungan`.
- **Deskripsi:** Bila dokter mencatat pasien yang diperiksa sebelumnya (listrik padam, komputer bermasalah, atau mengisi dari catatan kertas), waktu kunjungan tercatat sebagai waktu input.
- **Dampak:** Rekap harian, laporan periode, urutan riwayat, dan SATUSEHAT (`Encounter.period`) memakai waktu yang salah. PRD §10.2 mensyaratkan waktu pelayanan yang dapat ditelusuri.
- **Rekomendasi:** Tambahkan isian "Waktu kunjungan" yang dapat diubah selama draf, dengan batas tidak di masa depan dan tercatat di audit. Konfirmasi kebutuhan ini saat UAT.

### R-13 · Medium · Tidak ada panduan pengguna

- **Jenis:** Kesiapan dokumentasi.
- **Lokasi:** Akar repo dan `docs/`. Yang ada: dokumen teknis, `docs/PEMULIHAN-PEMBARUAN.md`, dan `docs/GATE-PRODUKSI.md`.
- **Dampak:** Dokter dan petugas bantuan tidak punya rujukan untuk setup, backup ke drive lain, restore, kode pemulihan akun, dan penanganan galat database. Ini menambah beban dukungan dan risiko salah prosedur pada data medis.
- **Rekomendasi:** Satu panduan singkat berbahasa Indonesia, disusun dari skenario UAT, dan tautkan dari Pengaturan › Tentang.

### R-14 · Low · Berkas ekspor tidak terenkripsi

- **Jenis:** Risiko privasi yang disadari (desain).
- **Lokasi:** `src/server/ekspor/service.ts`, `src/app/(app)/ekspor-actions.ts`.
- **Deskripsi:** CSV dan XLSX berisi data pasien disimpan apa adanya ke lokasi pilihan pengguna. Mitigasi yang ada dan sudah diuji: konfirmasi untuk data sensitif lintas pasien, audit setiap ekspor, perlindungan injeksi rumus CSV (`src/lib/csv.ts:21`), dan draf tidak ikut.
- **Rekomendasi:** Tampilkan peringatan bila folder tujuan berada di drive yang dapat dilepas atau tersinkron cloud, dan masukkan aturan penyimpanan berkas ekspor ke SOP praktik.

### R-15 · Low (lingkungan) · Pembuatan installer lokal gagal EBUSY di folder `release/`

- **Jenis:** Masalah lingkungan pengembangan, bukan bug aplikasi.
- **Reproduksi:** `node scripts/dist-lokal.mjs` empat kali → setiap kali gagal pada berkas berbeda (`icon.ico`, `intagg--1.0--1.1.sql`, `utf8_and_uhc.dll`, `libpgtypes.dll`): "EBUSY: resource busy or locked, copyfile".
- **Akar penyebab yang paling mungkin:** Windows Defender memindai DLL baru di folder proyek. Real-time protection aktif; daftar pengecualian tidak dapat dibaca tanpa hak admin. Build yang sama ke folder sementara berhasil tanpa galat.
- **Dampak:** Hanya memperlambat pembuatan build lokal. Rilis resmi dibuat di CI.
- **Rekomendasi:** Tambahkan folder `release` ke pengecualian Defender, atau pindahkan proyek ke luar folder `Music`.

### R-16 · High (operasional) · Ruang kosong drive C: 2,5 GB di komputer pengembang

- **Jenis:** Kondisi operasional, lanjutan A-11.
- **Dampak:** Build, E2E, dan backup sementara di komputer ini mendekati batas. Aplikasi sudah memperingatkan di bawah 5 GB.
- **Rekomendasi:** Kosongkan ruang sebelum membuat rilis kandidat. Untuk perangkat praktik, pastikan ruang kosong minimal 30 GB sesuai rekomendasi PRD §16.1.

## 5. Potensi masalah dan gate yang belum dapat dibuktikan

| Kode | Tingkat | Potensi | Yang perlu dilakukan |
|---|---|---|---|
| P-01 | Medium | Printer termal 58/80 mm dan A4/A5 fisik belum diuji; hanya printer virtual | `docs/GATE-PRODUKSI.md` §3 di printer praktik |
| P-02 | Medium | BitLocker di perangkat praktik belum diketahui; tanpa itu database lokal tidak terenkripsi saat disk dicabut | Periksa butir dashboard di perangkat praktik |
| P-03 | Medium | Lokasi backup terpisah, jadwal, pemegang sandi backup, dan uji restore di perangkat praktik belum disepakati | Lengkapi checklist persiapan dan catat uji restore |
| P-04 | Low | Pembaca layar belum diuji; navigasi keyboard dan cincin fokus sudah lulus E2E | Uji dengan Narrator |
| P-05 | Low | Consent lama yang ambigu setelah migrasi B-01 tidak dihitung saat pengesahan koreksi | Sudah diberi keterangan di kartu consent; jelaskan di catatan rilis |

## 6. Yang sudah baik

Bagian ini didukung bukti uji, bukan klaim.

- **Integritas rekam medis:** draf → final → koreksi berversi → batal berjalan dengan alasan wajib, versi asli tetap, audit berantai dapat diverifikasi (E2E AC-14, AC-26).
- **Consent:** persetujuan, penolakan oleh wali, dan penarikan tercatat dengan bukti; consent kini bertaut ke tindakan lewat kunci, dan perubahan setelah persetujuan tidak dianggap disetujui (B-01).
- **Keamanan dasar:** `contextIsolation`, `sandbox`, `nodeIntegration: false`, navigasi dan jendela baru ditolak (`electron/main.ts:376–402`); PostgreSQL dan server hanya di 127.0.0.1 dengan scram-sha-256; CSP bernonce di 225 halaman; pembatasan login bertahap (5 gagal → jeda 30 detik, berlipat sampai 15 menit); kunci otomatis idle ditegakkan server; log bebas rahasia.
- **Data:** backup terenkripsi `.bdbak`, restore lintas instalasi dengan sandi backup, berkas rusak ditolak tanpa menyentuh data aktif, database mati pulih otomatis, isian terakhir tersimpan saat aplikasi dimatikan paksa.
- **Pembaruan:** tidak memaksa restart, draf aktif memblokir instalasi, paket diverifikasi SHA-512, backup PRE_UPDATE dibuat sebelum pemasangan, offline tampil jujur, permintaan versi tidak membawa data pasien.
- **Kinerja:** semua halaman utama ±150–400 ms dengan 10.000 pasien dan 50.000 kunjungan, jauh di bawah target 2 detik.
- **Kualitas rekayasa:** 342 test unit/integrasi terhadap PostgreSQL nyata, 83 skenario E2E, CI di setiap push, 0 kerentanan dependensi produksi.

## 7. Prioritas menuju v1.0.0

### Wajib sebelum rilis (release blocker)

| Urutan | Butir | Pelaksana | Perkiraan |
|---|---|---|---|
| 1 | Sertifikat code signing, rilis gagal tanpa tanda tangan (R-01) | Pemilik repo | Tergantung penerbit sertifikat |
| 2 | Sesi UAT dan validasi klinis: kamus odontogram, consent, field wajib, Status/Jenis, ICD-10 resmi (R-02) | Dokter + pengembang | 1–2 sesi |
| 3 | Verifikasi SATUSEHAT sandbox dan keputusan data klinis tambahan (R-03) | Praktik + pengembang | Setelah kredensial ada |
| 4 | Perbaiki uji pembaruan dan jalankan di workflow rilis; uji AC-21 penuh dan AC-24 di VM bersih (R-04) | Pengembang | 1 hari |

### Perbaikan wajib di kode sebelum rilis (kecil)

| Butir | Alasan |
|---|---|
| Tanggal bayar tidak boleh di masa depan (R-05) | Salah ketik merusak laporan dan kuitansi |
| Keputusan tertulis atau PIN untuk keluar dari layar pasien (R-09) | Satu-satunya jalur ke data medis tanpa autentikasi |
| Waktu kunjungan dapat diatur selama draf (R-12), bila dikonfirmasi saat UAT | Laporan dan SATUSEHAT bergantung pada waktu pelayanan yang benar |
| Panduan pengguna singkat (R-13) | Prosedur backup, restore, dan pemulihan akun harus dapat diikuti tanpa pengembang |
| Keputusan repo privat/publik dan lisensi (R-10) | Perlu diputuskan sebelum v1.0.0 dibagikan |

### Dapat dilakukan setelah rilis

R-06 (tanggal kontrol), R-07 (tanggal UTC di nama berkas), R-08 (batas subtotal), R-11 (optimasi memori, bila uji perangkat 4 GB menunjukkan masalah), R-14 (peringatan folder ekspor), P-04 (pembaca layar).

### Langkah operasional per perangkat praktik

Printer fisik (P-01), BitLocker (P-02), backup ke drive lain dan uji restore (P-03), ruang disk minimal 30 GB (R-16).

## 8. Status perbaikan (3 Desember 2026)

Perbaikan setelah audit, atas persetujuan pemilik produk. Temuan lain belum diubah.

| Temuan | Status | Perubahan dan bukti |
|---|---|---|
| R-04 (bagian uji) | Selesai | `tests/e2e/pembaruan.mjs` tidak lagi menulis versi tetap: versi terpasang dibaca dari `package.json`, versi baru dari `release-uji/latest.yml`, dan uji berhenti dengan pesan jelas bila rilis uji tidak lebih baru. `scripts/buat-rilis-uji.mjs` tanpa argumen membuat rilis satu patch di atas `package.json` (kini 0.0.4). `.github/workflows/rilis.yml` menjalankan `buat-rilis-uji` lalu `test:update` setelah uji build terpasang, sehingga rilis gagal bila alur pembaruan rusak. Bukti: `npm run test:update` lulus 8/8 (0.0.3 → 0.0.4) |
| R-04 (AC-21 penuh, AC-24) | Terbuka | Memerlukan VM Windows 11 bersih dan installer bertanda tangan |
| R-05 | Selesai | `src/server/pembayaran/service.ts` menolak tanggal bayar setelah hari ini di zona praktik ("Tanggal bayar tidak boleh di masa depan"), baik saat membuat maupun mengubah pembayaran, sebelum nomor transaksi dibuat. Pesan tampil di bawah isian Tanggal bayar. Test integrasi baru di `tests/integration/pengesahan.test.ts`: lusa dan 2099 ditolak tanpa entri dan tanpa nomor transaksi, tanggal lampau tetap diterima, perubahan ke 2099 ditolak dan data lama utuh. Bukti: vitest 34 berkas, 343 test lulus; E2E 83 skenario lulus setelah build ulang |

Keputusan di bagian 1 tidak berubah: perbaikan ini menutup satu bug dan celah uji, sedangkan release blocker R-01 sampai R-04 (AC-21/AC-24) masih terbuka.

