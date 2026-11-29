# BrinaDental ERM — Implementation Plan

| Informasi | Keterangan |
|---|---|
| Acuan | `PRD.md`, `DESIGN_SYSTEM.md`, `KEPUTUSAN.md`, `TECHNICAL_DESIGN.md` |
| Tanggal | 29 November 2026 |
| Status | Draf untuk ditinjau |
| Target | v1.0.0 |

Rencana ini mengurutkan pekerjaan menjadi tahap yang masing-masing menghasilkan aplikasi yang bisa dijalankan dan diuji. Satu tahap dianggap selesai hanya jika definisi selesainya terbukti lewat tes atau bukti manual di `tests/evidence/`, bukan karena tugasnya dicentang.

## Aturan kerja di semua tahap

- Semua data development dan test adalah **data sintetis**. Seed hanya berjalan di mode development/test dan tidak ikut dalam build produksi.
- Tidak ada mock data, `localStorage`, atau UI tanpa fungsi sebagai pengganti PostgreSQL. Tombol yang belum berfungsi tidak ditampilkan.
- Setiap mutasi melalui service domain + transaksi + audit (TECHNICAL_DESIGN §5.1).
- Gerbang mutu per merge: `lint`, `typecheck`, unit + integration test lulus, build Windows berhasil.
- Kode tanpa komentar kecuali benar-benar perlu, dan singkat.
- Tidak menambah modul di luar ruang lingkup PRD tanpa persetujuan.
- Item **[menunggu]** dibangun dengan struktur yang siap diubah lewat data/konfigurasi, dan ditandai jelas di UI development.

## Ringkasan tahap

```mermaid
flowchart LR
    T0[T0 Spike<br/>packaging] --> T1[T1 Fondasi<br/>shell & token]
    T1 --> T2[T2 Setup,<br/>login, sesi]
    T2 --> T3[T3 Data Pasien]
    T3 --> T4[T4 Workspace<br/>& versioning]
    T4 --> T5[T5 Odontogram]
    T4 --> T6[T6 Consent]
    T5 --> T7[T7 Tindakan,<br/>pembayaran,<br/>finalisasi]
    T6 --> T7
    T7 --> T8[T8 Riwayat,<br/>dashboard, master]
    T8 --> T9[T9 Backup,<br/>restore, audit]
    T9 --> T10[T10 Installer<br/>& auto update]
    T8 --> T11[T11 SATUSEHAT<br/>sandbox]
    T10 --> T12[T12 Hardening<br/>& UAT]
    T11 --> T12
```

| Tahap | Isi | Bergantung pada | AC utama |
|---|---|---|---|
| T0 | Spike packaging Electron + Next + PostgreSQL | — | AC-01 (awal) |
| T1 | Fondasi repo, token, shell, komponen dasar | T0 | AC-25 (awal) |
| T2 | Setup awal, login, sesi, recovery | T1 | AC-02, AC-03 |
| T3 | Data Pasien | T2 | AC-04, AC-05 |
| T4 | Workspace pemeriksaan, versioning, autosave, Anamnesis, Tindak Lanjut | T3 | AC-06, AC-10, AC-13 |
| T5 | Odontogram | T4 | AC-07, AC-08 |
| T6 | Informed consent + mode layar pasien | T4 | AC-09 |
| T7 | Tindakan, pembayaran, finalisasi, koreksi, batal | T5, T6 | AC-11, AC-12, AC-14 |
| T8 | Riwayat, dashboard, data master, importer ICD-10 | T7 | AC-15, AC-16 |
| T9 | Backup, restore, audit, status database | T8 | AC-18, AC-19, AC-26 |
| T10 | Installer final, rilis, auto update, migrasi | T9 | AC-20–AC-24 |
| T11 | Integrasi SATUSEHAT (sandbox) | T8 | AC-27 (sebagian) |
| T12 | Hardening, aksesibilitas, kinerja, UAT | T10, T11 | AC-17, AC-25, AC-26, AC-28 |

T5 dan T6 dapat dikerjakan paralel setelah T4. T11 dapat berjalan paralel dengan T9–T10.

---

## T0 — Spike packaging

**Tujuan:** membuktikan sejak awal bagian paling berisiko, yaitu Electron menjalankan PostgreSQL embedded dan server Next standalone, lalu dikemas menjadi installer NSIS yang berjalan di Windows 11 bersih.

Pekerjaan:
- Inisialisasi repo `brinadental` (private), Node LTS, pnpm, TypeScript strict.
- Unduh biner PostgreSQL Windows x64 resmi via script build (bukan di-commit), pangkas komponen yang tidak perlu, catat versi dan checksum.
- `electron/services/postgres.ts`: `initdb` (scram, password acak via `safeStorage`), start pada `127.0.0.1` port bebas, health check, stop bersih, pemulihan `postmaster.pid` basi.
- `electron/services/next-server.ts`: fork Next standalone di utility process, bind `127.0.0.1`, launch token + cek `Host`.
- Satu halaman yang membaca dan menulis satu tabel lewat Prisma (driver adapter `pg`).
- `electron-builder` NSIS per-user, `deleteAppDataOnUninstall: false`.

Definisi selesai:
- Installer dipasang di Windows 11 x64 bersih (VM) tanpa Node/PostgreSQL; aplikasi terbuka sebagai window mandiri tanpa terminal atau browser.
- Data yang ditulis tetap ada setelah restart aplikasi, restart Windows, dan uninstall → install ulang.
- Mematikan paksa proses aplikasi lalu membuka kembali: database pulih tanpa intervensi.
- Port database dan server Next tidak dapat diakses dari mesin lain di jaringan; request ke server Next tanpa launch token ditolak.
- Tercatat ukuran installer, waktu startup dingin, dan pemakaian RAM sebagai baseline.

Keputusan yang mungkin muncul: jika ukuran installer atau waktu startup tidak dapat diterima, eskalasi ke user sebelum lanjut (PRD §12: perubahan platform/database butuh persetujuan).

## T1 — Fondasi aplikasi

**Tujuan:** kerangka yang dipakai semua halaman.

Pekerjaan:
- Struktur folder sesuai TECHNICAL_DESIGN §3, ESLint, Prettier, Vitest, Playwright-Electron, CI GitHub Actions (lint, typecheck, test, build).
- `tokens.css` dari DESIGN_SYSTEM §3 (Light/Dark), mapping Tailwind, tema shadcn/ui dikustomisasi, font Inter lokal, ikon Lucide.
- Tema Light/Dark/Ikuti Sistem tanpa kilatan, dibaca dari `config.json` sebelum render.
- Custom title bar (minimize, maximize/restore, close, drag, double-click, snap), ingat ukuran/posisi window dan kembalikan ke layar terlihat.
- Shell: sidebar 224/64 px dengan enam menu, profil dokter di bawah, status bar (database, internet, versi).
- Komponen dasar dengan semua state: Button, Input, Textarea, Select/Combobox, Date picker (format Indonesia), Table, Tabs, Badge, Dialog, Drawer, Toast, Tooltip, Progress, Skeleton, Empty state, Alert.
- Util: zona waktu, format rupiah/tanggal/jam, Zod helpers, error domain → pesan Indonesia.
- Prisma schema awal dan runner migrasi (TECHNICAL_DESIGN §8.4) digunakan sejak awal, termasuk di development.
- Data sintetis generator (`scripts/seed`) untuk dev/test.

Definisi selesai:
- Halaman katalog komponen (hanya build development) menampilkan setiap komponen dan state di kedua tema.
- Pasangan warna utama lulus uji kontras otomatis (AA) di kedua tema.
- Shell tidak terpotong pada 1366×768 dengan skala 100/125/150% dan 1920×1080.
- Status bar membedakan database terhubung/gagal dan internet online/offline berdasarkan pengecekan nyata.

## T2 — Setup awal, login, sesi

Pekerjaan:
- Wizard setup (560 px): Profil dokter → Identitas praktik (termasuk zona waktu) → Format nomor RM → Akun lokal → Password backup → Recovery code (tampil sekali, opsi cetak, konfirmasi sudah disimpan) → Tinjau.
- Tabel `profil_praktik`, `akun_dokter` (singleton), `sesi`, `format_rm`, `pengaturan`.
- Login (argon2id, rate limit persisten), logout, pesan salah kredensial generik.
- Kunci sesi idle 10 menit (dapat diatur), saat Windows lock/suspend; lock tercatat di server.
- Reset password lewat recovery code → recovery code baru.
- Pembuatan DEK backup saat setup, dibungkus DPAPI dan password backup.
- Audit dasar (`audit_log` + hash chain) mulai dipakai di tahap ini.
- Pengaturan: Profil dokter & praktik, Tampilan, Keamanan (ganti password, durasi idle, buat ulang recovery code).

Definisi selesai:
- AC-02: dua instalasi pada dua VM menghasilkan profil, kredensial, dan database terpisah; tidak ada jalur membuat akun kedua.
- AC-03: login benar/salah, logout, lock idle, lock saat Windows dikunci; request data medis ditolak server saat terkunci.
- Recovery code bekerja sekali, kode lama tidak berlaku lagi; tercatat di audit.
- Tidak ada rahasia di log (dicek dengan tes yang memindai output log).

## T3 — Data Pasien

Pekerjaan:
- Tabel `pasien`, `pasien_revisi`, `master_jenis_pasien` (seed: Umum).
- Daftar pasien: tabel compact, pencarian nama/RM/NIK, pagination keyset, filter aktif/nonaktif.
- Registrasi: kelompok Identitas, Sosial & kontak, Jenis pasien, Riwayat kesehatan dengan status `BELUM_DIKETAHUI`/`TIDAK_ADA_DILAPORKAN`/`ADA`.
- Nomor RM otomatis sesuai format + input manual nomor lama dengan cek unik.
- Deteksi duplikat (NIK, trigram nama + tanggal lahir) dengan dialog tinjau.
- Detail pasien: header, peringatan alergi, tab Identitas & Riwayat Kesehatan dan Riwayat Pemeriksaan (kosong sampai T4).
- Edit dengan riwayat perubahan; nonaktifkan dengan alasan; tidak ada hapus permanen.
- Ctrl+K: fokus pencarian pasien.

Definisi selesai:
- AC-04: semua field asli PRD ada; nomor RM unik di bawah percobaan paralel; umur benar di batas tanggal dan zona waktu (tes unit); duplikat terdeteksi.
- Status "Status (pernikahan)" dan "Jenis" ditandai **[menunggu]** di build development.
- Tabel default tidak menampilkan NIK penuh, alamat lengkap, atau riwayat penyakit.

## T4 — Workspace pemeriksaan dan versioning

Pekerjaan:
- Tabel `pemeriksaan`, `pemeriksaan_versi`, `diagnosis`, `tindak_lanjut`; trigger immutability.
- Daftar Rekam Medis: pencarian, filter periode/status (Draf, Final, Batal), tombol Pemeriksaan baru dengan `client_request_id`.
- Alur buat pemeriksaan: pilih pasien atau registrasi lalu kembali ke alur.
- Workspace: header pasien (nama, RM, tanggal kunjungan, dokter, status, peringatan alergi menetap), enam tab, footer status simpan + Simpan draf + Finalisasi (tombol finalisasi aktif setelah T7).
- Autosave debounce + optimistic lock `revisi` + indikator jujur; Ctrl+S; guard penutupan window/logout/pindah pasien.
- Tab Identitas: tampilan live untuk draf, konfirmasi riwayat, ubah alergi/riwayat dari workspace → `pasien_revisi` dengan sumber `WORKSPACE`.
- Tab Anamnesis: Subjektif, Objektif, Diagnosis (combobox ICD-10 dari tabel `icd10`, utama/sekunder, tambah/hapus), Rencana Perawatan.
- Importer ICD-10 versi awal untuk data sintetis (format final mengikuti file resmi di T8).
- Tab Tindak Lanjut: instruksi, tanggal kontrol opsional, "tidak ada tindak lanjut" eksplisit, riwayat tindak lanjut sebelumnya read-only.

Definisi selesai:
- AC-06: isi SOAP, pindah tab bolak-balik, tutup aplikasi, buka lagi → isi utuh; pencarian ICD-10 berjalan dengan internet diputus.
- AC-10: tindak lanjut tersimpan di kunjungan yang tepat dan terlihat pada kunjungan berikutnya.
- AC-13: draf dapat dilanjutkan dari dashboard/daftar; status tidak keliru.
- Klik ganda Pemeriksaan baru tidak membuat dua kunjungan (tes integrasi).
- Simulasi crash di tengah mengetik kehilangan paling banyak beberapa detik input terakhir.

## T5 — Odontogram

Pekerjaan:
- Tabel `odontogram`, `odontogram_gigi`, `odontogram_temuan`, `master_kondisi_gigi`.
- `odontogram-geometry.ts`: FDI permanen/sulung/campuran, posisi, 5 permukaan, hit area ≥ 32 logical px.
- Komponen SVG: orientasi kanan/kiri pasien eksplisit, pilih gigi dan permukaan, highlight pemilihan teal yang berbeda dari simbol kondisi, label `Gigi 26 — permukaan terpilih: …`, zoom/scroll internal.
- Panel detail: status gigi (belum diperiksa/normal/ada temuan), daftar temuan, tambah/sunting/hapus pada draf.
- Navigasi keyboard alternatif (daftar gigi + permukaan).
- Legenda dari master kondisi; simbol + pola + label, tidak hanya warna; varian kontras tinggi.
- Riwayat per kunjungan dan baseline dengan konfirmasi (status gigi hasil salinan = belum diperiksa).
- Kamus kondisi **sintetis** untuk development saja; dikosongkan pada produksi sampai divalidasi dokter.

Definisi selesai:
- AC-07: tes unit pemetaan FDI ↔ posisi ↔ permukaan untuk seluruh gigi dan mode; beberapa temuan pada satu gigi tidak saling menimpa; perubahan satu gigi tidak mengubah gigi lain.
- AC-08: odontogram kunjungan lama tidak berubah setelah membuat yang baru; baseline hanya tersalin setelah konfirmasi.
- Orientasi dan penomoran tetap sama setelah resize dan ganti tema (tes visual).
- Paket review untuk dokter: screenshot diagram, daftar permukaan, dan pertanyaan validasi **[menunggu]**.

## T6 — Informed consent

Pekerjaan:
- Tabel `consent` dengan trigger append-only dan `hash_isi`.
- Tab Informed Consent: pilih tindakan terkait, penjelasan indikasi/tujuan/manfaat/risiko/alternatif, pemberi persetujuan, hubungan wali, dokter penjelas, keputusan (tanpa default), alasan, metode bukti.
- Signature pad (≥ 240×120, pointer), hapus tanda tangan dengan konfirmasi, simpan PNG + strokes.
- Mode layar pasien: window/overlay fullscreen, hanya isi consent dan tanda tangan, keluar dengan password dokter.
- Riwayat keputusan (setuju → ditarik) tampil berurutan.

Definisi selesai:
- AC-09: consent disetujui dan ditolak dapat ditelusuri; penolakan tidak pernah lolos sebagai persetujuan (tes integrasi).
- Mode layar pasien tidak bisa ditinggalkan tanpa password; tidak menampilkan data lain.
- Teks consent dan label metode bukti ditandai **[menunggu]** validasi SOP; tidak ada label "sah" tanpa dasar.

## T7 — Tindakan, pembayaran, finalisasi, koreksi

Pekerjaan:
- Tabel `tindakan`, `pembayaran`, `pembayaran_revisi`, `master_tindakan` (dengan `memerlukan_consent`, `kode_icd9cm`).
- Tab Tindakan & Pembayaran: baris tindakan (dari master atau manual, jumlah bilangan bulat positif, gigi terkait opsional), nominal pembayaran per kunjungan dengan format rupiah, tanggal bayar, catatan; "belum diisi" berbeda dari Rp0.
- Finalisasi: dialog tinjau (pasien, RM, tanggal, dokter, ringkasan kelengkapan), validasi consent untuk tindakan yang memerlukannya, snapshot identitas & dokter, kunci versi, pindah ke tampilan read-only dengan waktu pengesahan.
- Koreksi: `Buat koreksi` dengan alasan, versi baru draf, perbandingan ringkas, pengesahan, versi lama `DIGANTIKAN`, buang koreksi.
- Batal pemeriksaan dari draf dengan alasan.
- Koreksi pembayaran setelah final dengan alasan dan audit, tanpa membuka isi klinis.

Definisi selesai:
- AC-11: beberapa tindakan tersimpan tanpa tertukar; tidak ada tarif, total tagihan, atau status lunas yang muncul.
- AC-12: mengubah pembayaran setelah final tidak mengubah versi klinis (dibuktikan dengan perbandingan isi versi + audit).
- AC-14: catatan asli tetap ada; versi aktif berubah hanya setelah koreksi disahkan; trigger menolak UPDATE langsung ke versi final (tes SQL langsung).
- Klik berulang pada simpan pembayaran tidak membuat entri ganda.

## T8 — Riwayat, dashboard, data master

Pekerjaan:
- Riwayat Pemeriksaan global + timeline di detail pasien dari sumber data yang sama; filter pasien/periode/status; penanda versi koreksi; detail read-only dengan enam bagian.
- Dashboard: total pasien, pemeriksaan hari ini, draf, pembayaran hari ini (berdasarkan tanggal bayar, zona praktik), akses cepat, pemeriksaan terbaru (Lanjutkan/Lihat), tindak lanjut bertanggal, grafik tren (Recharts) hanya bila ada data; empty state.
- Data Master: tab ICD-10 (pencarian, sumber, versi, status offline, read-only), tab Tindakan (nama, kode ICD-9-CM, memerlukan consent, aktif), master Jenis pasien, master kondisi gigi.
- Importer ICD-10 final sesuai file resmi **[menunggu file]**.

Definisi selesai:
- AC-15: riwayat menampilkan pasien yang benar, tanpa kunjungan ganda atau tertukar, termasuk setelah koreksi.
- AC-16: statistik dashboard cocok dengan query referensi pada dataset sintetis; instalasi kosong menampilkan nol dan empty state, bukan angka contoh.
- Menonaktifkan master tidak mengubah histori final.

## T9 — Backup, restore, audit

Pekerjaan:
- Format `.bdbak` (header, AES-256-GCM dari `pg_dump` custom format, checksum); tabel `backup_riwayat`.
- Backup harian otomatis, backup manual, pemberitahuan jadwal terlewat, peringatan lokasi di drive yang sama, retensi.
- Restore terkontrol: autentikasi ulang, buka DEK (DPAPI atau password backup), verifikasi, tampilkan dampak, backup PRE_RESTORE, restore ke database terpisah, cek integritas, tukar atomik.
- Menu Audit: daftar aktivitas dengan filter, verifikasi hash chain.
- Penanganan kegagalan database (`Database lokal tidak terhubung`, Coba lagi, Bantuan pemulihan) dan disk penuh.

Definisi selesai:
- AC-19: backup dari VM A dipulihkan ke instalasi baru di VM B dengan password backup; pasien, histori, consent (termasuk tanda tangan), pembayaran, konfigurasi, dan audit utuh; hash chain lulus.
- Backup rusak/terpotong ditolak tanpa menyentuh data aktif.
- AC-18: mematikan proses PostgreSQL saat aplikasi berjalan menampilkan pesan jelas dan pulih dengan Coba lagi; tidak ada reset atau database kosong otomatis.
- AC-26 (sebagian): aktivitas kritis tercatat dan verifikasi mendeteksi baris audit yang diubah manual.

## T10 — Installer final dan auto update

Pekerjaan:
- Konfigurasi `electron-builder` final: nama berkas, `appId`, ikon ICO, `publisherName` (produksi), asset terkemas.
- Pipeline GitHub Actions: tag → test → build → sign (jika sertifikat tersedia) → publish ke `brinadental-releases`.
- Repo rilis uji terpisah untuk pengujian update.
- State machine update di main process + dialog bergaya Sokudo dengan semua state DESIGN_SYSTEM §10.2; menu Tentang & Pembaruan.
- Pra-instal: cek perubahan belum tersimpan, ruang disk, backup PRE_UPDATE terverifikasi, konfirmasi.
- Runner migrasi pasca-update, downgrade guard, layar kegagalan dengan langkah pemulihan.
- Dokumen prosedur recovery manual (installer versi sebelumnya + restore PRE_UPDATE).

Definisi selesai:
- AC-20: rilis baru di repo uji terdeteksi, changelog tampil, dapat ditunda.
- AC-21: update v1.0.0-test → v1.0.1-test (dengan migrasi nyata) mempertahankan jumlah dan isi data (skrip pembanding sebelum/sesudah).
- AC-22: draf aktif memblokir instalasi; paket rusak ditolak; backup gagal menunda instalasi.
- AC-23: migrasi yang sengaja dibuat gagal tidak mengubah database, dan prosedur recovery berhasil dijalankan.
- AC-24: uninstall + install ulang mempertahankan data.
- Offline: status `Tidak dapat memeriksa pembaruan saat offline`; tidak ada data pasien dalam request ke GitHub (diperiksa lewat log jaringan).

## T11 — Integrasi SATUSEHAT (sandbox)

Prasyarat: kredensial sandbox dan data registrasi praktik **[menunggu]**.

Pekerjaan:
- Pengaturan integrasi dengan penyimpanan kredensial terenkripsi dan tes koneksi.
- Pencarian IHS number pasien berdasarkan NIK.
- Mapper FHIR sesuai playbook rawat jalan gigi dan resume medis rawat jalan; daftar kebutuhan data tambahan untuk dikonfirmasi dokter.
- Outbox + worker dengan backoff, idempotensi, kirim ulang, update untuk koreksi.
- Status per pemeriksaan: belum dikonfigurasi, menunggu, berhasil, gagal, perlu tinjauan.

Definisi selesai:
- Pengiriman pemeriksaan sintetis ke sandbox berhasil dan dapat diverifikasi.
- Kirim ulang tidak menggandakan resource.
- Internet putus atau layanan gagal tidak menghambat pencatatan lokal.
- AC-27 penuh baru dapat dinyatakan setelah verifikasi akses produksi bersama pihak berwenang (gate produksi).

## T12 — Hardening dan UAT

Pekerjaan:
- Aksesibilitas: urutan fokus, focus visible, label programatik, uji Narrator/NVDA, reduced motion.
- Uji resizing dan DPI pada 1366×768 dan 1920×1080 untuk semua halaman dan dialog.
- Uji kinerja dengan dataset sintetis yang disepakati; tuning indeks dan konfigurasi PostgreSQL.
- Uji offline menyeluruh (AC-17).
- Review keamanan: CSP, navigasi, IPC preload, pemindaian rahasia di repo dan installer, redaksi log.
- Checklist DESIGN_SYSTEM §14 dengan screenshot di kedua tema.
- Sesi UAT bersama dokter: alur pemeriksaan, formulir, odontogram, consent, histori, pengalaman desktop.

Definisi selesai:
- Semua AC-01–AC-28 berstatus lulus dengan bukti, atau tercatat sebagai gate produksi yang belum terpenuhi beserta alasannya.
- Tidak ada bug kritis/tinggi terbuka.
- Dokter menyetujui alur dan representasi klinis (AC-28).

---

## Gate sebelum data pasien nyata

Aplikasi boleh dipakai dengan data pasien nyata hanya jika semua butir berikut terpenuhi (PRD §4.3):

- [ ] Kamus odontogram, simbol, permukaan, dan mode dentisi divalidasi dokter.
- [ ] Template dan metode bukti informed consent disetujui sesuai SOP.
- [ ] Field wajib finalisasi disepakati.
- [ ] Data ICD-10 resmi terpasang dan versinya tercatat.
- [ ] Status/Jenis pasien dikonfirmasi.
- [ ] Installer ditandatangani dengan sertifikat produksi.
- [ ] Lokasi backup terpisah, jadwal, retensi, dan pemegang password backup disepakati; restore diuji di perangkat klien.
- [ ] BitLocker atau perlindungan disk setara aktif di perangkat klien.
- [ ] Integrasi SATUSEHAT terverifikasi sesuai kewajiban praktik.
- [ ] UAT disetujui dokter.

## Kebutuhan input dari user/klien per tahap

| Dibutuhkan paling lambat | Input |
|---|---|
| T0 | Akses pembuatan repo `brinadental` dan `brinadental-releases` |
| T3 | Konfirmasi Status/Jenis pasien (boleh menyusul, struktur sudah siap) |
| T5 | Standar kondisi & simbol odontogram dari dokter |
| T6 | Template consent dan SOP metode bukti |
| T8 | File ICD-10 resmi |
| T10 | Sertifikat code signing |
| T11 | Kredensial sandbox SATUSEHAT dan data registrasi praktik |
| T12 | Spesifikasi perangkat klien, jadwal UAT |

## Langkah pertama setelah rencana disetujui

Mulai T0. Hasilnya akan dilaporkan dengan bukti (ukuran installer, waktu startup, hasil uji di VM bersih) sebelum melanjutkan ke T1.
