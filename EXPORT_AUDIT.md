# Audit Fitur Ekspor Data — BrinaDental ERM

| Informasi | Keterangan |
|---|---|
| Tanggal | 3 Desember 2026 |
| Cakupan | Data Pasien, Detail Pasien, Rekam Medis, Riwayat Pemeriksaan, Tindakan, Pembayaran |
| Acuan | `PRD.md` (§ audit, § cetak/ekspor, ruang lingkup), `DESIGN_SYSTEM.md` §14, `TECHNICAL_DESIGN.md`, kode di `main` (`8c1c6be`) |
| Status | Keenam keputusan di §10 disetujui. **P1 (E1–E3), P2 (E4–E5), dan P3 (E6–E7) sudah diimplementasikan**, lihat §11–§13 |

## 1. Ringkasan

- **PDF per dokumen sudah lengkap.** Ada 10 jenis dokumen, dari identitas dan riwayat pasien sampai rekam medis per kunjungan, resume, odontogram, rencana, tindak lanjut, rincian tindakan, bukti pembayaran, dan consent. Semuanya punya pratinjau, simpan PDF lewat dialog Windows, cetak, tanda versi/draf/batal, dan catatan audit.
- **Ekspor CSV belum ada sama sekali.** Satu-satunya CSV di aplikasi adalah impor ICD-10.
- **Belum ada ekspor banyak data**, baik seluruh data, data terfilter, per periode, maupun data terpilih. Tindakan dan pembayaran hanya bisa dilihat per kunjungan.
- **PRD menyebut ekspor sebagai aktivitas yang wajib diaudit**, tetapi format salinan dan ekspornya masih "perlu disepakati". Akuntansi dan klaim asuransi berada di luar ruang lingkup.

Rekomendasi utamanya: satu dialog **Ekspor** yang sama di Data Pasien dan Riwayat Pemeriksaan, untuk CSV daftar dan PDF laporan periode. Dokumen PDF per pasien dan per kunjungan tetap lewat menu **Dokumen** yang sudah ada. Tidak perlu menu ketujuh.

## 2. Kondisi saat ini

| Area | PDF | CSV | Catatan |
|---|---|---|---|
| Data Pasien (daftar) | Tidak ada | Tidak ada | Filter: cari (nama/RM/NIK), status aktif/nonaktif/semua, paginasi keyset |
| Detail Pasien | **Ada**: Identitas pasien, Riwayat pemeriksaan (tabel ringkas semua kunjungan) | Tidak ada | NIK lengkap tampil di dokumen identitas |
| Rekam Medis (daftar kerja) | Tidak ada daftar | Tidak ada | Berisi draf. Filter: cari, status, periode preset |
| Rekam Medis (workspace) | **Ada**: 7 dokumen per kunjungan (draf ditandai) | Tidak ada | Kunjungan batal hanya rekam medis (R-02) |
| Riwayat Pemeriksaan (daftar) | Tidak ada | Tidak ada | Final dan batal. Filter: cari, status, periode preset (hari ini, 7 hari, 30 hari, semua). **Tidak ada rentang tanggal bebas** |
| Riwayat (detail) | **Ada**: dokumen per versi, termasuk versi lama yang digantikan | Tidak ada | |
| Tindakan | Per kunjungan ("Rincian tindakan") | Tidak ada | Tidak ada daftar lintas kunjungan |
| Pembayaran | Per kunjungan (kuitansi A4/A5/58/80 mm) | Tidak ada | Rekap hanya di dashboard: angka hari ini vs kemarin |

Infrastruktur yang dapat dipakai ulang:

- `electron/services/dokumen.ts`: render halaman ke PDF di jendela tersembunyi bersandbox, simpan lewat `dialog.showSaveDialog` dengan filter ekstensi, nama berkas yang dibersihkan, dan Buka folder hanya untuk berkas yang baru disimpan.
- `src/components/dokumen/*`: template A4 dengan kop praktik, status DRAF/BATAL/DIGANTIKAN, dan pengesahan elektronik.
- `catatDokumen`: audit `dokumen.pratinjau`, `dokumen.cetak`, dan `dokumen.pdf` dengan jenis dan versi, tanpa isi medis.
- `src/lib/icd-csv.ts`: parser RFC 4180 untuk impor. Penulis CSV belum ada.

## 3. Celah yang ditemukan

| No | Celah | Dampak |
|---|---|---|
| X-01 | Tidak ada ekspor CSV untuk daftar mana pun | Dokter tidak bisa mengolah data di Excel (rekap kunjungan, laporan dinas, pemeriksaan silang pembayaran) |
| X-02 | Tidak ada laporan per periode | Rekap bulanan kunjungan, tindakan, dan pembayaran harus dihitung manual dari dashboard atau per kunjungan |
| X-03 | Filter periode hanya preset | Tidak bisa memilih "1–31 Oktober" atau satu tahun |
| X-04 | Tindakan dan pembayaran tidak punya tampilan lintas kunjungan | Tidak ada sumber untuk ekspor rinci |
| X-05 | Tidak ada pemilihan baris di tabel | "Data terpilih" belum mungkin |
| X-06 | Belum ada aturan audit dan privasi untuk ekspor massal | PRD mewajibkan audit ekspor. Ekspor banyak NIK sekaligus lebih berisiko daripada satu dokumen |
| X-07 | Salinan rekam medis lengkap (semua kunjungan dalam satu berkas) belum ada | Rujukan atau permintaan salinan harus mengunduh dokumen per kunjungan. Format resminya masih menunggu SOP (PRD § cetak/ekspor) |

## 4. Prinsip pembagian fitur

| | Dokumen (sudah ada) | Ekspor (usulan) | Backup (sudah ada) |
|---|---|---|---|
| Tujuan | Salinan resmi untuk pasien, rujukan, arsip kertas | Data untuk dibaca, diolah, atau dilaporkan | Memulihkan seluruh aplikasi bila komputer rusak |
| Isi | Satu pasien, satu kunjungan, atau satu consent, sesuai versi | Banyak baris menurut filter atau periode, kolom dapat dipilih | Seluruh database, konfigurasi, dan audit |
| Format | PDF berkop, siap cetak | CSV (Excel) dan PDF laporan | `.bdbak` terenkripsi, hanya dapat dibuka aplikasi |
| Dapat dipulihkan ke aplikasi | Tidak | **Tidak**. Bukan alat migrasi atau impor balik | Ya, lewat Restore |
| Enkripsi | Tidak (dokumen untuk dibagikan) | Tidak, dengan peringatan dan konfirmasi | Ya, sandi backup terpisah |
| Tempat | Menu Dokumen di workspace, detail pasien, detail riwayat | Tombol Ekspor di daftar Data Pasien dan Riwayat | Pengaturan › Backup |

Teks di dialog ekspor wajib menyatakan: "Ekspor bukan backup. Untuk menyimpan seluruh data agar dapat dipulihkan, gunakan Pengaturan › Backup."

## 5. Rekomendasi fitur

### P1: kebutuhan utama

**E1. Ekspor daftar pasien (CSV)**: tombol Ekspor di halaman Data Pasien.

- Cakupan: sesuai filter dan pencarian saat ini (bawaan), atau seluruh pasien.
- Kolom bawaan: Nomor RM, Nama, Jenis kelamin, Tanggal lahir, Umur, Jenis pasien, Kontak, Status (aktif/nonaktif), Terdaftar, Kunjungan terakhir, Jumlah kunjungan.
- Kolom sensitif hanya bila dicentang: NIK, Alamat, Alergi, Riwayat penyakit. NIK bawaan **disamarkan** (`samarkanNik`, sudah ada).
- Pasien nonaktif ikut hanya bila filternya memilih nonaktif atau semua.

**E2. Ekspor riwayat pemeriksaan (CSV)**: tombol Ekspor di halaman Riwayat Pemeriksaan. Satu dialog, pilihan **Data**:

| Data | Satu baris = | Kolom inti |
|---|---|---|
| Kunjungan | satu kunjungan | Tanggal, Jam, Nomor RM, Nama, Kunjungan ke, Status, Versi berlaku, Dikoreksi (ya/tidak), Diagnosis utama (kode, nama), Jumlah tindakan, Total tagihan, Status bayar, Disahkan pada |
| Diagnosis | satu diagnosis | Tanggal, Nomor RM, Nama, Kunjungan ke, Versi, Peran (utama/sekunder), Kode ICD-10, Nama diagnosis |
| Tindakan | satu tindakan | Tanggal, Nomor RM, Nama, Kunjungan ke, Versi, Tindakan, Kode ICD-9-CM, Gigi, Jumlah |
| Pembayaran | satu pembayaran | Tanggal bayar, Nomor transaksi, Nomor RM, Nama, Kunjungan ke, Subtotal, Potongan, Alasan potongan, Total, Diterima, Metode, Status bayar, Diubah setelah final (ya/tidak) |

- Cakupan: filter saat ini (status, pencarian) ditambah **periode**. Preset yang sudah ada ditambah **Bulan ini, Bulan lalu, Tahun ini**, dan **rentang tanggal bebas** (X-03).
- Hanya kunjungan final dan batal, sama seperti daftar Riwayat. Isi diambil dari **versi berlaku**. Kolom Versi dan Dikoreksi membuat perubahan terlihat.
- Kunjungan batal ikut dengan Status "Batal" dan nilai kosong untuk tindakan dan pembayaran, kecuali filter memilih Final saja. Sesuai aturan statistik, batal tidak dijumlahkan di laporan PDF.
- Di **Detail Pasien**, tombol Ekspor membuka dialog yang sama dengan pasien sudah terkunci ("Riwayat Rina Sintetis"). Tidak ada dialog kedua.

**E3. Audit, privasi, dan integritas ekspor**: wajib untuk E1 dan E2 (lihat bagian 7).

### P2: laporan PDF dan rentang tanggal

**E4. Laporan periode (PDF)**: di dialog Ekspor Riwayat, format PDF.

- Template A4 landscape dengan kop praktik yang sama dengan dokumen. Berisi ringkasan (jumlah kunjungan, pasien, tindakan terbanyak, diagnosis terbanyak, total pembayaran per metode), lalu tabel rinci sesuai pilihan Data.
- Footer: "Halaman x dari y · Dibuat di BrinaDental ERM oleh {dokter} pada {waktu} · Filter: {ringkasan filter}".
- Ini rekap praktik, **bukan laporan akuntansi** (di luar ruang lingkup PRD). Tidak ada jurnal, pajak, atau laba.
- E1 tidak mendapat PDF. Daftar identitas massal sebagai PDF tidak punya kegunaan yang jelas dan memperbesar risiko. Dokumen identitas per pasien sudah ada.

**E5. Pemilih rentang tanggal** di filter Riwayat dan Rekam Medis: dipakai daftar maupun ekspor, jadi apa yang terlihat sama dengan yang diekspor.

### P3: menunggu kebutuhan atau SOP

- **E6. Data terpilih.** Kotak centang per baris di Data Pasien dan Riwayat, ditambah tombol "Ekspor terpilih (n)". Sebagian besar kebutuhan sudah tertutup oleh filter dan periode. Tambahkan bila dokter memang memintanya, karena perlu mengubah tabel dan navigasi keyboard.
- **E7. Salinan rekam medis lengkap pasien (PDF).** Gabungan semua kunjungan final dalam satu berkas, untuk permintaan salinan dan rujukan, di menu **Dokumen** Detail Pasien sebagai jenis dokumen baru, bukan di Ekspor. Menunggu format salinan resmi menurut SOP.

### Yang sengaja tidak direkomendasikan

- Ekspor di daftar **Rekam Medis**. Daftar itu adalah daftar kerja berisi draf, sedangkan Riwayat sudah memuat semua kunjungan final dan batal. Dua tombol untuk data yang hampir sama akan membingungkan.
- Halaman atau menu baru "Laporan" atau "Ekspor". DESIGN_SYSTEM §14 membatasi enam menu utama.
- Ekspor draf. Isi draf belum sah dan dapat berubah. Draf tetap bisa dicetak per kunjungan dengan tanda DRAF.
- Ekspor audit log. Sudah ada verifikasi rantai di Pengaturan › Audit. Bila diperlukan, itu fitur terpisah.
- Impor kembali dari CSV, karena CSV bukan alat restore.

## 6. Spesifikasi format

### CSV (kompatibel Excel Windows berbahasa Indonesia)

| Aspek | Aturan | Alasan |
|---|---|---|
| Encoding | UTF-8 dengan BOM | Excel membaca huruf seperti "é" atau "ñ" dengan benar |
| Pemisah | Titik koma `;` (bawaan). Koma tersedia sebagai opsi | Excel dengan regional Indonesia memakai `;` sebagai pemisah daftar. Koma dipakai untuk desimal |
| Baris | CRLF, kutip ganda RFC 4180 untuk nilai yang memuat `;`, `"`, atau baris baru | Catatan klinis bisa berisi baris baru |
| Judul kolom | Bahasa Indonesia, tetap dan terdokumentasi | Rumus dan makro pengguna tidak rusak antarversi |
| Tanggal dan jam | `YYYY-MM-DD` dan `HH:MM` di zona waktu praktik, kolom terpisah | Dapat diurutkan dan tidak bergantung format regional |
| Uang | Bilangan bulat rupiah tanpa titik ribuan (`150000`) | Langsung bisa dijumlahkan di Excel |
| Status | Label yang sama dengan aplikasi (`Final`, `Batal`, `Lunas`) | Konsisten dengan layar |
| NIK, Nomor RM, Kode | Nomor RM dan kode sudah teks. NIK lengkap ditulis `="9900…"` (hanya digit, dibuat aplikasi) | Excel mengubah 16 digit menjadi notasi ilmiah dan menghilangkan digit terakhir |
| Injeksi rumus | Nilai isian pengguna yang diawali `=`, `+`, `-`, `@`, tab, atau CR diberi awalan `'` | Mencegah CSV injection saat dibuka di Excel |
| Satu berkas, satu tabel | Tanpa baris judul atau metadata di dalam CSV | Tetap bisa dibaca mesin. Metadata dicatat di audit dan nama berkas |
| Nama berkas | `Riwayat-Tindakan_2026-10-01_2026-10-31.csv`, `Data-Pasien_2026-12-03.csv` | Tanpa nama pasien, kecuali ekspor satu pasien yang memakai Nomor RM, sama seperti dokumen |
| Ukuran | Dialirkan per 1.000 baris; batas wajar 200.000 baris dengan pesan bila terlampaui | Uji kinerja T12: 50.000 kunjungan |

### PDF laporan

- Memakai komponen dokumen yang ada: kop, tipografi, warna, dan nomor halaman. Ditambah orientasi landscape dan header tabel yang berulang di setiap halaman.
- Menampilkan filter dan periode di bawah judul, serta jumlah baris dan total di akhir tabel.
- Kunjungan yang dikoreksi diberi tanda "dikoreksi, versi n". Kunjungan batal tampil dengan label Batal dan tidak masuk total.
- Disimpan lewat jalur `dokumen:buat` dan `dokumen:simpan` yang ada, sehingga pratinjau, cetak, dan audit `dokumen.pdf` ikut berlaku.

## 7. Privasi, keamanan, integritas, dan audit

**Privasi**

- Kolom sensitif (NIK, alamat, kontak, alergi, riwayat penyakit, catatan klinis S/O) tidak tercentang secara bawaan dan diberi label "Sensitif".
- Bila ekspor memuat kolom sensitif untuk lebih dari satu pasien, dialog meminta **konfirmasi tindakan** (kotak centang) sebelum menyimpan, dan server menolak permintaan tanpa konfirmasi itu. Otorisasinya sesi login dokter yang aktif; tidak ada kata sandi ulang (diubah Desember 2026 agar dokter cukup login sekali).
- Peringatan tetap di dialog: "Berkas ekspor tidak dienkripsi. Simpan di drive yang terlindungi BitLocker dan hapus bila tidak diperlukan."
- Tidak ada berkas sementara di luar folder yang dipilih pengguna. Data tidak pernah dikirim ke jaringan. Nama dan NIK pasien tidak muncul di judul jendela, notifikasi, atau log.

**Penyimpanan lokal**

- Selalu lewat dialog Simpan bawaan Windows (`showSaveDialog`), dengan folder awal Dokumen atau folder ekspor terakhir dan filter `.csv` atau `.pdf`.
- Berkas ditulis proses utama. Halaman hanya mengirim permintaan ekspor tervalidasi, bukan path bebas. Pola keamanannya sama dengan `dokumen:simpan`.
- Setelah tersimpan: toast "Ekspor tersimpan" dengan tombol Buka folder, hanya untuk berkas yang baru disimpan.

**Integritas**

- Data dibaca dalam satu transaksi `REPEATABLE READ`, sehingga semua baris berasal dari satu titik waktu walaupun autosave berjalan.
- Hanya versi berlaku. Nomor versi dan tanda koreksi ikut, dan pembayaran yang diubah setelah final ditandai.
- Jumlah baris di dialog pratinjau sama dengan jumlah baris berkas. Hash SHA-256 berkas dicatat di audit, sehingga keaslian salinan dapat dicek kemudian.

**Audit**

- Aksi baru: `ekspor.csv` dan `ekspor.pdf`, dengan kategori "Dokumen dan ekspor" di halaman Audit.
- Ringkasan audit berisi data, filter, periode, kolom (sensitif ditandai), jumlah baris, nama berkas, ukuran, dan SHA-256. **Tidak** memuat isi data pasien.
- Ekspor yang dibatalkan di dialog Simpan tidak dicatat sebagai ekspor. Ekspor yang gagal ditulis dicatat dengan alasan.

## 8. Rancangan UI/UX

### Penempatan

| Halaman | Tombol | Isi |
|---|---|---|
| Data Pasien | **Ekspor** (outline, ikon unduh) di header halaman, di samping Pasien baru | E1 |
| Riwayat Pemeriksaan | **Ekspor** di header halaman | E2 dan E4 |
| Detail Pasien | **Ekspor riwayat** di menu Dokumen yang sudah ada, di bawah garis pemisah | Dialog E2 dengan pasien terkunci |
| Workspace dan Detail Riwayat | Tidak berubah | Menu Dokumen tetap untuk PDF per kunjungan |

### Dialog Ekspor (Riwayat)

```
┌ Ekspor riwayat pemeriksaan ─────────────────────────── × ┐
│ Format     (•) CSV untuk Excel   ( ) PDF laporan         │
│ Data       [Kunjungan ▾]  Kunjungan · Diagnosis ·        │
│                           Tindakan · Pembayaran          │
│ Periode    [Bulan lalu ▾]  1 Nov 2026 – 30 Nov 2026      │
│ Status     [Final dan batal ▾]   Pencarian: "Sari"       │
│                                                          │
│ Kolom      ☑ Tanggal ☑ Nomor RM ☑ Nama ☑ Status ☑ Versi  │
│            ☐ NIK  Sensitif     ☐ Catatan klinis  Sensitif│
│                                                          │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ 1.248 baris · 312 pasien · 14 kolom                  │ │
│ │ Ekspor bukan backup. Berkas tidak dienkripsi.        │ │
│ └──────────────────────────────────────────────────────┘ │
│                             [Batal]  [Simpan sebagai…]   │
└──────────────────────────────────────────────────────────┘
```

- Filter halaman terbawa ke dialog dan dapat diubah di sana. Jumlah baris dihitung ulang saat pilihan berubah.
- Pilihan "Ekspor bukan backup" berupa teks keterangan, tidak perlu dicentang.
- Bila kolom sensitif dipilih untuk lebih dari satu pasien, kotak konfirmasi muncul dan Simpan sebagai baru aktif setelah dicentang.
- Format PDF membuka pratinjau dokumen yang sudah ada (halaman `/cetak`), dengan tombol Simpan PDF dan Cetak yang sama.
- Kosong: "Tidak ada data pada periode dan filter ini", dan tombol Simpan nonaktif.
- Mengikuti design system: dialog `md`, tema terang dan gelap, garis fokus, dan bisa dipakai sepenuhnya dengan keyboard.

## 9. Dampak implementasi

| Area | Perubahan | Risiko |
|---|---|---|
| Database | **Tidak ada migrasi.** Memakai tabel dan indeks yang ada; audit memakai `audit_log` | Rendah |
| Server | Modul baru `src/server/ekspor/` (kueri per data, penulis CSV, ringkasan audit); route handler streaming untuk CSV | Sedang: kueri lintas tabel perlu diuji dengan 50.000 kunjungan |
| Proses utama | IPC baru `ekspor:simpan` (dialog Simpan + tulis berkas + hash), mengikuti pola `dokumen:simpan` | Rendah |
| UI | `DialogEkspor`, tombol di 2 halaman + 1 item menu, pemilih rentang tanggal untuk filter | Sedang: komponen baru, perlu uji keyboard dan tata letak |
| Dokumen | Template laporan landscape (E4), jenis dokumen baru | Sedang |
| Tes | Unit penulis CSV (BOM, `;`, kutip, injeksi rumus, NIK); integrasi isi dan jumlah per data dan periode, versi berlaku, batal; E2E dialog, sandi untuk kolom sensitif, berkas tersimpan, audit | — |
| Kinerja | Ekspor 50.000 baris diukur di `test:kinerja` | Rendah |
| Dokumentasi | Kolom CSV per data dicatat di `docs/EKSPOR.md` | — |

Perkiraan urutan kerja: E3 dan penulis CSV → E2 → E1 → E5 → E4. E6 dan E7 menunggu keputusan.

## 10. Keputusan (disetujui)

1. Penempatan: Ekspor hanya di Data Pasien, Riwayat, dan menu Dokumen Detail Pasien, tanpa ekspor di daftar Rekam Medis dan tanpa menu baru.
2. Pemisah CSV bawaan titik koma (`;`) untuk Excel regional Indonesia.
3. Kolom sensitif tidak tercentang secara bawaan, NIK disamarkan, dan ekspor sensitif lebih dari satu pasien wajib dikonfirmasi (tanpa kata sandi ulang; sesi login dokter menjadi dasar otorisasi).
4. Ekspor hanya data final dan batal dari versi berlaku, tanpa draf.
5. Prioritas: P1 (E1–E3) dulu, P2 (E4–E5) berikutnya. P3 (E6 data terpilih, E7 salinan rekam medis lengkap) menunggu kebutuhan dan SOP.
6. Laporan PDF adalah rekap praktik, bukan laporan akuntansi.

## 11. Status implementasi P1

| Butir | Implementasi |
|---|---|
| E1 Data pasien CSV | Tombol **Ekspor** di header Data Pasien, mengikuti filter status dan pencarian daftar |
| E2 Riwayat CSV | Tombol **Ekspor** di header Riwayat (filter status, periode, pencarian) dan **Ekspor riwayat (CSV)** di menu Dokumen Detail Pasien (satu pasien). Pilihan data: kunjungan, diagnosis, tindakan, pembayaran |
| E3 Privasi, integritas, audit | Kolom sensitif bertanda dan tidak dipilih bawaan; NIK disamarkan kecuali "Tampilkan NIK lengkap"; konfirmasi tindakan untuk kolom sensitif lintas pasien, diperiksa juga di server (label audit lama `ekspor.autentikasi_gagal` tetap untuk log sebelumnya); berkas dibuat setelah lokasi dipilih di dialog Windows, dibaca dalam satu transaksi REPEATABLE READ; audit `ekspor.csv` berisi dataset, kolom, filter (pencarian hanya ya/tidak), jumlah baris, nama berkas, ukuran, dan SHA-256, tanpa data pasien |

Format: **Excel (.xlsx) bawaan**, ditulis tanpa pustaka luar (`src/server/ekspor/xlsx.ts`): kop praktik (nama praktik, dokter, SIP/STR, alamat, telepon) dari profil, judul dan filter, kepala tabel beku dengan filter, tanggal sebagai tanggal Excel, rupiah berformat ribuan, lebar kolom menyesuaikan isi, baris jumlah (total rupiah untuk kunjungan dan pembayaran), blok tanda tangan dokter, siap cetak A4 lanskap dengan kepala tabel berulang dan nomor halaman. Semua isian ditulis sebagai teks, bukan rumus. **CSV** tetap tersedia untuk diolah aplikasi lain; nomor berdigit (NIK, telepon) ditulis sebagai teks agar nol di depan tidak hilang. Audit memakai `ekspor.xlsx` atau `ekspor.csv`.

Aturan data: daftar pasien menghitung kunjungan tanpa yang batal; dataset kunjungan memuat final dan batal (isi klinis dan tagihan kunjungan batal dikosongkan); diagnosis, tindakan, dan pembayaran hanya dari kunjungan final dan versi berlaku. Draf tidak pernah ikut. Batas 200.000 baris per berkas.

Berkas: `src/lib/csv.ts`, `src/lib/ekspor.ts`, `src/server/ekspor/service.ts`, `src/app/(app)/ekspor-actions.ts`, `src/app/api/internal/ekspor/route.ts`, `electron/services/ekspor.ts`, `src/components/ekspor/dialog-ekspor.tsx`.

Uji: `tests/unit/ekspor.test.ts` (format CSV, injeksi rumus, NIK, validasi), `tests/integration/ekspor.test.ts` (isi per dataset, draf dan batal, jumlah pratinjau sama dengan berkas, audit tanpa data pasien, token sekali pakai), langkah E2E "ekspor" (tiga titik masuk, kata sandi salah/benar, berkas tertulis, audit).

## 12. Status implementasi P2

| Butir | Implementasi |
|---|---|
| E5 Rentang tanggal | Periode bersama di `src/lib/periode.ts`: Hari ini, 7 hari terakhir, 30 hari terakhir, **Bulan ini, Bulan lalu, Tahun ini**, Semua waktu, dan **Pilih tanggal** (rentang bebas, parameter `dari` dan `sampai`). Dipakai daftar Riwayat dan Rekam Medis, sehingga yang terlihat sama dengan yang diekspor. Memilih "Pilih tanggal" memunculkan dua kolom tanggal; daftar baru berubah setelah salah satu tanggal diisi. Tanggal dihitung per hari kalender di zona praktik (batas akhir inklusif); tanggal terbalik ditukar. Halaman Audit memakai preset yang sama tanpa rentang bebas |
| E4 Laporan PDF | Format ketiga **PDF laporan** di dialog Ekspor Riwayat dan Detail Pasien (tidak untuk Data Pasien). "Buka pratinjau" membuka halaman pratinjau dokumen yang sudah ada (`/cetak?jenis=laporan`), sehingga Simpan PDF, Cetak, dan pilihan printer sama dengan dokumen lain. A4 lanskap dengan kop praktik; ringkasan (kunjungan final, pasien, tindakan, total dibayar, tindakan terbanyak, diagnosis terbanyak, pembayaran per metode), lalu tabel rinci sesuai data dan kolom yang dipilih dengan kepala tabel berulang, baris jumlah dan total rupiah, serta blok tanda tangan dokter penanggung jawab |

Aturan laporan: ringkasan hanya dari kunjungan final dan versi berlaku. Kunjungan batal disebut jumlahnya ("n kunjungan batal tidak dihitung"), tampil dengan label Batal di tabel kunjungan, dan tidak masuk total. Draf tidak pernah ikut. Ringkasan dan tabel dibaca dalam satu transaksi REPEATABLE READ. Kata sandi untuk kolom sensitif lintas pasien berlaku sama seperti Excel dan CSV.

Penyimpanan dan audit: permintaan yang disetujui disimpan dengan token acak (berlaku 60 menit, hanya di memori server). Audit `ekspor.pratinjau`, `ekspor.pdf`, dan `ekspor.cetak` berisi data, format, kolom, filter, rentang tanggal, dan jumlah baris, tanpa data pasien. Nama berkas memakai rentang periode, mis. `Laporan-Kunjungan_2026-11-01_2026-11-30.pdf`; Excel dan CSV kini juga begitu bila periodenya dibatasi.

Penyimpangan dari §6: kaki halaman memuat nama praktik, judul, dan periode di kiri serta "Halaman x dari y" di kanan, sama seperti dokumen lain. Filter dan keterangan "rekap praktik, bukan laporan akuntansi" ditulis di bawah kop agar kaki halaman tetap satu baris. Hash SHA-256 belum dicatat untuk PDF, karena berkas ditulis lewat jalur `dokumen:simpan` yang sama dengan dokumen lain.

Berkas: `src/lib/periode.ts`, `src/server/ekspor/laporan.ts`, `src/components/dokumen/laporan.tsx`, `src/components/shell/filter-bar.tsx` (pemilih rentang), serta perubahan kecil di `src/lib/dokumen.ts`, `electron/services/dokumen.ts` (kertas lanskap), dan dialog Ekspor.

Uji: `tests/unit/periode.test.ts` (preset, pergantian tahun, kabisat, URL, label, nama berkas, validasi), `tests/integration/ekspor.test.ts` (ringkasan final/batal, audit laporan, batas rentang di zona praktik untuk daftar, berkas, dan laporan), langkah E2E "laporan periode" (pemilih rentang, PDF lanskap tersimpan, nama berkas, audit).

## 13. Status implementasi P3

| Butir | Implementasi |
|---|---|
| E6 Data terpilih | Kotak centang per baris dan "pilih semua di halaman ini" di tabel Data Pasien dan Riwayat. Setelah ada yang dipilih muncul bilah "n dipilih" dengan **Ekspor terpilih (n)** dan **Batalkan pilihan**; baris terpilih diberi latar. Pilihan bertahan saat pindah halaman daftar dan dikosongkan saat filter atau pencarian berubah. Paling banyak 500 baris. Ekspor terpilih memakai dialog yang sama (Excel, CSV, dan PDF laporan untuk riwayat) |
| E7 Salinan rekam medis lengkap | Jenis dokumen baru **Salinan rekam medis** di menu Dokumen Detail Pasien (aktif bila ada kunjungan final). Berisi identitas pasien, daftar kunjungan dalam salinan, lalu isi setiap kunjungan final dari versi berlaku: anamnesis, diagnosis, rencana, odontogram, consent, tindak lanjut, tindakan, pembayaran, dan pengesahan elektronik per kunjungan. Setiap kunjungan dimulai di halaman baru. Pratinjau, Simpan PDF, Cetak, dan audit `dokumen.*` sama dengan dokumen lain |

Aturan data terpilih: yang diekspor tepat baris yang dipilih, filter daftar (status, periode, pencarian) tidak berlaku lagi. Draf tidak pernah ikut; untuk diagnosis, tindakan, dan pembayaran hanya kunjungan final. Audit mencatat jumlah baris terpilih (`filter.terpilih`), bukan daftar pasiennya. Nama berkas memakai tanggal ekspor.

Aturan salinan: kunjungan batal dan draf tidak dimasukkan dan hanya disebut jumlahnya di keterangan awal. Paling banyak 300 kunjungan per salinan; bila lebih, keterangan menyebutkannya.

Catatan SOP: format salinan mengikuti dokumen rekam medis per kunjungan yang sudah ada, karena format salinan resmi menurut SOP (PRD § cetak/ekspor) belum ditetapkan. Bila SOP menetapkan format lain (mis. lembar pernyataan salinan, nomor permintaan, atau tanda tangan petugas), cukup menyesuaikan `src/components/dokumen/salinan.tsx`.

Berkas: `src/components/ekspor/pilihan-baris.tsx`, `src/components/dokumen/salinan.tsx`, `muatSalinanRekamMedis` di `src/server/dokumen.ts`, serta parameter `ids` di `src/lib/ekspor.ts` dan `src/server/ekspor/service.ts`.

Uji: unit (validasi `ids`, nama berkas), integrasi (baris terpilih tanpa draf dan batal di data final, filter daftar diabaikan, laporan terpilih, isi dan urutan salinan), langkah E2E "ekspor terpilih dan salinan rekam medis lengkap".
