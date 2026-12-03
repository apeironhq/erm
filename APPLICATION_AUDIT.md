# BrinaDental ERM — Audit Aplikasi

| Informasi | Keterangan |
|---|---|
| Tanggal audit | 2 Desember 2026 |
| Versi yang diaudit | `main` @ `61d20d0` + perubahan belum di-commit (8 berkas sumber), `package.json` 0.0.2 |
| Sudut pandang | Software engineer, UI/UX, QA, dan dokter gigi sebagai pengguna akhir |
| Acuan | `PRD.md`, `KEPUTUSAN.md`, `TECHNICAL_DESIGN.md`, `IMPLEMENTATION_PLAN.md`, `DESIGN_SYSTEM.md`, `docs/*` |
| Batasan | Tidak ada perubahan pada source code, database, maupun konfigurasi. Semua pengujian memakai data sintetis di folder data sementara. |

## 1. Ringkasan kesiapan

Aplikasi **berfungsi utuh untuk pengembangan dan uji dengan data sintetis**. Keenam kebutuhan klien sudah ada dan terhubung dalam satu workspace, begitu juga autosave, finalisasi, koreksi berversi, consent dengan layar pasien, tagihan, dokumen/PDF, backup terenkripsi, restore, audit berantai, pembaruan otomatis, dan SATUSEHAT sandbox. Seluruh 284 unit/integration test dan seluruh skenario E2E lulus.

Aplikasi **belum siap untuk data pasien nyata**. Sebagian besar gate produksi di `IMPLEMENTATION_PLAN.md` belum terpenuhi (validasi dokter, ICD-10 resmi, code signing, lokasi backup terpisah, SATUSEHAT, UAT). Ada juga dua temuan tingkat High yang perlu diperbaiki lebih dulu.

| Area | Status | Catatan singkat |
|---|---|---|
| Enam fitur inti rekam medis | Berfungsi, ada celah | Koreksi tidak bisa disahkan bila menambah tindakan yang memerlukan consent (A-02) |
| Alur draf → final → koreksi → batal | Berfungsi, ada celah | Draf consent yang tertinggal menimbulkan tombol yang gagal (A-03) |
| Data pasien dan riwayat | Siap uji | Angka ringkasan detail pasien tidak menjumlah (A-09) |
| Dashboard dan statistik | Perlu perbaikan | Definisi "Hari ini" dan total berbeda antarhalaman (A-04) |
| Data master | Perlu perbaikan | Importer diagnosis memasukkan kolom tambahan ke nama (A-05) |
| Keamanan dan privasi | Baik, ada catatan | Belum ada Content-Security-Policy (A-06) |
| Backup dan restore | Berfungsi, gate terbuka | Lokasi backup terpisah belum diminta saat setup (A-08) |
| Installer dan pembaruan | **Risiko tinggi** | Installer buatan lokal tidak membawa sumber pembaruan (A-01) |
| Cetak dan PDF | Berfungsi di uji, belum di perangkat | Printer termal fisik belum diuji (B-04) |
| SATUSEHAT | Sandbox saja | Data klinis wajib belum lengkap, produksi terkunci (B-03) |
| UI/UX terang/gelap | Konsisten, sedikit detail | Beberapa ketidakrapian tata letak (A-07, A-10) |

### Hitungan temuan

| Jenis | Critical | High | Medium | Low |
|---|---|---|---|---|
| Terverifikasi (bagian 3) | 0 | 3 | 5 | 4 |
| Potensi masalah (bagian 4) | 0 | 2 | 3 | 2 |

Rekomendasi peningkatan tanpa tingkat prioritas ada di bagian 5.

## 2. Metode dan bukti

Semua perintah dijalankan pada 2 Desember 2026 di komputer pengembangan (Windows 11 Home 10.0.26100).

| Pemeriksaan | Hasil |
|---|---|
| `tsc --noEmit` (Next dan Electron) | Lulus, tanpa galat |
| `eslint .` | Lulus, tanpa galat |
| `vitest run` | 29 berkas, 284 test lulus |
| `npm audit --omit=dev` | 0 kerentanan |
| `npm run test:e2e` (Playwright + Electron, data sintetis) | Semua skenario lulus, termasuk AC-04 s.d. AC-19 dan AC-26 |
| `npm run test:pkg` (build terpasang) | Lulus pada percobaan ke-3. Dua percobaan sebelumnya gagal di langkah yang berbeda (A-12) |
| Simulasi alur dokter (skrip audit terpisah) | Setup → pasien → pemeriksaan per tab → consent → batal → finalisasi → koreksi → semua halaman terang/gelap di 1366×720. Tidak ada respons HTTP 4xx/5xx dan tidak ada galat halaman |
| Probe lanjutan | Koreksi + tindakan ber-consent, draf consent saat finalisasi |

Skrip dan tangkapan layar simulasi ada di folder scratchpad sesi (bukan bagian repo):
`C:\Users\mamay\AppData\Local\Temp\claude\3a9c0681809a6f87\9814bced-285d-4889-9000-f7ee45d54c8b\scratchpad\audit\`. Folder itu bisa terhapus saat pembersihan sistem; bukti utama tetap dapat diulang dengan langkah di setiap temuan.

Yang **tidak** diuji dalam audit ini: instalasi pada Windows bersih atau VM (AC-01), uninstall/instal ulang (AC-24), pencetakan ke printer fisik, kinerja pada perangkat kelas i3/4 GB, pembaca layar (Narrator/NVDA), status BitLocker, dan pengiriman ke SATUSEHAT sandbox resmi.

## 3. Temuan terverifikasi

Setiap temuan di bagian ini direproduksi langsung (simulasi, probe, perintah) atau dibuktikan dari konfigurasi dan kode yang dijalankan.

### A-01 · High · Installer buatan lokal tidak membawa sumber pembaruan dan memakai nomor versi yang sama

- **Lokasi:** `electron-builder.yml:5` (`publish: null`), `package.json` (`"version": "0.0.2"`), `.github/workflows/rilis.yml` (opsi `-c.publish.*` hanya ditambahkan di CI).
- **Masalah:** `npm run dist` di komputer lokal menghasilkan installer tanpa `resources/app-update.yml`. Aplikasi yang terpasang dari installer itu tidak pernah memeriksa pembaruan. Halaman Tentang hanya menampilkan "Sumber pembaruan belum dikonfigurasi untuk instalasi ini".
- **Bukti:** `%LOCALAPPDATA%\Programs\BrinaDental ERM\resources\` dan `release\win-unpacked\resources\` sama-sama tidak berisi `app-update.yml`. Installer `BrinaDental-Setup-0.0.2.exe` sudah dibuat ulang tiga kali dengan isi berbeda tetapi nomor versinya sama.
- **Akar penyebab:** Konfigurasi publish hanya disuntikkan oleh workflow rilis. Build lokal dipakai sebagai installer distribusi, dan versi tidak dinaikkan.
- **Dampak:** Instalasi di komputer ini tidak akan menerima v0.0.3 dan seterusnya secara otomatis (PRD §14). Dua installer "0.0.2" yang isinya berbeda tidak bisa dibedakan pengguna maupun updater. Pemulihan berdasarkan versi (`docs/PEMULIHAN-PEMBARUAN.md`) menjadi ambigu.
- **Rekomendasi:** (1) Rilis berikutnya dinaikkan ke 0.0.3 dan diterbitkan hanya lewat tag `v0.0.3` di workflow rilis. (2) Pasang ulang aplikasi di komputer ini dari installer GitHub Release resmi agar `app-update.yml` ikut terpasang; data di `%LOCALAPPDATA%\BrinaDental` tidak tersentuh. (3) Tandai build lokal secara eksplisit, misalnya artifact `BrinaDental-Setup-<versi>-lokal.exe` atau peringatan di halaman Tentang, supaya tidak dibagikan sebagai rilis.
  **Alasan:** Jalur rilis CI sudah menjalankan lint, test, E2E, dan smoke test sebelum terbit; build lokal melewatinya.

### A-02 · High · Koreksi tidak dapat disahkan bila menambah tindakan yang memerlukan consent

- **Lokasi:** `src/server/pemeriksaan/pengesahan.ts:320-328` (`sahkanKoreksi` → `hitungKelengkapan`), `src/server/consent/service.ts:228` (`buatDrafConsent` mensyaratkan status `DRAF`), `src/components/rekam-medis/tab-consent.tsx:141` (`bisaBaru = statusPemeriksaan === "DRAF"`).
- **Masalah:** Dalam koreksi, dokter dapat menambah tindakan dari master yang bertanda "memerlukan consent". Dialog "Sahkan koreksi" lalu menolak dengan kriteria "Tindakan yang memerlukan consent memiliki persetujuan yang berlaku" dan tombol Sahkan nonaktif. Tautan "Buka" mengarah ke tab Informed Consent, tetapi tombol "Consent baru" tidak tersedia.
- **Bukti:** Probe audit. Pemeriksaan final → Buat koreksi → tambah "Tindakan sintetis A" (consent wajib) → Sahkan koreksi menampilkan kriteria gagal dan tombol nonaktif. Tab consent hanya berisi Buang koreksi, Simpan draf, dan Sahkan koreksi.
- **Akar penyebab:** Selama koreksi, status pemeriksaan tetap `FINAL`, sedangkan pembuatan consent hanya mengizinkan `DRAF`. Pengesahan koreksi tetap menjalankan pemeriksaan kelengkapan consent penuh.
- **Dampak:** Dokter tidak bisa mencatat tindakan yang terlewat bila tindakan itu memerlukan consent. Pilihannya hanya membuang koreksi atau mengubah status kebutuhan consent, yang bertentangan dengan PRD §6.4 dan §10.7.
- **Rekomendasi:** Izinkan pembuatan consent baru ketika ada versi koreksi berstatus draf. Tetap terikat ke pemeriksaan, tetap tercatat di audit, dan berlaku aturan yang sama (tidak bisa diubah setelah diputuskan). Tambahkan test integrasi "koreksi + tindakan ber-consent" dan langkah E2E.
  **Alasan:** Aturan kelengkapan tetap utuh (tidak dilonggarkan), sementara jalur pencatatan yang sah dibuka. Consent kertas yang sudah ditandatangani pasien dapat dicatat dengan metode "Formulir kertas".

### A-03 · Medium · Draf consent yang tertinggal tetap menawarkan "Lanjutkan pengisian" setelah final atau batal

- **Lokasi:** `src/components/rekam-medis/tab-consent.tsx:297-311` (blok `draf` di `KartuConsent`), `src/server/consent/service.ts:183-184` (`wajibDrafTerbuka`), `src/lib/kelengkapan.ts` (tidak memeriksa draf consent yang belum diputuskan).
- **Masalah:** Finalisasi lolos walaupun ada draf consent yang belum diputuskan, tanpa peringatan. Setelah final, kartu masih menampilkan "Lanjutkan pengisian". Popup terbuka dan dapat diisi, tetapi menyimpan gagal dengan pesan "Pemeriksaan ini tidak lagi berstatus draf." Pada pemeriksaan batal, popup lengkap juga terbuka, termasuk tombol "Tampilkan ke pasien" dan "Hapus draf", padahal server menolak semuanya. Menu Dokumen tetap menawarkan "Informed consent — Belum diputuskan".
- **Bukti:** Simulasi (pemeriksaan batal) dan probe (pemeriksaan final). Tangkapan `14-batal-lanjutkan-consent.png` dan `73-final-simpan-draf-consent.png`. Toast "Pemeriksaan ini tidak lagi berstatus draf."
- **Akar penyebab:** Tampilan tombol tidak memperhitungkan status pemeriksaan. Kelengkapan finalisasi tidak mengenal draf consent yang menggantung.
- **Dampak:** Dokter diajak mengisi formulir yang pasti gagal disimpan, dan isiannya hilang. Draf menggantung tanpa penyelesaian di histori dan menu dokumen.
- **Rekomendasi:** (1) Dialog finalisasi menampilkan draf consent yang belum diputuskan sebagai kriteria, dengan pilihan "Selesaikan" atau "Hapus draf". Draf belum punya nilai hukum, jadi menghapusnya dengan audit aman. (2) Bila status bukan `DRAF` (atau tidak ada koreksi terbuka, lihat A-02), ganti tombol dengan keterangan "Draf tidak dilanjutkan" dan sembunyikan draf dari menu dokumen. (3) Pada pemeriksaan batal, jangan buka popup edit.

### A-04 · Medium · Angka "Total", "Hari ini", dan "14 hari" berbeda antara Dashboard dan Rekam Medis

- **Lokasi:** `src/app/(app)/rekam-medis/page.tsx:28-36`, bandingkan dengan `src/server/dashboard.ts:21` dan `src/server/statistik.ts:38`.
- **Masalah:** Rekam Medis menghitung total dan "Hari ini" termasuk pemeriksaan batal, sedangkan sparkline "Pemeriksaan 14 hari" dan Dashboard mengecualikannya. "Hari ini" di Rekam Medis memakai `new Date().setHours(0)` (zona waktu Windows, bukan zona praktik) tanpa batas atas, sehingga kunjungan bertanggal besok ikut terhitung.
- **Bukti:** Simulasi dengan 3 pemeriksaan hari ini (1 draf, 1 final, 1 batal). Rekam Medis menampilkan Total 3, Hari ini 3, dan "Pemeriksaan 14 hari 2". Dashboard menampilkan Hari ini 2 dan 14 hari 2 (`40-dashboard.png`, `44-rekam-medis.png`).
- **Akar penyebab:** Query statistik ditulis terpisah di halaman, tidak memakai definisi bersama.
- **Dampak:** Angka yang tidak konsisten menurunkan kepercayaan dokter pada ringkasan (PRD §7, AC-16). Praktik WITA/WIT di komputer berzona WIB akan salah menghitung "hari ini".
- **Rekomendasi:** Pindahkan definisi ke `src/server/statistik.ts` dan pakai dari kedua halaman: kecualikan `BATAL` (atau tampilkan terpisah sebagai "Batal"), gunakan `awalHari(zona)` dan `< besok`.

### A-05 · Medium · Importer diagnosis memasukkan kolom tambahan ke nama diagnosis

- **Lokasi:** `src/server/icd10/importer.ts:16-31` (`parseIcdCsv`).
- **Masalah:** Semua teks setelah pemisah pertama dianggap nama. Berkas dengan lebih dari dua kolom (misalnya `K00.1,Supernumerary teeth,ICD10_2010`) tersimpan dengan nama "Supernumerary teeth,ICD10_2010". Tanda kutip juga tidak dibersihkan bila kolom berikutnya ada.
- **Bukti:** Tangkapan layar Rekam Medis dari instalasi pengguna menampilkan "Supernumerary teeth,ICD10_2010" dan "Periapical abscess with sinus,ICD10_2010". Kodenya dibaca dan dipastikan dengan membaca parser.
- **Akar penyebab:** Parser baris sederhana tanpa pemetaan kolom dan tanpa CSV dengan tanda kutip.
- **Dampak:** Nama diagnosis tercemar di workspace, daftar, riwayat, dokumen/PDF, dan payload SATUSEHAT (`Condition.code.display`). Catatan yang sudah final menyimpan teks itu sebagai histori.
- **Rekomendasi:** Gunakan parser CSV yang benar (kutip, koma dalam nama). Pada pratinjau impor, tampilkan kolom yang terdeteksi dan minta dokter memilih kolom kode dan nama bila ada lebih dari dua. Tolak baris dengan kolom tak terpetakan. Untuk data yang sudah terimpor, impor ulang sebagai sumber baru. Catatan final lama tetap apa adanya dan hanya diperbaiki lewat koreksi bila dokter menghendaki.

### A-06 · Medium · Tidak ada Content-Security-Policy pada halaman aplikasi

- **Lokasi:** `src/proxy.ts` (hanya memeriksa host dan token), `next.config.ts` (tanpa `headers()`), `electron/main.ts:396-403`.
- **Masalah:** Setiap halaman memicu "Electron Security Warning (Insecure Content-Security-Policy)" (28 kali dalam simulasi). Butir "Review keamanan: CSP" di T12 `IMPLEMENTATION_PLAN.md` belum terpenuhi.
- **Akar penyebab:** Header CSP belum ditambahkan.
- **Dampak:** Pertahanan berlapis berkurang. Bila suatu saat ada teks pasien yang dirender tanpa escape atau dependensi yang tercemar, skrip dapat berjalan dengan akses ke bridge preload (backup, restore, cetak). Isolasi lain sudah baik: `contextIsolation`, `sandbox`, `nodeIntegration: false`, `setWindowOpenHandler` deny, server hanya di 127.0.0.1 dengan token.
- **Rekomendasi:** Tambahkan CSP ketat di `proxy.ts`: `default-src 'self'`, `script-src 'self'` dengan nonce, tanpa `unsafe-eval` di produksi, `img-src 'self' data: blob:`, `connect-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`. Uji dengan model 3D (WebGL) dan PDF.

### A-07 · Low · Label "Jenis pasien" bergeser dari kolom di header workspace dan detail pasien

- **Lokasi:** `src/components/rekam-medis/workspace.tsx:59` (komponen `Info`), dengan pola yang sama di header detail pasien.
- **Masalah:** Pada lebar di bawah 1100 px (1366×768 dengan sidebar), grid info berpindah ke 3 kolom. Item pertama baris kedua ("Jenis pasien") tetap mendapat `px-5`, sehingga tidak sejajar dengan "No. RM".
- **Bukti:** `12-batal-header.png`, `43-pasien-detail-batal.png`, dan tangkapan layar pengguna.
- **Akar penyebab:** Padding kiri hanya dinolkan untuk `first:` (item pertama), bukan untuk item pertama di setiap baris.
- **Rekomendasi:** Gunakan `gap-x` pada grid dan hapus padding horizontal per item, atau terapkan pemisah garis hanya pada tata letak 6 kolom.

### A-08 · Medium · Setup awal tidak meminta lokasi backup terpisah

- **Lokasi:** `src/app/(auth)/setup/wizard.tsx:65` (lima langkah: Dokter dan praktik, Nomor rekam medis, Akun dan keamanan, Kode pemulihan, Tinjau), dan Pengaturan → Backup.
- **Masalah:** PRD §8.1 langkah 3 dan §15 meminta dokter "mengatur backup" saat penggunaan pertama, dengan salinan di lokasi terpisah. Setup hanya meminta kata sandi backup. Folder bawaan berada di drive yang sama dengan database. Peringatan "Backup berada di drive yang sama dengan data" baru terlihat bila dokter membuka Pengaturan.
- **Bukti:** Simulasi instalasi baru (`51-pengaturan-backup.png`).
- **Dampak:** Instalasi baru berjalan berminggu-minggu dengan backup hanya di disk yang sama, sehingga tidak terlindungi dari disk rusak atau perangkat hilang.
- **Rekomendasi:** Tambahkan pengingat yang tetap tampil di dashboard (atau langkah opsional di setup) sampai folder di drive lain dipilih dan satu backup berhasil. Jangan memaksa, karena media eksternal belum tentu tersedia saat setup.

### A-09 · Low · Ringkasan kunjungan di detail pasien tidak menjumlah

- **Lokasi:** `src/components/pasien/halaman-detail.tsx:271`.
- **Masalah:** "Total kunjungan 2", "Final 0", "Draf 1". Pemeriksaan batal ikut dihitung di total tetapi tidak ditampilkan. Persentase "Dari semua kunjungan" juga ikut terdistorsi (Draf 50%).
- **Bukti:** `43-pasien-detail-batal.png`.
- **Rekomendasi:** Tampilkan "Batal" sebagai keterangan kecil di kartu total (misalnya "1 batal"), atau keluarkan batal dari total dengan definisi yang sama seperti A-04.

### A-10 · Low · Teks ubin "Penyimpanan" terpotong di tengah kata

- **Lokasi:** `src/app/(app)/pengaturan/page.tsx:307` (`Ubin`).
- **Masalah:** "Rekam medis tersi mpan lokal" terpotong di tengah kata pada 1366×720.
- **Bukti:** `55-pengaturan-tentang.png`.
- **Rekomendasi:** Hapus `break-all`/`break-words` agresif pada ubin teks biasa (cukup untuk nilai mono), atau beri ubin itu lebar dua kolom.

### A-11 · High (operasional) · Ruang kosong drive C: di komputer ini 2,2 GB

- **Lokasi:** Perangkat, bukan kode. Lihat PRD §16.1 (target minimum kandidat 10 GB).
- **Masalah:** Drive C: hanya tersisa 2,2 GB, D: 0,1 GB, dan E: 1,3 GB. Data aplikasi saat ini 197 MB, installer 164 MB, dan setiap pembaruan perlu ruang sementara serta backup sebelum pembaruan.
- **Dampak:** Jika komputer ini dipakai untuk praktik, backup harian, pembaruan, dan penulisan PostgreSQL berisiko gagal saat disk penuh. Aplikasi sudah memeriksa ruang disk sebelum pembaruan, tetapi tidak dapat mencegah disk penuh dari aplikasi lain.
- **Rekomendasi:** Kosongkan ruang hingga minimal 10 GB, atau pindahkan aplikasi ke perangkat yang memenuhi target. Tambahkan peringatan di status bar bila ruang kosong di bawah ambang (misalnya 5 GB).

### A-12 · Low · Smoke test build terpasang tidak stabil

- **Lokasi:** `tests/e2e/packaged-smoke.mjs` (langkah consent kiosk memakai `BrowserWindow.getFocusedWindow()`; langkah finalisasi).
- **Masalah:** Dalam satu sesi, percobaan 1 gagal di 5 langkah (`Cannot read properties of undefined (reading 'isKiosk')`), percobaan 2 gagal di 1 langkah (tombol Finalisasi tidak ditemukan), dan percobaan 3 lulus, tanpa perubahan kode.
- **Akar penyebab (dugaan kuat):** Langkah bergantung pada jendela yang sedang fokus. Saat jendela uji tertutup jendela lain, `getFocusedWindow()` bernilai `undefined`.
- **Dampak:** Workflow rilis bisa gagal secara acak, atau kebiasaan "ulang sampai lulus" menutupi regresi nyata.
- **Rekomendasi:** Ambil jendela lewat `BrowserWindow.fromWebContents` atau `getAllWindows()` berdasarkan URL, bukan fokus. Tunggu elemen dengan kondisi eksplisit, bukan waktu.

### A-13 · Medium (proses) · Pekerjaan belum di-commit, belum di-push, dan belum dirilis

- **Lokasi:** Repository.
- **Masalah:** Ada 8 berkas sumber yang belum di-commit (panel cetak, perapian consent, layar terkunci, test E2E) dan 65 berkas bukti E2E yang berubah. Empat commit belum di-push (`59027cf`, `f4c3242`, `f75ec9f`, `61d20d0`), dan ada 10 commit sejak tag `v0.0.2`. Installer yang terpasang di komputer ini dibuat dari pohon kerja yang belum di-commit.
- **Dampak:** Versi yang dipakai tidak dapat ditelusuri ke commit mana pun. Bila komputer rusak, pekerjaan yang belum di-push ikut hilang.
- **Rekomendasi:** Commit dan push, lalu rilis 0.0.3 lewat tag (sejalan dengan A-01).

## 4. Potensi masalah (belum terbukti dalam audit ini)

### B-01 · Medium · Pencocokan consent dengan tindakan berdasarkan teks nama

- **Lokasi:** `src/lib/kelengkapan.ts` (`kunciTindakan`, `tanpaConsent`).
- **Potensi:** Consent dianggap berlaku untuk tindakan bila nama yang dinormalisasi sama persis. Tindakan manual dengan ejaan berbeda ("Ekstraksi gigi 46" vs "Ekstraksi") membuat finalisasi tertolak. Sebaliknya, dua tindakan bernama sama di satu kunjungan berbagi satu consent.
- **Rekomendasi:** Simpan relasi eksplisit consent ↔ baris tindakan (ID), dengan nama sebagai label. Bila tetap memakai nama, tampilkan saran pencocokan saat memilih tindakan di form consent. Formulir consent sudah menyediakan tombol "Tambahkan tindakan …" dari daftar tindakan kunjungan; pertahankan itu sebagai jalur utama.

### B-02 · High (gate) · Installer belum ditandatangani dan verifikasi tanda tangan pembaruan dimatikan di CI tanpa sertifikat

- **Lokasi:** `.github/workflows/rilis.yml` (`-c.win.verifyUpdateCodeSignature=false` bila `WIN_CSC_LINK` kosong), PRD §14.3.
- **Potensi:** Integritas pembaruan hanya bergantung pada HTTPS GitHub dan hash `sha512` di `latest.yml`. SmartScreen akan memperingatkan saat instalasi.
- **Rekomendasi:** Sediakan sertifikat code signing sebelum data nyata, sesuai gate produksi.

### B-03 · High (gate) · SATUSEHAT baru sandbox dengan data klinis wajib yang belum lengkap

- **Lokasi:** `docs/SATUSEHAT-KEBUTUHAN-DATA.md`, Pengaturan → Integrasi SATUSEHAT.
- **Potensi:** Observation odontogram, `dischargeDisposition`, golongan darah/kehamilan, OHIS, dan Composition resume belum ada. Pengiriman ke sandbox resmi belum diverifikasi (E2E memakai server FHIR tiruan).
- **Rekomendasi:** Ikuti langkah verifikasi sandbox di dokumen tersebut setelah kredensial tersedia. Jangan menyatakan terintegrasi sebelum AC-27 terbukti.

### B-04 · Medium · Pencetakan langsung ke printer fisik belum diuji

- **Lokasi:** `src/components/dokumen/pratinjau.tsx` (panel cetak, belum di-commit), `electron/main.ts` (`dokumen:cetak` mode `langsung`).
- **Potensi:** Ukuran kertas 58/80 mm, margin driver termal, dan cetak senyap dengan beberapa salinan hanya diuji dengan printer virtual di E2E.
- **Rekomendasi:** Uji pada printer termal dan A4/A5 yang dipakai praktik sebelum menjadikan "Cetak sekarang" jalur utama kuitansi.

### B-05 · Medium · Status BitLocker perangkat belum diketahui

- **Lokasi:** `KEPUTUSAN.md` #13 (database aktif dilindungi BitLocker dan izin file).
- **Potensi:** Database aktif tidak dienkripsi oleh aplikasi. Tanpa BitLocker, data pasien terbaca bila disk dicabut.
- **Rekomendasi:** Periksa `manage-bde -status C:` dengan hak administrator di perangkat praktik, dan masukkan ke checklist instalasi.

### B-06 · Low · Isian consent mungkin hilang bila meninggalkan halaman tanpa menutup popup

- **Lokasi:** Popup consent ("Isian tersimpan sebagai draf saat popup ditutup").
- **Potensi:** Dalam simulasi, tindakan yang diketik di popup tidak tersimpan setelah halaman ditinggalkan lewat navigasi langsung. Dialog konfirmasi keluar disetel otomatis "tinggalkan" oleh skrip uji, sehingga belum jelas apakah pengguna nyata diperingatkan.
- **Rekomendasi:** Uji manual: isi popup consent, lalu klik menu sidebar atau tutup aplikasi, dan pastikan peringatan "perubahan belum disimpan" muncul.

### B-07 · Low · Backup sebelum pembaruan tidak memiliki retensi

- **Lokasi:** `electron/services/backup.ts:364-382` (`backups\pre-update`).
- **Potensi:** Retensi harian/mingguan tidak berlaku untuk folder ini, sehingga berkas menumpuk di setiap pembaruan. Saat ini setiap berkas kecil (~100 KB), tetapi ukurannya tumbuh bersama data, dan ruang disk perangkat sudah sempit (A-11).
- **Rekomendasi:** Simpan, misalnya, 5 backup sebelum pembaruan terakhir.

## 5. Rekomendasi peningkatan

Rekomendasi berikut tidak menambah modul di luar ruang lingkup PRD.

| ID | Rekomendasi | Alasan |
|---|---|---|
| R-01 | Checklist "Siap dipakai" di dashboard untuk instalasi baru: impor diagnosis resmi, isi kamus kondisi gigi, tarif tindakan, folder backup di drive lain, backup pertama, dan SATUSEHAT. | Instalasi baru sengaja kosong (tanpa data karangan). Dokter perlu panduan agar odontogram, diagnosis, dan tagihan bisa dipakai. |
| R-02 | Menu Dokumen pada pemeriksaan batal cukup menampilkan Rekam medis (dengan tanda dibatalkan). | Resume, rencana, dan tindak lanjut untuk kunjungan batal tidak berguna bagi pasien dan berisiko disalahpahami. |
| R-03 | Tampilkan jumlah batal sebagai keterangan kecil di Rekam Medis dan detail pasien (bukan kartu baru). | Menutup celah A-04 dan A-09 tanpa menambah kartu. |
| R-04 | Ambang peringatan ruang disk di status bar. | Menjaga backup dan pembaruan tetap berhasil (A-11). |
| R-05 | Uji pembaca layar dan reduced motion (T12) pada workspace, odontogram, dan layar pasien. | Belum ada bukti uji aksesibilitas berbantu. |

### Yang sudah baik dan sebaiknya dipertahankan

- Status klinis, pembayaran, dan SATUSEHAT dipisahkan dengan benar. Pembayaran setelah final wajib alasan dan tidak mengubah versi klinis (AC-12, E2E).
- Koreksi berversi: versi asli tetap ada, perbandingan perubahan ditampilkan, dan versi aktif berganti setelah disahkan (AC-14).
- Autentikasi: scrypt, pembatasan percobaan bertahap, kunci idle ditegakkan server, kode pemulihan sekali pakai, proxy menolak permintaan tanpa token, dan server hanya di 127.0.0.1.
- Backup terenkripsi dengan kata sandi terpisah. Restore menolak berkas rusak dan membuat backup sebelum restore. Rantai audit dapat diverifikasi.
- Database terputus dipulihkan otomatis tanpa reset. Versi aplikasi lebih lama dari data menawarkan pembaruan tanpa mengubah data.
- Instalasi kosong tidak berisi data karangan. Peringatan "kamus kondisi belum tersedia" dan "daftar diagnosis belum tersedia" jujur.
- Tema terang dan gelap konsisten di semua halaman yang disimulasikan, dan tidak ada galat konsol selain peringatan CSP (A-06) dan deprecation `THREE.Clock` dari pustaka 3D.

## 6. Status gate produksi

Diambil dari `IMPLEMENTATION_PLAN.md` § "Gate sebelum data pasien nyata". Langkah penutupan setiap gate dan lembar UAT ada di `docs/GATE-PRODUKSI.md`.

| Gate | Status audit |
|---|---|
| Kamus odontogram, simbol, permukaan, dentisi divalidasi dokter | Belum ada bukti validasi |
| Template dan metode bukti consent disetujui SOP | Belum ada bukti; banner "menunggu validasi SOP" masih tampil |
| Field wajib finalisasi disepakati | Belum ada bukti |
| ICD-10 resmi terpasang dan versinya tercatat | Ada impor di instalasi pengguna, tetapi dengan nama tercemar (A-05); sumber dan lisensinya perlu dicatat |
| Status/Jenis pasien dikonfirmasi | Masih **[menunggu]** di `KEPUTUSAN.md` #17 |
| Installer ditandatangani | Belum (B-02) |
| Lokasi backup terpisah, jadwal, retensi, pemegang kata sandi | Belum (A-08) |
| BitLocker aktif | Perangkat pengembang: C: aktif. Perangkat praktik belum diperiksa; status kini tampil di dashboard dan Pengaturan › Database (B-05) |
| SATUSEHAT terverifikasi | Belum (B-03) |
| UAT disetujui dokter | Belum |

Catatan: tangkapan layar dari pengguna menunjukkan aplikasi terpasang sudah berisi nama pasien dan diagnosis. Bila itu data pasien nyata, penggunaannya mendahului gate di atas. Pastikan data di instalasi tersebut memang data uji, atau selesaikan gate yang berkaitan dengan keamanan (backup terpisah, BitLocker) lebih dulu.

## 7. Urutan rekomendasi perbaikan

Urutan disusun berdasarkan risiko terhadap data dan pengguna, lalu ketergantungan antarpekerjaan.

1. **Rapikan jalur rilis (A-13, A-01).** Commit dan push pekerjaan, naikkan ke 0.0.3, rilis lewat tag, lalu pasang ulang aplikasi di komputer ini dari installer rilis resmi agar pembaruan otomatis aktif kembali.
2. **Ruang disk perangkat (A-11).** Kosongkan ruang hingga ≥ 10 GB sebelum backup atau pembaruan berikutnya.
3. **Consent dalam koreksi (A-02).** Buka jalur pembuatan consent selama koreksi terbuka, dengan test integrasi dan E2E.
4. **Draf consent yang menggantung (A-03).** Masukkan ke dialog finalisasi dan sembunyikan aksi yang pasti gagal.
5. **Importer diagnosis (A-05).** Parser CSV dengan pemetaan kolom, lalu impor ulang referensi di instalasi pengguna.
6. **Definisi statistik bersama (A-04, A-09).** Satu definisi untuk total, hari ini (zona praktik), dan batal.
7. **CSP (A-06).** Tambahkan dan uji dengan WebGL dan PDF.
8. **Pengingat backup terpisah (A-08, R-01).** Dashboard menampilkan checklist kesiapan instalasi.
9. **Stabilkan smoke test (A-12).**
10. **Detail UI (A-07, A-10, R-02, R-03).**
11. **Gate produksi (B-02 s.d. B-05).** Sertifikat, BitLocker, uji printer fisik, SATUSEHAT sandbox resmi, lalu UAT bersama dokter.

Setiap butir di atas menunggu persetujuan sebelum diimplementasikan.

## 8. Status perbaikan (3 Desember 2026)

Diperiksa ulang terhadap `main` @ `9f61a31`. Temuan yang tertutup oleh commit sebelumnya ditandai dengan commit-nya; butir P4 dikerjakan pada commit setelah tanggal ini.

| Temuan | Status | Keterangan |
|---|---|---|
| A-01 | Sebagian, kode selesai | Rilis 0.0.3 lewat tag (`fdf4caf`, `c9c557f`). P4: `npm run dist` kini menghasilkan `BrinaDental-Setup-<versi>-lokal.exe` lewat `scripts/dist-lokal.mjs`, dan panel pembaruan menjelaskan bahwa instalasi tanpa sumber pembaruan perlu dipasang ulang dari rilis resmi. Pemasangan ulang di komputer ini tetap langkah manual |
| A-02 | Selesai | `9f2ca22` |
| A-03 | Selesai | `3923af8` |
| A-04, A-09, R-03 | Selesai | `b3a5460` |
| A-05 | Selesai di kode | `6f02f30`. Impor ulang referensi di instalasi pengguna tetap langkah manual |
| A-06 | Selesai | `b12dc2e` |
| A-07, A-10, R-02 | Selesai | `46a6bea` |
| A-08, R-01 | Selesai | `5a5cda6` |
| A-11, R-04 | Kode selesai | P4: status bar menampilkan "Ruang C: tinggal …" bila ruang kosong drive data di bawah 5 GB, dengan tautan ke Pengaturan › Status database yang kini memuat ubin ruang kosong. Mengosongkan ruang perangkat tetap tindakan operasional |
| A-12 | Selesai | `9be9d0d` |
| A-13 | Selesai | Semua pekerjaan di-commit dan di-push |
| B-01 | Selesai | Solusi A. Tiap baris tindakan punya `kunci` UUID yang tetap sama saat autosave dan disalin ke versi koreksi. Tabel `consent_tindakan` menautkan consent ke kunci tindakan beserta salinan nama, gigi, dan jumlah saat consent disimpan; tautan terkunci oleh trigger setelah keputusan dicatat. Kelengkapan hanya menghitung tindakan yang kuncinya tertaut ke consent SETUJU yang berlaku dan nama/gigi/jumlahnya belum berubah; bila berubah, tertulis "(berubah setelah persetujuan)". Form consent memakai daftar centang tindakan kunjungan (satu consent boleh mencakup beberapa tindakan); "Tindakan lain" tetap ada sebagai teks bebas dan tidak dihitung. Peringatan dari solusi B: nama ketikan yang ada di daftar diminta dicentang, tindakan yang dihapus atau berubah ditandai di form dan kartu consent. Migrasi `20261203090000_consent_tindakan` memberi kunci pada data lama dan menautkan consent lama hanya bila namanya cocok dengan tepat satu baris tindakan (`sumber = MIGRASI`); yang ambigu dibiarkan tanpa tautan dan diberi keterangan di kartu consent. Isi JSON, hash, tanda tangan, dan audit consent lama tidak diubah |
| B-02, B-03, B-04 | Gate, di luar kode | Lihat `docs/GATE-PRODUKSI.md` |
| B-05 | Selesai | `071f7f9` |
| B-06 | Selesai | Diverifikasi: popup consent sudah melapor ke penjaga perubahan, sehingga menutup aplikasi meminta konfirmasi. Ctrl+K diabaikan selama popup terbuka. P4 menutup celah yang tersisa di workspace (autosave belum selesai, tanpa popup): Ctrl+K kini lewat `navigasiTerjaga` dan penjaga yang sama dengan klik tautan. E2E menguji formulir pasien dan popup consent (Ctrl+K tidak berpindah, menutup aplikasi dijaga) |
| B-07 | Selesai | P4: backup "Sebelum pembaruan" disimpan 5 terbaru; yang lebih lama dihapus berkasnya dan ditandai `DIHAPUS` di riwayat, sama seperti retensi harian. Yang terbaru selalu tersisa |
| R-05 | Belum | Uji pembaca layar dan reduced motion perlu dilakukan manual |

Uji B-01: unit `tests/unit/kelengkapan.test.ts` (cocok lewat kunci, beberapa gigi, berubah setelah persetujuan), integrasi `tests/integration/pengesahan.test.ts` (kunci stabil, salinan koreksi, kunci asing ditolak, tautan terkunci, penarikan, hapus draf) dan `tests/integration/migrasi.test.ts` (data lama: pewarisan kunci, tautan hanya bila tidak ambigu, hash tetap), serta E2E (daftar centang, peringatan nama ketikan, satu consent dua tindakan, berubah lalu dikembalikan).

Uji P4: unit `tests/unit/backup-retensi.test.ts` (retensi sebelum pembaruan, ambang ruang disk), integrasi `tests/integration/backup-layanan.test.ts` (lima terbaru disimpan, jenis lain tidak tersentuh), dan E2E (ruang disk di Pengaturan sesuai peringatan status bar; Ctrl+K tidak berpindah dan menutup aplikasi dijaga saat ada isian belum tersimpan).
