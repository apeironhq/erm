# BrinaDental ERM — Technical Design

| Informasi | Keterangan |
|---|---|
| Acuan | `PRD.md`, `DESIGN_SYSTEM.md`, `KEPUTUSAN.md` |
| Tanggal | 29 November 2026 |
| Status | Draf untuk ditinjau sebelum implementasi |
| Cakupan | Arsitektur, model data, keamanan, backup, packaging, update, integrasi, pengujian |

Dokumen ini menjelaskan *bagaimana* kebutuhan PRD dipenuhi. Bila ada konflik, PRD dan KEPUTUSAN.md yang berlaku; dokumen ini diperbarui. Versi library dipilih saat implementasi (versi stabil terbaru yang didukung) dan dikunci di lockfile.

## 1. Arsitektur tingkat tinggi

```mermaid
flowchart LR
    subgraph Electron["BrinaDental ERM.exe"]
        M[Main process<br/>window, lifecycle, IPC,<br/>backup, updater, secrets]
        R[Renderer<br/>BrowserWindow sandbox]
        N[Utility process<br/>Next.js standalone server]
    end
    P[(PostgreSQL<br/>child process)]
    G[GitHub Releases<br/>brinadental-releases]
    S[SATUSEHAT API]

    M -- spawn & supervisi --> P
    M -- fork + env rahasia --> N
    R -- HTTP 127.0.0.1:port acak<br/>+ launch token --> N
    R -- IPC preload terbatas --> M
    N -- Prisma + driver pg --> P
    M -- cek/unduh update --> G
    N -- outbox worker saat online --> S
```

| Komponen | Tanggung jawab |
|---|---|
| Main process | Membuat window dan custom title bar, menjalankan dan menghentikan PostgreSQL, menjalankan server Next, menyimpan rahasia lewat `safeStorage` (DPAPI), native dialog, backup/restore (`pg_dump`/`pg_restore`), auto update, guard penutupan aplikasi, deteksi idle/lock Windows. |
| Next.js server (utility process) | UI (App Router, React Server Components), server actions dan route handlers, autentikasi sesi, logika domain, akses database via Prisma, audit, worker outbox SATUSEHAT. |
| Renderer | Menampilkan UI dari server lokal. `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Akses ke fungsi native hanya lewat API preload yang sempit. |
| PostgreSQL | Database tunggal per instalasi, berjalan sebagai child process milik aplikasi, bukan Windows service. |

### 1.1 Alasan pilihan

- **Server Next lokal (KEPUTUSAN):** server actions, RSC dan Prisma dapat dipakai normal. Server hanya bind ke `127.0.0.1` dengan port acak dan tidak pernah tampil ke dokter (PRD §13).
- **PostgreSQL sebagai child process:** tidak memerlukan hak admin untuk berjalan, tidak terekspos di jaringan, dan hidup-mati bersama aplikasi. Konsekuensinya data hanya dapat diakses saat aplikasi terbuka, yang memang sesuai model satu dokter.
- **Prisma dengan driver adapter `pg`:** menghindari packaging query engine biner terpisah dan menyederhanakan build Windows.

### 1.2 Siklus startup

1. Main process memastikan hanya satu instance (`requestSingleInstanceLock`).
2. Tampilkan splash dengan fase nyata.
3. Baca konfigurasi lokal dan rahasia (password database) dari `safeStorage`.
4. Jalankan PostgreSQL:
   - pertama kali: `initdb` dengan autentikasi `scram-sha-256` dan password acak;
   - berikutnya: deteksi `postmaster.pid` basi, lalu `pg_ctl start` dengan `listen_addresses=127.0.0.1` dan port bebas yang dipilih saat itu;
   - tunggu `pg_isready` dengan batas waktu.
5. Periksa versi skema terhadap versi aplikasi (§8.4). Migrasi tertunda hanya dijalankan pada alur update yang aman.
6. Fork server Next dengan env: `DATABASE_URL`, `PORT`, `HOSTNAME=127.0.0.1`, `LAUNCH_TOKEN`, `SESSION_SECRET`.
7. Set cookie `bd_launch` di session Electron untuk origin server, lalu muat `/`.
8. Jika langkah 4–6 gagal: tampilkan `Database lokal belum tersedia` dengan Coba lagi dan Bantuan pemulihan. Tidak membuat database baru jika data lama ada tetapi rusak.
9. Saat aplikasi berjalan, pemantau memeriksa database setiap 5 detik. Setelah dua kegagalan berturut-turut, status `pg_ctl` dan baris terakhir `postgres.log` ditulis ke `main.log`, lalu PostgreSQL dinyalakan ulang di port yang sama (maksimal dua percobaan) sehingga halaman yang terbuka tersambung kembali tanpa dimuat ulang. Layar `Database lokal tidak terhubung` hanya muncul bila pemulihan otomatis gagal.

Saat keluar: guard perubahan belum disimpan → hentikan server Next → `pg_ctl stop -m fast` → keluar. Jika aplikasi crash, startup berikutnya menangani pemulihan PostgreSQL secara normal (WAL).

## 2. Penyimpanan di disk

| Lokasi | Isi |
|---|---|
| `%LOCALAPPDATA%\Programs\BrinaDental ERM\` | Aplikasi (ditimpa saat update). Termasuk biner PostgreSQL di `resources\pgsql\`. |
| `%LOCALAPPDATA%\BrinaDental\pgdata\` | Cluster PostgreSQL. Tidak pernah disentuh installer/uninstaller. |
| `%LOCALAPPDATA%\BrinaDental\config\` | `config.json` (port terakhir, ukuran window, tema), rahasia terenkripsi DPAPI. |
| `%LOCALAPPDATA%\BrinaDental\backups\pre-update\` | Backup otomatis sebelum update/migrasi. |
| `%LOCALAPPDATA%\BrinaDental\logs\` | Log teknis berotasi, tanpa data pasien dan rahasia. |
| Lokasi backup pilihan dokter | Backup harian/manual terenkripsi (disarankan drive eksternal). |

- Instalasi **per-user** (NSIS `perMachine: false`): tidak membutuhkan admin untuk install dan update, cocok dengan electron-updater. `%LOCALAPPDATA%` sudah terlindungi per akun Windows.
- `deleteAppDataOnUninstall: false`. Uninstall tidak menghapus `pgdata` (PRD §13, AC-24).
- BitLocker direkomendasikan pada SOP perangkat (KEPUTUSAN #13). Aplikasi menampilkan status BitLocker drive data jika dapat dibaca, sebagai informasi, bukan pemblokir.
- Tanda tangan consent dan logo disimpan **di database** (`bytea`) agar satu backup memuat seluruh bukti dan integritas relasinya terjaga.

## 3. Struktur repository

```
brinadental/
├─ electron/
│  ├─ main.ts               lifecycle, window, IPC
│  ├─ preload.ts            API sempit ke renderer
│  ├─ services/
│  │  ├─ postgres.ts        initdb, start/stop, health
│  │  ├─ next-server.ts     fork utility process
│  │  ├─ secrets.ts         safeStorage
│  │  ├─ backup.ts          pg_dump/pg_restore + enkripsi
│  │  ├─ updater.ts         electron-updater state machine
│  │  └─ migrations.ts      runner migrasi aman
│  └─ windows/              title bar, guard, idle
├─ src/
│  ├─ app/                  Next.js App Router (halaman per menu)
│  ├─ server/
│  │  ├─ domain/            pasien, pemeriksaan, odontogram, consent, pembayaran, master
│  │  ├─ auth/              sesi, scrypt, recovery code, lock
│  │  ├─ audit/             hash chain
│  │  ├─ satusehat/         mapper FHIR, outbox worker
│  │  └─ db.ts              Prisma client
│  ├─ components/
│  │  ├─ ui/                shadcn/ui yang dikustomisasi
│  │  └─ clinical/          odontogram SVG, signature pad, ICD combobox
│  ├─ lib/                  format rupiah/tanggal, zona waktu, validasi Zod
│  └─ styles/tokens.css     semantic tokens Light/Dark
├─ prisma/
│  ├─ schema.prisma
│  └─ migrations/
├─ resources/               ikon (SVG/ICO), font Inter lokal, biner pgsql
├─ scripts/                 importer ICD-10, seed sintetis (dev/test saja)
└─ tests/                   unit, integration, e2e (Playwright Electron)
```

## 4. Model data

Semua tabel memakai `id` UUID v7, `created_at`/`updated_at` `timestamptz` (UTC). Tampilan dikonversi ke zona praktik. Tanggal tanpa jam (tanggal lahir, tanggal kontrol) memakai `date`. Nominal rupiah memakai `bigint` (rupiah utuh, tanpa desimal).

```mermaid
erDiagram
    PROFIL_PRAKTIK ||--|| AKUN_DOKTER : memiliki
    PASIEN ||--o{ PASIEN_REVISI : riwayat
    PASIEN ||--o{ PEMERIKSAAN : memiliki
    PEMERIKSAAN ||--|{ PEMERIKSAAN_VERSI : versi
    PEMERIKSAAN ||--o{ CONSENT : bukti
    PEMERIKSAAN ||--o| PEMBAYARAN : tagihan
    PEMBAYARAN ||--o{ PEMBAYARAN_ITEM : rincian
    PEMBAYARAN ||--o{ PEMBAYARAN_REVISI : koreksi
    PEMERIKSAAN_VERSI ||--o{ DIAGNOSIS : berisi
    PEMERIKSAAN_VERSI ||--o| ODONTOGRAM : berisi
    ODONTOGRAM ||--o{ ODONTOGRAM_GIGI : status
    ODONTOGRAM ||--o{ ODONTOGRAM_TEMUAN : temuan
    PEMERIKSAAN_VERSI ||--o{ TINDAKAN : berisi
    PEMERIKSAAN_VERSI ||--o| TINDAK_LANJUT : berisi
    CONSENT }o--o{ TINDAKAN : menjelaskan
    ICD10_SUMBER ||--o{ ICD10 : berisi
    MASTER_TINDAKAN ||--o{ TINDAKAN : referensi
    MASTER_KONDISI_GIGI ||--o{ ODONTOGRAM_TEMUAN : referensi
```

### 4.1 Konfigurasi dan akun

| Tabel | Kolom penting | Catatan |
|---|---|---|
| `profil_praktik` | nama_dokter, str, sip, nama_praktik, alamat, telepon, logo (bytea), zona_waktu (`Asia/Jakarta`/`Asia/Makassar`/`Asia/Jayapura`), idle_menit (default 10) | Satu baris. Perubahan dicatat di audit. |
| `akun_dokter` | username, password_hash (scrypt), recovery_hash (scrypt), gagal_login, terkunci_sampai, password_diubah_at | Constraint satu baris (`CHECK (singleton)` + unique). Tidak ada tabel role. |
| `sesi` | token_hash, dibuat_at, aktivitas_terakhir_at, dikunci_at, berakhir_at | Sesi server; lock juga dicatat di server. |
| `format_rm` | prefix, panjang_angka, nomor_berikutnya | Diatur saat setup (KEPUTUSAN #15). |
| `pengaturan` | key/value tipis: tema, kepadatan tabel, jadwal backup, lokasi backup | Tema juga disalin ke `config.json` agar tersedia sebelum login. |

### 4.2 Pasien

| Tabel | Kolom penting |
|---|---|
| `pasien` | nomor_rm (unique, text), nama, tempat_lahir, tanggal_lahir, jenis_kelamin, nik (text, nullable, unique bila terisi), alamat, agama, pekerjaan, status_pernikahan, jenis_pasien (FK master, default Umum), kontak, riwayat_penyakit (text), riwayat_penyakit_status, alergi (text), alergi_status, aktif, dinonaktifkan_alasan, ihs_number (SATUSEHAT, nullable) |
| `pasien_revisi` | pasien_id, nilai_sebelum (jsonb), nilai_sesudah (jsonb), alasan, sumber (`DATA_PASIEN`/`WORKSPACE`), pemeriksaan_id (nullable) |
| `master_jenis_pasien` | nama, aktif (seed: Umum) |

- `alergi_status` dan `riwayat_penyakit_status`: `BELUM_DIKETAHUI` \| `TIDAK_ADA_DILAPORKAN` \| `ADA`. Default `BELUM_DIKETAHUI`, tidak pernah otomatis menjadi "tidak ada" (PRD §6.1, §10.6).
- **Nomor RM:** dibuat dalam transaksi `SELECT … FOR UPDATE` pada `format_rm`, diformat `prefix + angka berpadding`. Input manual nomor lama diizinkan dengan cek unik. Disimpan sebagai string.
- **Deteksi duplikat** sebelum simpan: NIK sama (pasti), atau kemiripan nama (`pg_trgm` ≥ ambang) + tanggal lahir sama. Hasilnya ditampilkan untuk ditinjau; tidak pernah digabung otomatis.
- **Umur** dihitung di server dari `tanggal_lahir` terhadap tanggal kunjungan di zona praktik; tidak disimpan kecuali dalam snapshot final.
- Pasien tidak bisa dihapus permanen; hanya dinonaktifkan dengan alasan.

### 4.3 Pemeriksaan dan versi

Inti integritas: **isi klinis selalu milik sebuah versi**. Versi final bersifat immutable; koreksi adalah versi baru.

| Tabel | Kolom penting |
|---|---|
| `pemeriksaan` | pasien_id, nomor_kunjungan, waktu_kunjungan (timestamptz, default saat dibuat, dapat diubah selama Draf), status (`DRAF`/`FINAL`/`BATAL`), versi_aktif_id, batal_alasan, batal_at, client_request_id (unique) |
| `pemeriksaan_versi` | pemeriksaan_id, nomor_versi, jenis (`AWAL`/`KOREKSI`), status (`DRAF`/`DISAHKAN`/`DIGANTIKAN`/`DIBUANG`), subjektif, objektif, rencana_perawatan, snapshot_identitas (jsonb), snapshot_dokter (jsonb), koreksi_dari_versi_id, koreksi_alasan, disahkan_at, revisi (int, optimistic lock) |

Aturan:

1. **Buat pemeriksaan:** satu transaksi membuat `pemeriksaan` (DRAF) + `pemeriksaan_versi` nomor 1 (AWAL, DRAF). `client_request_id` dari UI mencegah kunjungan ganda karena klik berulang (PRD §8.4).
2. **Draf:** dapat disunting. Setiap simpan menaikkan `revisi`; simpan dengan `revisi` lama ditolak (mencegah tab/klik tumpang tindih menimpa data).
3. **Finalisasi:** validasi kelengkapan (Zod + aturan domain, mis. consent untuk tindakan yang memerlukannya) → isi `snapshot_identitas` (identitas, umur saat kunjungan, riwayat penyakit, alergi dan statusnya) dan `snapshot_dokter` (nama, STR, SIP dari profil saat itu) → versi `DISAHKAN`, `disahkan_at` → `pemeriksaan.status = FINAL`, `versi_aktif_id` → audit. Semua dalam satu transaksi.
4. **Immutability:** trigger PostgreSQL menolak `UPDATE`/`DELETE` pada `pemeriksaan_versi` berstatus `DISAHKAN` (kecuali transisi ke `DIGANTIKAN`) dan pada baris anak (diagnosis, odontogram, tindakan, tindak lanjut) yang versinya bukan `DRAF`. Perlindungan ini berlaku walaupun ada bug di aplikasi.
5. **Koreksi:** salin versi aktif (beserta seluruh anak) menjadi versi baru `KOREKSI`/`DRAF` dengan alasan wajib. Versi aktif tetap berlaku sampai koreksi disahkan (PRD §10.4). Saat disahkan: versi lama `DIGANTIKAN`, `versi_aktif_id` pindah, audit mencatat perbandingan ringkas. Koreksi yang tidak jadi dapat `DIBUANG` (tetap tersimpan).
6. **Batal:** hanya dari DRAF, alasan wajib, tidak menghapus apa pun.
7. **Status terpisah:** status medis (`pemeriksaan.status`), pembayaran (ada/tidaknya `pembayaran`), dan SATUSEHAT (`satusehat_outbox`) tidak pernah diturunkan satu dari yang lain (PRD §10.5).

### 4.4 Isi klinis per versi

| Tabel | Kolom penting | Catatan |
|---|---|---|
| `diagnosis` | versi_id, urutan, peran (`UTAMA`/`SEKUNDER`), icd_kode, icd_nama, icd_sumber_id | Kode dan nama disalin (snapshot) sehingga perubahan master tidak mengubah histori. Maksimal satu UTAMA per versi (partial unique index). |
| `tindak_lanjut` | versi_id, tidak_ada (bool), instruksi, tanggal_kontrol (date nullable) | `tidak_ada = true` hanya bila dipilih eksplisit. Tanggal kosong ≠ hari ini. |
| `tindakan` | versi_id, urutan, master_tindakan_id (nullable), nama, kode_icd9cm (nullable), jumlah (int, `CHECK > 0`), gigi_fdi (nullable), memerlukan_consent (bool, snapshot) | Nama dan flag consent disalin dari master saat dipilih; tindakan bebas diisi manual dengan flag ditentukan dokter (KEPUTUSAN #3). |

### 4.5 Odontogram

| Tabel | Kolom penting |
|---|---|
| `master_kondisi_gigi` | kode, nama, cakupan (`GIGI`/`PERMUKAAN`), kunci_simbol, token_warna, pola, kamus_versi, aktif |
| `odontogram` | versi_id (unique), dentisi (`PERMANEN`/`SULUNG`/`CAMPURAN`), baseline_dari_versi_id (nullable), baseline_dikonfirmasi_at |
| `odontogram_gigi` | odontogram_id, gigi_fdi, status (`BELUM_DIPERIKSA`/`NORMAL`/`ADA_TEMUAN`) |
| `odontogram_temuan` | odontogram_id, gigi_fdi, permukaan (enum `M`,`D`,`O_I`,`B_L`,`L_P`, nullable untuk kondisi tingkat gigi), kondisi_id, kondisi_kode, kondisi_nama (snapshot), catatan |

- **Snapshot penuh per kunjungan** (KEPUTUSAN #10): setiap versi punya odontogram sendiri. Gigi tanpa baris `odontogram_gigi` dianggap `BELUM_DIPERIKSA`; tidak ada default normal.
- **Baseline:** UI menawarkan "Gunakan kondisi kunjungan [tanggal] sebagai titik awal". Hanya setelah konfirmasi, temuan disalin sebagai data baru dengan `baseline_dari_versi_id`. Status gigi hasil salinan diset `BELUM_DIPERIKSA` sampai dokter menandainya, agar kondisi lama tidak tersimpan seolah hasil pemeriksaan baru (PRD §6.3, AC-08).
- Validasi server: `gigi_fdi` harus valid untuk mode dentisi (permanen 11–48, sulung 51–85, campuran gabungan sesuai validasi dokter); permukaan O_I dipetakan ke oklusal (posterior) atau insisal (anterior) hanya di label tampilan.
- Konstanta FDI, posisi SVG dan hit area berada di satu modul `odontogram-geometry.ts` yang diuji unit; kamus kondisi seluruhnya dari `master_kondisi_gigi` (belum di-seed untuk produksi sampai divalidasi dokter).

### 4.6 Informed consent

| Tabel | Kolom penting |
|---|---|
| `consent` | pemeriksaan_id, tindakan_terkait (jsonb daftar nama + id baris tindakan pada versi saat dibuat), penjelasan_indikasi, manfaat, risiko, alternatif, pemberi_nama, pemberi_hubungan (`PASIEN`/`WALI`/…), wali_keterangan, dokter_penjelas (snapshot), keputusan (`SETUJU`/`MENOLAK`/`DITARIK`/`TIDAK_DIPERLUKAN`), alasan, diputuskan_at, metode_bukti, tanda_tangan_png (bytea), tanda_tangan_strokes (jsonb), hash_isi, consent_sebelumnya_id |

- Consent menempel pada **pemeriksaan**, bukan versi: bukti adalah peristiwa nyata dengan waktunya sendiri, sehingga koreksi rekam medis tidak menggandakan atau memalsukan tanda tangan.
- Append-only (trigger menolak UPDATE/DELETE setelah `diputuskan_at`). Penarikan atau keputusan baru adalah baris baru yang menautkan `consent_sebelumnya_id` (PRD §6.4).
- `hash_isi` = SHA-256 dari teks penjelasan + keputusan + tanda tangan, untuk menunjukkan isi tidak berubah sejak dicatat.
- Validasi finalisasi: setiap tindakan dengan `memerlukan_consent` harus memiliki consent terakhir `SETUJU`, atau finalisasi ditolak dengan pesan yang menunjuk tindakan tersebut.
- **Mode layar pasien** (KEPUTUSAN #11): window kedua atau overlay fullscreen dari main process yang hanya memuat route `/consent/[id]/pasien`. Keluar memerlukan password dokter (verifikasi hash di server). Tidak menampilkan data pasien lain atau navigasi.

### 4.7 Pembayaran

| Tabel | Kolom penting |
|---|---|
| `pembayaran` | pemeriksaan_id (unique), nomor_transaksi (unique), nominal (bigint, jumlah yang diakui = uang diterima dikurangi kembalian), tanggal_bayar (date), catatan, metode (`MetodeBayar`), metode_keterangan, subtotal, potongan_jenis (`NOMINAL`/`PERSEN`), potongan_nilai, potongan_alasan, potongan (rupiah), total, uang_diterima, revisi |
| `pembayaran_item` | pembayaran_id (cascade), urutan, jenis (`TINDAKAN`/`OBAT`/`BAHAN`/`LAINNYA`), master_tindakan_id, nama, jumlah 1–999, tarif, tarif_master (salinan tarif master saat transaksi), subtotal |
| `nomor_transaksi_harian` | tanggal (pk), terakhir — penghitung nomor per tanggal bayar |
| `pembayaran_revisi` | pemeriksaan_id, nominal_sebelum/sesudah, tanggal_sebelum/sesudah, catatan_sebelum/sesudah, rincian_sebelum/sesudah (jsonb), alasan |

- Satu pembayaran per kunjungan, tanpa cicilan (KEPUTUSAN #1–2). **Tidak ada baris = belum ada tagihan**; total 0 berstatus "Tanpa biaya".
- Perhitungan ada di `src/lib/tagihan.ts` dan dipakai bersama oleh form dan server; server selalu menghitung ulang dari rincian dan tidak menerima angka total dari klien. Potongan persen dibulatkan ke rupiah terdekat (setengah ke atas) dan dibatasi subtotal. Status diturunkan dari `total` dan `nominal`, tidak disimpan.
- Konsistensi angka dijaga juga di database: `pembayaran_tagihan_valid` (total = subtotal − potongan, nominal = min(uang diterima, total), metode wajib), `pembayaran_potongan_valid` (persen 1–100, alasan wajib), `pembayaran_item_valid` (subtotal = jumlah × tarif).
- Pembayaran lama (sebelum migrasi `20261201130000_tagihan_pembayaran`) punya `total` NULL: tidak diberi status lunas, nominal dan tanggalnya tidak diubah, dan nomor transaksinya diisi nomor kuitansi `KW-…` yang dulu tercetak.
- `pemeriksaan_id` unique + `revisi` mencegah pembayaran ganda karena klik berulang.
- Mengubah pembayaran setelah finalisasi wajib alasan, menulis `pembayaran_revisi` dan audit, dan tidak menyentuh versi klinis (AC-12). Trigger `pembayaran_item_jaga` menerapkan aturan yang sama pada rincian: setelah final, rincian hanya boleh berubah dalam transaksi yang juga menulis revisi, kecuali baris pembayaran induknya dibuat di transaksi itu.
- Dashboard menjumlah `nominal` berdasarkan `tanggal_bayar` di zona praktik.
- Mode tarif [O] aktif sejak 1 Desember 2026. `master_tindakan.tarif` (nullable) diisi di Data Master dan menjadi nilai awal tagihan; tindakan tanpa tarif master harus diisi dokter saat membuat tagihan, sistem tidak mengarang tarif.

### 4.8 Data master

| Tabel | Kolom penting |
|---|---|
| `icd10_sumber` | nama, versi, tanggal_import, checksum_file, jumlah_kode, aktif |
| `icd10` | sumber_id, kode, nama, nama_cari (generated, lower/unaccent) |
| `master_tindakan` | nama, kode_icd9cm (nullable), memerlukan_consent, tarif (nullable, nilai awal tagihan), aktif |

- ICD-10 **read-only** di UI; hanya diisi lewat importer dari file resmi yang disediakan klien (KEPUTUSAN, teknis). Importer memvalidasi format, menghitung checksum, membuat sumber baru, dan menandai sumber lama nonaktif tanpa menghapusnya (diagnosis lama tetap menunjuk sumbernya).
- Pencarian offline: indeks GIN `pg_trgm` pada `kode` dan `nama_cari`, dengan prioritas kecocokan awalan kode.
- Referensi tidak pernah dihapus bila sudah dipakai; hanya dinonaktifkan.

### 4.9 Audit

| Tabel | Kolom penting |
|---|---|
| `audit_log` | seq (bigserial), waktu, aksi, entitas, entitas_id, ringkasan (jsonb, tanpa isi klinis lengkap), prev_hash, hash |

- Dicatat: login berhasil/gagal, lock/unlock, buka detail pasien, buat/finalisasi/koreksi/batal pemeriksaan, keputusan consent, perubahan pembayaran, perubahan profil/pasien/master, backup, restore, update, migrasi, ekspor.
- Append-only lewat trigger (tolak UPDATE/DELETE).
- **Hash chain:** `hash = SHA-256(prev_hash || seq || waktu || aksi || entitas_id || ringkasan)`. Menu Audit menyediakan "Verifikasi integritas" yang menghitung ulang rantai. Ini *tamper-evident*: dokter yang memiliki akses penuh ke perangkat secara teknis tetap bisa merusak data, tetapi perubahan terdeteksi.

### 4.10 Outbox SATUSEHAT

| Tabel | Kolom penting |
|---|---|
| `satusehat_config` | organization_id, lokasi_id, practitioner_ihs, environment (`SANDBOX`/`PRODUCTION`), client_id, client_secret_terenkripsi |
| `satusehat_outbox` | pemeriksaan_id, versi_id, resource_type, payload (jsonb), status (`MENUNGGU`/`TERKIRIM`/`GAGAL`/`PERLU_TINJAUAN`), percobaan, error_ringkas, resource_id_remote, dikirim_at |

Dirinci di §9.

## 5. Lapisan aplikasi

### 5.1 Pola server

- Setiap mutasi lewat **server action** yang memanggil service domain (`src/server/domain/*`). Service menerima input yang sudah divalidasi Zod, menjalankan satu transaksi Prisma, menulis audit dalam transaksi yang sama.
- Halaman membaca data lewat RSC. Tidak ada mock data atau `localStorage` sebagai sumber data (PRD §19).
- Error domain dipetakan ke pesan Indonesia yang dapat ditindaklanjuti; stack trace hanya ke log teknis tanpa data pasien.

### 5.2 Workspace dan autosave

- Satu route `/rekam-medis/[pemeriksaanId]` dengan enam tab sebagai bagian dari satu form state (React Hook Form + Zod). Pindah tab tidak me-unmount state.
- **Autosave** (KEPUTUSAN #9): debounce ±1,5 detik setelah berhenti mengetik, ditambah saat pindah tab dan blur. Hanya field yang berubah yang dikirim, beserta `revisi`. Indikator: `Belum disimpan` → `Menyimpan…` → `Tersimpan pukul 09.30` / `Gagal menyimpan` (dengan Coba lagi). Ctrl+S memaksa simpan.
- Konflik `revisi` (mis. dua window): tampilkan pesan dan muat ulang versi server, tidak menimpa diam-diam.
- Guard penutupan: main process bertanya ke renderer lewat IPC apakah ada perubahan belum tersimpan sebelum close/logout/update; dialog `Simpan draf` / `Buang perubahan` / `Kembali`.
- Odontogram dan tanda tangan memiliki tombol aksi eksplisit (tambah temuan, simpan tanda tangan); autosave berlaku untuk teks dan pilihan.

### 5.3 Waktu dan format

- Server menyimpan UTC. Util `lib/time.ts` mengonversi ke `profil_praktik.zona_waktu` untuk tampilan, rentang "hari ini" dashboard, dan perhitungan umur.
- Format: `Intl.NumberFormat('id-ID')` untuk rupiah (`Rp150.000`), `Intl.DateTimeFormat('id-ID')` untuk tanggal; label zona `WIB`/`WITA`/`WIT` dipetakan manual.

### 5.4 UI dan tema

- Token dari DESIGN_SYSTEM §3 didefinisikan sekali di `tokens.css` sebagai CSS variables untuk `[data-theme=light|dark]`, dipetakan ke Tailwind dan shadcn/ui. Odontogram SVG memakai variabel yang sama.
- Tema awal dibaca main process dari `config.json` dan dikirim sebelum render pertama (query/cookie) untuk mencegah kilatan; `nativeTheme` untuk Ikuti Sistem dan warna latar `BrowserWindow`.
- Font Inter dikemas lokal (`next/font/local`). Tidak ada CDN.
- Judul window selalu `BrinaDental ERM`, tidak memuat nama pasien (DESIGN_SYSTEM §1 prinsip 8).

### 5.5 Dokumen, cetak, dan PDF

- **Satu sumber data.** Dokumen memakai loader yang sama dengan halaman Riwayat (`detailRiwayat`, dengan opsi `draf` untuk versi kerja), `ambilOdontogram`, `daftarConsent`, dan `ambilPembayaran`. Tidak ada salinan data atau isi yang dihitung ulang khusus cetak. Loader dokumen ada di `src/server/dokumen.ts`; daftar jenis dokumen dan pola jalurnya di `src/lib/dokumen.ts` dan dipakai bersama oleh Next dan main process.
- **Halaman sumber.** `/dokumen/<jenis>/<id>[?versi=n]` (route group `(dokumen)`, tanpa shell aplikasi, tetap wajib sesi aktif) merender HTML A4 dari database lokal. Logo praktik dan tanda tangan consent disisipkan sebagai data URL sehingga dokumen tidak bergantung pada permintaan gambar terpisah dan tetap berjalan offline.
- **Template.** `src/components/dokumen/kerangka.tsx` (kop praktik, judul, nomor dokumen, tanda air, keterangan status, teks kaki per halaman lewat `@page` margin box) dan `bagian-medis.tsx` (bagian klinis yang dipakai ulang oleh semua jenis dokumen). Gaya di `src/app/(dokumen)/dokumen.css` memakai warna terang tetap, terlepas dari tema aplikasi.
- **Pembuatan PDF di main process** (`electron/services/dokumen.ts`): jalur divalidasi dengan pola ketat, dimuat di `BrowserWindow` tersembunyi (sandbox, tanpa preload), dicek tidak dialihkan ke halaman kunci/login, menunggu font dan gambar, lalu `printToPDF({ preferCSSPageSize: true, printBackground: true, generateTaggedPDF: true })`. Maksimal empat dokumen terbuka; ditutup saat pratinjau ditinggalkan atau aplikasi keluar.
- **Pratinjau.** `/cetak?jenis=&id=` menggambar setiap halaman PDF yang sama ke kanvas dengan pdf.js (`pdfjs-dist`, dipaku versinya, worker dijalankan di thread utama, tanpa jaringan), sehingga pratinjau, berkas PDF, dan hasil cetak identik termasuk pemenggalan halaman, tanpa memakai penampil PDF bawaan Chromium dan tanpa `plugins` pada jendela utama.
- **Cetak** memanggil `webContents.print` pada jendela dokumen yang sama (dialog printer Windows). **Simpan PDF** memakai `showSaveDialog` ke folder Dokumen dengan nama `Jenis_NomorRM_Tanggal.pdf` (tanpa nama pasien di nama berkas) dan menulis buffer PDF yang sudah dipratinjau.
- **Status dokumen.** Draf: tanda air DRAF, keterangan "belum disahkan", identitas dari data pasien terkini. Final: identitas dan dokter dari snapshot saat disahkan, pernyataan pengesahan elektronik dengan waktu dan versi. Dibatalkan dan versi yang digantikan diberi tanda air dan keterangan. Tanda tangan hanya dari rekaman consent; ruang tanda tangan dokter dibiarkan kosong untuk tanda tangan basah.
- **Kuitansi dan struk pembayaran.** `/dokumen/pembayaran/<id>?ukuran=58|80|a5|a4` (ukuran hanya diterima untuk jenis ini). Kop dari Profil Praktik. Isi dari transaksi tercatat: nomor transaksi, tanggal bayar, pasien, RM, dokter, metode, status, rincian biaya (nama, jumlah, tarif, subtotal; biaya tambahan diberi jenisnya), subtotal, pengurangan beserta alasan, total tagihan, uang diterima/dibayar, kembalian, sisa, dan terbilang. Struk thermal menulis nama rincian di barisnya sendiri dan `jumlah × tarif` serta subtotal di bawahnya agar muat di 48 mm. Pembayaran lama tanpa rincian dicetak dengan format lama (nama tindakan dan satu total dibayar). Tidak ada diagnosis, NIK, alergi, catatan klinis, atau nomor gigi. Cetak ulang ditandai berdasarkan jumlah `dokumen.cetak` sebelumnya di audit. Mencetak tidak menulis apa pun ke tabel pembayaran.
- **Thermal 58/80 mm.** Template struk hitam pekat; jendela dokumen mengukur tinggi isi lalu menetapkan `@page` selebar kertas dan setinggi isi, sehingga PDF dan cetakan satu lembar tanpa sisa kosong. Cetak memakai `pageSize` dalam mikron dan margin nol; A5/A4 memakai `pageSize` bernama.
- **Printer.** Pengaturan per komputer di `config.json` (`printer`: perangkat, ukuran, salinan 1–5, cetak otomatis) lewat IPC `printer:daftar` (`getPrintersAsync`), `printer:pengaturan`, `printer:simpan`, `printer:tes` (halaman tes tanpa data pasien). `dokumen:cetak` dapat memakai printer dan salinan dari pengaturan (dialog Windows tetap tampil); `dokumen:cetak-langsung` mencetak senyap ke printer pengaturan dan dipakai untuk cetak otomatis setelah pembayaran disimpan.
- **Audit.** `dokumen.pratinjau`, `dokumen.cetak`, dan `dokumen.pdf` (jenis, entitas, versi) melalui hash chain; kategori "Dokumen dan cetak" di halaman Audit.

## 6. Keamanan

### 6.1 Permukaan serangan lokal

| Ancaman | Mitigasi |
|---|---|
| Proses lain di komputer mengakses server Next | Bind `127.0.0.1`, port acak, middleware mewajibkan cookie `bd_launch` = token per-launch dan cookie sesi login. Cek header `Host` (anti DNS rebinding) dan tolak `Origin` asing. |
| Proses lain mengakses PostgreSQL | `listen_addresses=127.0.0.1`, `pg_hba` hanya `scram-sha-256` dari localhost, password acak 32 byte disimpan via `safeStorage` (DPAPI, terikat akun Windows). |
| Konten berbahaya di renderer | CSP ketat (`default-src 'self'`), tanpa remote content, `will-navigate`/`setWindowOpenHandler` memblokir navigasi keluar; link eksternal yang diizinkan dibuka lewat `shell.openExternal` dengan allowlist. |
| Pencurian perangkat / disk | BitLocker (SOP), backup terenkripsi, data di profil user Windows. |
| Data bocor ke log/notifikasi | Logger dengan redaksi field (NIK, nama, isi klinis); notifikasi OS hanya teks generik. |

### 6.2 Autentikasi

- Password: scrypt bawaan Node (N=2^17, r=8, p=1, format PHC), kebijakan minimal panjang 10 karakter. Argon2id tidak dipakai karena Electron memakai BoringSSL yang tidak mendukungnya; scrypt bawaan menghindari modul native tambahan.
- Rate limit: penundaan eksponensial setelah 5 kali gagal, disimpan di `akun_dokter` sehingga bertahan setelah restart.
- **Recovery code** (KEPUTUSAN #12): 128-bit acak, ditampilkan sekali saat setup dalam format kelompok huruf/angka dengan opsi cetak; disimpan hanya hash scrypt. Dipakai untuk reset password, lalu kode baru dibuat dan kode lama dibatalkan. Audit mencatat penggunaannya.
- **Kunci sesi** (KEPUTUSAN #14): idle 10 menit (dapat diatur), juga saat Windows lock/suspend (`powerMonitor`). Lock ditandai di tabel `sesi`, sehingga server menolak request data medis sampai password dimasukkan ulang; overlay renderer menutup seluruh konten. Draf yang sudah tersimpan tetap aman.

### 6.3 Rahasia

| Rahasia | Penyimpanan |
|---|---|
| Password PostgreSQL | `safeStorage` (DPAPI) |
| `SESSION_SECRET`, launch token | Dibuat per instalasi/per launch, `safeStorage` / memori |
| Kunci data backup (DEK) | Dibungkus dua kali: DPAPI (untuk backup otomatis) dan password backup (untuk restore di perangkat lain) |
| Client secret SATUSEHAT | Dienkripsi dengan kunci yang dibungkus DPAPI, disimpan di database |

Tidak ada rahasia di source code, installer, release asset, atau log (PRD §14.2, §15).

## 7. Backup dan restore

### 7.1 Format backup

File `.bdbak` (satu file):

```
[header JSON]  format_version, app_version, schema_version, created_at (UTC),
               instalasi_id, jenis (HARIAN/MANUAL/PRE_UPDATE), wrapped_dek, kdf_params
[payload]      AES-256-GCM( pg_dump --format=custom )
[trailer]      SHA-256 payload terenkripsi
```

- **DEK** acak 256-bit dibuat saat setup. Untuk restore di komputer baru, DEK dibuka dengan password backup (scrypt → KEK). Password backup ditetapkan saat setup dan berbeda dari password login (KEPUTUSAN #13).
- Jika password backup hilang, backup lama tetap bisa dibuka di instalasi asli (DPAPI) selama akun Windows yang sama masih ada; aplikasi menyarankan pembuatan password backup baru dan backup ulang.

### 7.2 Jadwal dan status

- Harian: saat aplikasi berjalan, satu kali per hari setelah idle singkat. Jika terlewat > 24 jam, tampilkan pemberitahuan di status bar dan Pengaturan.
- Manual: `Cadangkan sekarang`.
- Lokasi: dipilih lewat native dialog. Jika berada di drive fisik yang sama dengan `pgdata`, tampilkan peringatan bahwa itu tidak melindungi dari kerusakan perangkat (PRD §15).
- Retensi default: 14 harian + 8 mingguan, dapat diubah. **[menunggu]** kesepakatan dokter.
- Status terakhir (waktu, ukuran, lokasi, berhasil/gagal) dicatat di tabel `backup_riwayat` dan audit.

### 7.3 Restore

1. Pilih file → baca header → autentikasi ulang password login.
2. Buka DEK (DPAPI atau password backup) → verifikasi checksum dan tag GCM.
3. Tolak jika `schema_version` lebih baru dari aplikasi.
4. Tampilkan dampak: tanggal backup, jumlah pasien/pemeriksaan di backup vs saat ini; konfirmasi ketik.
5. Buat backup PRE_RESTORE dari data saat ini.
6. `pg_restore` ke database baru `brinadental_restore` → jalankan migrasi jika skema lebih lama → pemeriksaan integritas (jumlah baris, verifikasi hash chain audit) → rename database secara atomik → restart server Next.
7. Gagal di langkah mana pun: database lama tetap aktif dan tidak tersentuh.

## 8. Packaging, update, dan migrasi

### 8.1 Build dan installer

- `electron-builder` target `nsis`, `oneClick: false`, `perMachine: false`, `allowToChangeInstallationDirectory: false`, `deleteAppDataOnUninstall: false`.
- Nama berkas: `BrinaDental-Setup-${version}.exe`. `appId`: `id.brinadental.erm`. `productName`: `BrinaDental ERM`.
- `extraResources`: biner PostgreSQL Windows x64 (dipangkas: tanpa pgAdmin, dokumentasi, header), Next standalone output, font, ikon.
- Ikon: `resources/icon.svg` → ICO 16/32/48/256.
- **Code signing:** build development tanpa tanda tangan; produksi memakai sertifikat yang disediakan klien (KEPUTUSAN). `publisherName` diisi agar electron-updater memverifikasi tanda tangan installer update.

### 8.2 Pipeline rilis

- Repo `brinadental` (private): tag `v1.2.3` → GitHub Actions (`windows-latest`) → lint, typecheck, test → build → sign (secret Actions) → publish ke repo `brinadental-releases` memakai token yang hanya ada di secret Actions.
- Asset rilis: installer, `latest.yml`, `.blockmap`, changelog Indonesia di body rilis.
- Hanya rilis non-prerelease yang dianggap channel Stable.

### 8.3 Alur update di aplikasi

`electron-updater` dengan `autoDownload = false`, `autoInstallOnAppQuit = false`. State machine di main process mengikuti tabel DESIGN_SYSTEM §10.2 dan dikirim ke renderer lewat IPC.

1. Cek saat startup (tertunda 30 detik) dan tiap 6 jam bila online; manual dari Pengaturan. Offline → state `Offline`, bukan "terbaru".
2. `Available` → dokter memilih `Unduh pembaruan` atau `Nanti saja`.
3. Download dengan progress aktual; verifikasi SHA-512 dari `latest.yml` (bawaan electron-updater) dan tanda tangan penerbit (produksi).
4. `Ready` → `Siapkan instalasi`:
   - tolak jika ada perubahan belum disimpan atau dokter sedang mengetik di workspace;
   - cek ruang disk (ukuran installer + perkiraan backup + margin);
   - buat backup `PRE_UPDATE` dan verifikasi bisa dibaca; gagal → tunda instalasi dengan instruksi;
   - konfirmasi akhir → hentikan Next dan PostgreSQL dengan bersih → `quitAndInstall`.
5. Setelah restart, aplikasi versi baru menjalankan migrasi (§8.4), lalu menampilkan `Pembaruan berhasil` hanya jika migrasi selesai dan pemeriksaan kesehatan data lulus.

### 8.4 Migrasi skema

- Migrasi dibuat di development dengan `prisma migrate dev` dan dikirim sebagai file SQL dalam paket.
- Runner sendiri (`electron/services/migrations.ts`) menjalankan migrasi tertunda **dalam satu transaksi** (PostgreSQL mendukung DDL transaksional), mencatat ke `_prisma_migrations`.
- Pra-syarat: ada backup PRE_UPDATE dengan `schema_version` sama dengan skema saat ini. Jika tidak ada (mis. update lewat installer manual), runner membuatnya terlebih dahulu.
- Gagal → transaksi rollback, database tetap di skema lama, aplikasi menampilkan `Pembaruan belum berhasil` dengan langkah pemulihan: pasang ulang installer versi sebelumnya (database belum berubah), atau restore backup PRE_UPDATE.
- **Downgrade guard:** aplikasi menolak membuka database yang `schema_version`-nya lebih baru dari yang dikenalnya. Layar `Versi aplikasi lebih lama dari data` menyediakan `Periksa pembaruan`, yang memeriksa server rilis, mengunduh versi terbaru dengan progres, lalu memasangnya tanpa menyentuh data (versi baru yang membuat backup dan menjalankan migrasi). Bila tidak ada versi lebih baru, aplikasi offline, atau build tidak terhubung ke server rilis, layar menjelaskannya dan menyarankan installer manual.
- Migrasi harus forward-only dan non-destruktif terhadap data klinis (tambah kolom/tabel, backfill). Penghapusan kolom memerlukan review khusus.
- **Versi major PostgreSQL** dikunci selama siklus 1.x. Upgrade major akan dilakukan lewat dump/restore otomatis yang dirancang terpisah.

## 9. Integrasi SATUSEHAT

Dikerjakan setelah fondasi klinis, memakai sandbox dan data sintetis (PRD §15.1). Rancangan awal:

- **Konfigurasi** di Pengaturan: environment, organization ID, location ID, client ID/secret, IHS practitioner. Tes koneksi dengan hasil nyata.
- **Pasien:** pencarian IHS number berdasarkan NIK saat dibutuhkan; disimpan di `pasien.ihs_number`. Pasien tanpa NIK masuk status `PERLU_TINJAUAN`.
- **Pemetaan** saat versi disahkan, mengikuti playbook rawat jalan gigi: Encounter, Condition (dari `diagnosis`, dengan peran utama/sekunder), Observation/odontogram sesuai playbook, Procedure (dari `tindakan` + `kode_icd9cm`), dan resource lain yang diwajibkan setelah ditinjau.
- **Outbox:** baris dibuat dalam transaksi finalisasi. Worker di server Next memproses saat online dengan backoff. Idempotensi lewat `identifier` lokal (UUID pemeriksaan/versi) dan penyimpanan `resource_id_remote`; kirim ulang memakai update, bukan create baru.
- **Koreksi** yang disahkan membuat outbox update untuk resource terkait.
- Status per pemeriksaan ditampilkan terpisah dari status medis dan pembayaran.
- Kebutuhan data minimum tambahan dari playbook dicatat sebagai temuan dan dikonfirmasi ke dokter sebelum ditambahkan ke formulir.

## 10. Kinerja

- Indeks: `pasien(nomor_rm)`, `pasien(nik)`, GIN trigram `pasien(nama)`, `pemeriksaan(pasien_id, waktu_kunjungan desc)`, `pemeriksaan(status, waktu_kunjungan)`, `pembayaran(tanggal_bayar)`, `icd10` trigram.
- Tabel memakai pagination berbasis keyset untuk daftar besar.
- Target PRD §16.2 (±2 detik) diukur dengan dataset sintetis 10.000 pasien / 50.000 pemeriksaan **[usulan, menunggu kesepakatan]**.
- Konfigurasi PostgreSQL untuk perangkat 4–8 GB RAM: `shared_buffers` 128–256 MB, `max_connections` 20.

## 11. Strategi pengujian

| Lapisan | Alat | Fokus |
|---|---|---|
| Unit | Vitest | Format RM, umur & zona waktu, geometri FDI/permukaan, validasi Zod, hash chain, format rupiah |
| Integrasi | Vitest + PostgreSQL nyata (biner yang sama di folder temp) | Service domain, trigger immutability, finalisasi/koreksi, duplikat, idempotensi pembayaran, migrasi dari skema lama |
| E2E | Playwright untuk Electron | Alur AC-01–AC-28 yang dapat diotomasi, tema, keyboard, resizing 1366×768 @125/150% |
| Update | Repo rilis uji terpisah | v1.0.0-test → v1.0.1-test: tunda, unduh, paket rusak, disk penuh (simulasi), backup gagal, migrasi gagal, draf aktif |
| Manual / UAT | Checklist DESIGN_SYSTEM §14 + PRD §17 | Windows 11 bersih, Narrator/NVDA, validasi klinis bersama dokter |

Setiap AC di PRD §17 dipetakan ke minimal satu tes otomatis atau prosedur manual yang menghasilkan bukti (log/screenshot) di `tests/evidence/`.

## 12. Pemetaan ke acceptance criteria

| AC | Bagian desain |
|---|---|
| AC-01, 24 | §2, §8.1 |
| AC-02, 03 | §4.1, §6.2 |
| AC-04, 05 | §4.2, §4.3 |
| AC-06 | §4.4, §4.8, §5.2 |
| AC-07, 08 | §4.5 |
| AC-09 | §4.6 |
| AC-10 | §4.4 |
| AC-11, 12 | §4.4, §4.7 |
| AC-13, 14 | §4.3, §5.2 |
| AC-15, 16 | §4.3, §4.7, §10 |
| AC-17, 18 | §1.2, §5.1 |
| AC-19 | §7 |
| AC-20–23 | §8.3, §8.4 |
| AC-25 | §5.4, §11 |
| AC-26 | §4.9, §6 |
| AC-27 | §9 |
| AC-28 | §11 |

## 13. Hal terbuka yang memengaruhi desain ini

| Item | Dampak bila berubah |
|---|---|
| Kamus kondisi & simbol odontogram, dukungan dentisi campuran | Hanya data master dan aset simbol; struktur tabel tetap. |
| Arti Status/Jenis pasien | Label dan opsi; kolom tetap. |
| Field wajib finalisasi dan template consent | Aturan validasi Zod dan teks; struktur tetap. |
| File ICD-10 resmi | Importer disesuaikan dengan format file yang diterima. |
| Sertifikat code signing | Konfigurasi build dan `publisherName`. |
| Retensi & lokasi backup, dataset uji kinerja | Nilai konfigurasi. |
| Persyaratan SATUSEHAT hasil verifikasi | Mungkin menambah field klinis (melalui migrasi non-destruktif). |
| Spesifikasi perangkat klien | Tuning PostgreSQL, minimum window, keputusan RAM 4 GB. |

Langkah berikutnya: tinjau dokumen ini, lalu susun `IMPLEMENTATION_PLAN.md` berisi urutan pekerjaan, dependensi, dan definisi selesai per tahap.
