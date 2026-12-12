# BrinaDental ERM — Final Release Validation

| Informasi | Keterangan |
|---|---|
| Tanggal | 13 Desember 2026 |
| Kode yang diuji | `main` @ `3e94f94` (rilis terbit `v0.0.24`) ditambah perbaikan validasi ini (belum di-commit, lihat §3) |
| Acuan | `RELEASE_READINESS_AUDIT.md` (R-01–R-16), `FINAL_PRODUCT_AUDIT.md` (F-01–F-19), `FINAL_OPTIMIZATION_REPORT.md` (T-1–T-6), `ANALISIS_T5_T6.md`, `docs/GATE-PRODUKSI.md` |
| Lingkungan | Windows 11 Home 10.0.26100, RAM 16 GB. Build produksi Next standalone di Electron. Semua data sintetis di folder sementara. Tidak ada data pasien asli yang dibuka |
| Batasan | Tidak ada fitur baru dan tidak ada perubahan arsitektur atau skema database. Tidak ada rilis atau publikasi. `instal-bersih`, `tanda-tangan`, dan `pembaruan` tidak dijalankan lokal karena khusus CI; hasilnya diambil dari CI rilis `v0.0.24` |

## 1. Keputusan

**CONDITIONAL GO, hanya untuk pemakaian terbatas** di klinik yang sudah memakai aplikasi, atau satu klinik pilot yang didampingi. Syaratnya ada di §8.

**NO GO untuk distribusi luas ke klien baru**, sampai release blocker di §6 tertutup.

Perangkat lunaknya stabil:

- Seluruh uji otomatis lulus pada kode akhir: 391 unit/integrasi, 88 skenario E2E, 87 skenario E2E offline, dan uji kinerja 10.000 pasien.
- Uji eksploratif tambahan tidak menemukan crash, kehilangan data, atau celah keamanan baru.
- Dua temuan kecil yang ditemukan sudah diperbaiki dan diuji ulang.

Yang menahan distribusi luas bukan kualitas kode. Ada empat gate yang memang tidak dapat ditutup oleh uji otomatis:

1. Code signing.
2. Validasi klinis dan UAT dokter.
3. SATUSEHAT resmi.
4. Printer fisik.

## 2. Kesiapan per aspek

Persentase menyatakan porsi kriteria yang **sudah terbukti** oleh uji. Hal yang belum diuji tidak dihitung walaupun kodenya mungkin benar.

| Aspek | Kesiapan | Dasar |
|---|---|---|
| Teknis (fungsi, stabilitas, kinerja, data) | **92%** | Semua uji otomatis lulus, tidak ada crash, pemulihan database dan mati paksa teruji, kinerja jauh di bawah target. Kurang: belum diuji di PC klinik nyata (RAM 4–8 GB, GPU terintegrasi) dan pemakaian sehari penuh |
| UI/UX | **85%** | Alur dokter, penjaga perubahan, urungkan hapus, validasi di tempat, dan konsistensi halaman terbukti. Kurang: belum ada UAT dokter. Penilaian kemudahan oleh pengguna nyata belum ada |
| Keamanan dan privasi | **75%** | Isolasi Electron, CSP, IPC, PostgreSQL hanya 127.0.0.1, scrypt, backup terenkripsi, audit berantai, log bebas rahasia, dependensi produksi 0 kerentanan. Kurang: installer dan pembaruan tidak ditandatangani (F-01), repo publik (F-05), keluar dari layar pasien tanpa PIN (F-06, risiko diterima) |
| Klinis dan regulasi | **35%** | Mekanisme consent, finalisasi, koreksi berversi, dan pembatalan beralasan teruji. Kurang: isi klinis, teks consent, dan field wajib belum disahkan dokter. UAT, SATUSEHAT resmi, dan impor ICD-10 resmi di klinik belum dilakukan |
| Distribusi | **65%** | Installer, pasang bersih, non-admin, uninstall/instal ulang, dan pembaruan antarversi lulus di runner Windows CI. Kurang: tanda tangan kode, uji SmartScreen/antivirus di PC klinik, printer fisik, BitLocker, dan backup ke drive lain di perangkat klinik |

## 3. Temuan validasi ini

| ID | Severity | Temuan | Akar penyebab | Status |
|---|---|---|---|---|
| V-01 | Low | Pencarian "%" atau "_" di Data Pasien menampilkan semua pasien (25 baris di halaman pertama), padahal tidak ada nama yang memuatnya. Pola yang sama ada di Rekam Medis, Riwayat, dan pencarian ICD-10 | `contains`/`startsWith` Prisma dan `LIKE` mentah tidak meng-escape wildcard PostgreSQL. Kueri tetap berparameter, jadi **bukan** SQL injection | **Diperbaiki.** `src/lib/cari.ts` (`polaLiteral`) dipakai di `pasien/service.ts`, `pemeriksaan/service.ts` (daftar dan ICD-10), dan `riwayat.ts`. Unit test baru dan integrasi baru ("%", "_", "n_50%" cocok literal; "s_ti" tidak lagi cocok dengan "Siti"). Diuji ulang di UI: "%" dan "_" menghasilkan 0 baris di tiga daftar |
| V-02 | Low | Notifikasi gagal cetak otomatis menyuruh dokter menekan tombol "Cetak struk", padahal tombol itu tidak ada | Teks tidak ikut diperbarui saat tombol diganti nama menjadi "Lihat & cetak struk" | **Diperbaiki** di `panel-pembayaran.tsx` |
| V-03 | Info | Klik "Lihat & cetak struk" kurang dari ±1,5 detik setelah menambah tindakan memunculkan "Perubahan belum disimpan" | Bukan bug. Autosave tindakan memang belum selesai, jadi penjaga bekerja benar. Setelah status "Tersimpan", perpindahan berjalan tanpa dialog (diuji jeda 0 dan 3 detik). Pengguna manusia hampir tidak mungkin secepat ini | Tidak diubah |
| V-04 | Ditutup | Temuan lama di `FINAL_OPTIMIZATION_REPORT.md` §7: Ctrl+R dapat memuat ulang tanpa konfirmasi | Tidak dapat direproduksi. `win.removeMenu()` menghapus akselerator menu bawaan di jendela utama. Ctrl+R, F5, Ctrl+Shift+R, Alt+Kiri, dan Ctrl+W pada formulir yang belum disimpan tidak berpengaruh, dan isian tetap ada. Ctrl+Shift+I dan F12 tidak membuka DevTools | Ditutup. Diuji lewat input keyboard Playwright (CDP); konfirmasi dengan keyboard fisik dimasukkan ke checklist UAT |
| V-05 | Celah uji | Belum ada skenario E2E utuh "pasien → tindakan → bayar → struk → PDF" tanpa finalisasi | Pembayaran pada draf sudah teruji, tetapi struk dan PDF hanya diuji pada kunjungan yang sudah final | **Ditambahkan** skenario E2E "alur sederhana". Lulus online dan offline. Status kunjungan tetap DRAF, cetak dan PDF tercatat audit |
| V-06 | Operasional | Saat validasi dimulai, drive C tinggal 1,1 GB | Lingkungan pengembang, sama dengan F-11. Audit sebelumnya membuktikan uji dan restore gagal di bawah ±700 MB | Dibersihkan hanya berkas yang dapat dibuat ulang: sisa data sintetis uji `bd-*` di Temp, cache build `.next/dev` dan `.next/cache`, serta `release/win-unpacked` lokal. Akhir validasi: 9,6 GB kosong. Untuk klinik, peringatan ruang disk sudah ada (F-11) |

Tidak ada temuan Critical, High, atau Medium baru.

## 4. Hasil pengujian aktual

### 4.1 Lulus (dijalankan pada kode akhir)

| Pengujian | Hasil |
|---|---|
| `lint`, `typecheck` (Next dan Electron), `format:check` | Lulus |
| `vitest` (unit dan integrasi dengan PostgreSQL nyata) | 43 berkas, **391 test lulus** |
| `test:e2e` (Playwright + Electron, build produksi) | **88/88 skenario lulus** |
| `test:e2e:offline` (proxy diblokir) | **87/87 skenario lulus**. Skenario SATUSEHAT tiruan tidak dijalankan di mode ini |
| `test:kinerja` (10.000 pasien, 50.000 pemeriksaan, 38.224 pembayaran) | 11/11 halaman memenuhi target ≤2.000 ms (§5) |
| `npm audit --omit=dev` | 0 kerentanan pada dependensi yang ikut ke installer |
| CI rilis `v0.0.24` (run 48996897963) | Lint, format, typecheck, test, E2E, "Smoke test build terpasang lulus", dan "Uji pembaruan lulus" |
| CI "Uji instalasi bersih" `v0.0.24` (run 48998045040) | Lulus di keempat job: versi, non-admin, bersih (pasang → setup → data → uninstall → data tetap → pasang ulang → login), dan pembaruan (versi lama → versi baru, data utuh) |
| CI "Uji tanda tangan" (run 48996893738) | Lulus dengan sertifikat uji. Pembaruan bertanda tangan lain ditolak |

Cakupan E2E menurut area yang diminta:

| Area | Skenario yang lulus |
|---|---|
| Setup Wizard, login, kunci | Setup lima langkah dengan validasi. Login salah ditolak generik. Kunci manual, idle (ditegakkan server), dan saat Windows dikunci. Pemulihan akses dengan kode. Mulai ulang wajib login |
| Pasien | Registrasi lengkap, validasi tanpa kehilangan isian, kemungkinan duplikat, NIK unik, riwayat perubahan, nonaktif beralasan, paginasi, popup Tambah pasien tanpa berpindah halaman, penjaga perubahan, Ctrl+K |
| Pemeriksaan lengkap | Klik ganda tetap satu kunjungan. Autosave, Ctrl+S, dan bertahan saat pindah tab. Diagnosis manual. Odontogram dan navigasi keyboard. Consent (tanda tangan di layar, penolakan wali, penarikan, pengesahan formulir). Tindakan dengan urungkan hapus. Finalisasi dengan tinjauan. Koreksi berversi. Pembatalan beralasan |
| Alur sederhana | **Baru:** pasien baru (isian wajib saja, klik ganda Simpan tetap satu pasien) → tindakan manual → tagihan tunai dengan kembalian → struk 80 mm dicetak → PDF disimpan. Pemeriksaan tetap DRAF |
| Pembayaran | Tarif master, biaya tambahan, potongan persen, non-tunai tanpa kembalian, klik ganda satu entri, ubah setelah final wajib alasan, histori tarif tidak tertulis ulang |
| Dokumen dan cetak | Pratinjau, PDF A4, struk 58/80 mm/A5/A4 (lebar MediaBox diperiksa), cetak senyap dengan salinan, dialog Windows, status DRAF/FINAL/DIGANTIKAN pada cetakan, audit cetak |
| Ekspor | CSV riwayat, data pasien dengan konfirmasi, satu pasien tanpa draf, laporan periode PDF lanskap, ekspor terpilih, salinan rekam medis lengkap |
| Backup, restore, migrasi | Backup manual terenkripsi dengan peringatan drive sama. Berkas rusak ditolak tanpa menyentuh data. Restore lintas instalasi dengan kata sandi backup. Data lebih baru dari aplikasi menawarkan pembaruan tanpa mengubah data. Migrasi di uji integrasi |
| Ketahanan | Mati paksa tidak kehilangan isian terakhir. Database mati saat berjalan pulih otomatis. Bila gagal pulih, layar galat dengan "Coba lagi" |
| Keamanan dan privasi | Proxy menolak akses tanpa token. Daftar pasien tanpa NIK, alamat, atau rincian alergi. Judul jendela generik. Audit berantai utuh. Log dan konfigurasi bebas kata sandi, kode, dan token. CSP tanpa pelanggaran |
| Aksesibilitas | Fokus dialog, Tab dengan cincin fokus, pohon aksesibilitas bernama, reduced motion |

### 4.2 Uji eksploratif tambahan (build produksi, 2.000 pasien sintetis)

| Kasus | Hasil |
|---|---|
| Klik ganda Masuk | Satu sesi aktif, masuk ke dashboard |
| Klik ganda Simpan tindakan | Satu baris |
| Nama 151 karakter, nama hanya spasi, NIK 15 digit, NIK berhuruf, tanggal lahir masa depan, 31/02 | Ditolak dengan pesan di kolom ("Nama maksimal 150 karakter", "Nama wajib diisi", "NIK harus 16 digit angka"). Huruf di NIK tersaring. Tidak ada yang tersimpan |
| Nama berisi kutip, tag HTML, emoji | Tersimpan utuh dan tampil sebagai teks (tag tidak dirender) |
| Pencarian `'`, `\`, `' OR 1=1 --`, `<script>`, emoji, 300 karakter | Tanpa galat. "%" dan "_" lihat V-01 |
| Jumlah tindakan 100000 | Kolom dibatasi 3 digit (maksimal 999 di skema) |
| Tarif "abc" dan "-5000" | Ditolak: "Tarif hanya berisi angka rupiah tanpa desimal". Tidak tersimpan |
| Potongan 150% | Ditolak, tagihan tidak tersimpan |
| Bayar sebagian | Status SEBAGIAN, nominal dan total benar |
| Escape di editor tagihan berisi perubahan | Editor tetap terbuka, isian tidak hilang |
| Finalisasi tanpa isi klinis | Tombol Finalisasi nonaktif di dialog tinjau, status tetap DRAF |
| Ctrl+R, F5, Ctrl+Shift+R, Alt+Kiri, Ctrl+W pada formulir belum disimpan | Tidak berpengaruh (V-04) |
| Ctrl+Shift+I, F12 | DevTools tidak terbuka |
| `main.log` | Tanpa kata sandi, kata sandi backup, atau URL database. Tidak ada baris error |

### 4.3 Belum dapat dilakukan (bukan lulus)

| Pengujian | Alasan | Siapa/apa yang dibutuhkan |
|---|---|---|
| **Validasi dokter dan UAT** | Butuh dokter penanggung jawab | Sesi UAT dengan `docs/uat/lembar-uat-dokter.html` (17 skenario, 7 keputusan pengesahan) |
| **Printer fisik** (thermal 58/80 mm, A4) | Tidak ada printer di lingkungan uji. Yang teruji adalah ukuran PDF dan opsi cetak yang dikirim ke driver | Printer klinik; `docs/GATE-PRODUKSI.md` §3 |
| **Code signing produksi** | Sertifikat belum dibeli. CI mencatat "no code signing certificate configured" | Sertifikat OV/EV atau Azure Trusted Signing; `docs/GATE-PRODUKSI.md` §1 |
| **SATUSEHAT resmi** | Kredensial sandbox klinik belum ada. E2E hanya memakai server FHIR tiruan | `npm run uji:satusehat-sandbox` dengan kredensial dari pemegang akun |
| SmartScreen dan antivirus di PC klinik | CI memakai runner Windows bersih tanpa antivirus pihak ketiga | Satu PC klinik |
| PC RAM 4–8 GB, GPU terintegrasi | Hanya disimulasikan (CPU 4× di audit optimasi) | Satu PC klinik |
| Pemakaian sehari penuh | Uji kebocoran setara 1.500 navigasi dalam beberapa menit | Hari praktik pilot |
| Pembaca layar NVDA/Narrator sungguhan | Hanya pohon aksesibilitas yang diperiksa | Opsional |
| BitLocker, backup ke drive lain di perangkat klinik | Operasional klinik | Checklist §8 |
| Uninstall/instal ulang di mesin ini | `instal-bersih` khusus CI agar tidak menyentuh instalasi pengguna | Sudah lulus di CI (§4.1) |

## 5. Benchmark kinerja

Diukur pada build produksi di mesin uji (16 GB RAM). Angka ini bukan PC klinik.

**Startup** (sampai halaman login atau setup tampil):

| Kondisi | Waktu |
|---|---|
| Pertama kali, dengan `initdb` | 14,4 s (E2E: 13,6 s) |
| Berikutnya | 2,96–4,11 s |

**Navigasi dan interaksi** (median, 2.000 pasien):

| Aksi | Waktu |
|---|---|
| Menu Dashboard / Data Pasien / Rekam Medis / Riwayat / Data Master / Pengaturan | 73 / 86 / 63 / 60 / 54 / 54 ms |
| Popup Tambah pasien | 118 ms |
| Cari pasien sampai URL dan tabel diperbarui (termasuk jeda debounce ketik) | 337–450 ms |

**`test:kinerja`** (10.000 pasien, 50.000 pemeriksaan, median ms, target 2.000):

| Halaman | Median | Maks |
|---|---|---|
| Dashboard | 260 | 326 |
| Daftar pasien | 192 | 234 |
| Cari nama | 166 | 209 |
| Cari nomor RM | 174 | 176 |
| Detail pasien | 203 | 216 |
| Rekam Medis | 189 | 200 |
| Cari Rekam Medis | 188 | 204 |
| Riwayat | 182 | 246 |
| Cari Riwayat | 178 | 191 |
| Detail riwayat | 180 | 195 |
| Cari sambil mengetik | 408 | 429 |

Dashboard naik dari 163 ms (laporan optimasi) ke 260 ms, masih jauh di bawah target. Selisih ini dalam derau run tunggal karena mesin sedang menjalankan proses lain. Tidak ada perubahan kode dashboard sejak itu.

**Memori proses Electron** (utama + renderer + GPU + utility; working set / privat; tanpa PostgreSQL dan server Next):

| Kondisi | Memori |
|---|---|
| Dashboard | 976 MB / 913 MB |
| Setelah 150 navigasi | 1.061 MB / 919 MB |
| `test:kinerja` dengan 10.000 pasien | 1.262 MB working set |

Pada audit sebelumnya, PostgreSQL memakai ±250 MB. Uji kebocoran tanpa instrumen Playwright (`FINAL_OPTIMIZATION_REPORT.md` §5) menunjukkan memori renderer datar. Persyaratan RAM minimal 8 GB di Panduan tetap sesuai.

**CPU saat diam** (persen satu inti, seluruh proses Electron):

| Kondisi | CPU |
|---|---|
| Dashboard 30 detik | 1,7% |
| Workspace rekam medis 20 detik | 0,6% |

**GPU:** compositing, WebGL, dan rasterisasi aktif dengan akselerasi perangkat keras.

## 6. Release blocker

Wajib sebelum distribusi ke klien baru:

1. **F-01 Code signing.** Installer dan pembaruan belum bertanda tangan. Jalur CI sudah siap dan teruji dengan sertifikat uji. Yang kurang hanya sertifikat asli dan `WIN_PUBLISHER_NAME`.
2. **F-02 Validasi klinis dan UAT.** Teks consent, metode bukti, kamus kondisi gigi, dan field wajib finalisasi harus disahkan tertulis oleh dokter. UAT satu hari praktik simulasi juga harus dilakukan.
3. **F-03 SATUSEHAT.** Harus lulus di sandbox resmi, atau ada pernyataan tertulis bahwa integrasi belum dipakai klinik.
4. **Printer fisik.** Struk thermal dan A4 harus dicetak di printer klinik minimal sekali.
5. **Persetujuan pemilik produk** atas hasil validasi ini sebelum rilis berikutnya.

## 7. Risiko yang masih tersisa

| Risiko | Tingkat | Mitigasi saat ini |
|---|---|---|
| Pembaruan otomatis tanpa tanda tangan: akun GitHub yang disusupi dapat mengirim paket ke semua klinik | High hingga F-01 selesai | 2FA pada akun rilis, token dibatasi ke repo, hash `latest.yml` |
| Repo source publik (F-05) | Medium | Lisensi proprietary. Tidak ada kredensial produksi di repo (diperiksa ulang) |
| Keluar dari layar pasien tanpa PIN (F-06) | Medium | Keputusan pemilik produk. Panduan meminta dokter mendampingi pasien |
| Isi klinis belum disahkan (F-02) | High | Banner "belum disahkan" tampil sampai pengesahan di Pengaturan |
| PC klinik RAM rendah dan GPU terintegrasi belum diukur (F-09) | Medium | Syarat minimal 8 GB di Panduan |
| Ruang disk hampir penuh (F-11) | Medium | Peringatan harian di bawah 2 GB. Pemeriksaan ruang sebelum backup, restore, dan pembaruan |
| Dependensi dev `tar`/`glob`/`minimatch` di toolchain installer (F-18) | Low | Tidak ikut installer. Menunggu versi electron-builder berikutnya |
| Penjaga muncul bila berpindah halaman <1,5 detik setelah mengubah draf (V-03) | Info | Pesan benar, data tidak hilang bila dokter memilih "Tetap di halaman" |

## 8. Checklist final sebelum distribusi

**Teknis**
- [x] Lint, typecheck, format, 391 unit/integrasi, 88 E2E, 87 E2E offline, dan uji kinerja 10.000 pasien lulus pada kode akhir
- [x] Installer, pasang bersih, non-admin, uninstall/instal ulang, dan pembaruan antarversi lulus di CI (`v0.0.24`)
- [x] Dependensi produksi 0 kerentanan
- [x] Log bebas rahasia, DevTools dan muat ulang tidak dapat dipicu dari keyboard
- [ ] Perbaikan V-01 dan V-02 di-commit dan diterbitkan sebagai rilis berikutnya (menunggu persetujuan)
- [ ] Sertifikat code signing terpasang, installer `Signed`, pembaruan bertanda tangan lain ditolak (F-01)
- [ ] Uji singkat di satu PC klinik: SmartScreen, antivirus, waktu startup, dan perpindahan menu

**Klinis dan operasional**
- [ ] UAT dokter dengan lembar UAT, termasuk mencoba Ctrl+R/F5 dengan keyboard fisik pada formulir yang belum disimpan
- [ ] Pengesahan formulir consent di Pengaturan oleh dokter penanggung jawab
- [ ] Impor ICD-10 resmi dan tarif tindakan di perangkat klinik
- [ ] Printer fisik: struk thermal dan A4 tercetak benar
- [ ] SATUSEHAT sandbox lulus, atau pernyataan tertulis integrasi belum dipakai
- [ ] BitLocker aktif dan folder backup di drive lain, restore dicoba sekali
- [ ] Ruang kosong drive C ≥5 GB, RAM ≥8 GB
- [ ] SOP layar pasien (F-06) disampaikan ke staf

**Syarat CONDITIONAL GO (pemakaian terbatas)**
- Akun GitHub rilis memakai 2FA dan token rilis terbatas.
- Backup otomatis ke drive lain aktif.
- Dokter memahami bahwa formulir consent belum disahkan, dan formulir kertas tetap dipakai untuk tindakan berisiko tinggi sampai F-02 selesai.

## 9. Sinkronisasi dengan laporan sebelumnya

| Sumber | Temuan | Status per 13 Desember |
|---|---|---|
| `FINAL_PRODUCT_AUDIT.md` | F-01 | Terbuka (blocker) |
| | F-02 | Terbuka (blocker). Fitur pengesahan dan lembar UAT sudah ada |
| | F-03 | Terbuka (blocker bersyarat). Alat uji sandbox sudah ada |
| | F-04 | Tertutup oleh CI "Uji instalasi bersih". Yang tersisa: SmartScreen/antivirus di PC klinik |
| | F-05 | Sebagian. Lisensi ada, repo tetap publik atas keputusan pemilik |
| | F-06 | Risiko diterima, SOP di Panduan |
| | F-07, F-08, F-10, F-11, F-12, F-13, F-14, F-15, F-16, F-17 | Diperbaiki (v0.0.16–0.0.20) dan masih lulus di E2E/unit pada kode akhir |
| | F-09 | Terbuka (perangkat klinik) |
| | F-18 | Sebagian, sisa risiko diterima |
| | F-19 | Lihat §4.3 |
| `RELEASE_READINESS_AUDIT.md` | R-01–R-16 | Sudah dipetakan ke F-01–F-18 pada audit 11 Desember. Tidak ada R yang berdiri sendiri lagi |
| `FINAL_OPTIMIZATION_REPORT.md` | T-1–T-5 | Diperbaiki, tidak ada regresi (E2E, kinerja, CPU diam) |
| | T-6 | Bukan bug aplikasi (perlindungan Chromium) |
| | Ctrl+R | Ditutup (V-04) |
| | "Ubah data" masih rute terpisah | Tetap. Bukan cacat, menunggu persetujuan bila ingin diubah |
