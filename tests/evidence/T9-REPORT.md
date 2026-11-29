# T9 — Laporan Backup, Restore, Audit, dan Status Database

Tanggal uji: 29 November 2026. Mesin: Windows 11 Home x64, skala 125%, mesin development.

## Yang dibangun

| Area | Isi |
|---|---|
| Format `.bdbak` | Satu berkas: penanda `BDBAK1`, panjang kepala, kepala JSON (versi format, versi aplikasi, versi skema, waktu, ID instalasi, jenis, DEK terbungkus kata sandi backup + parameter scrypt, DEK terbungkus DPAPI), lalu isi `pg_dump --format=custom` yang dienkripsi AES-256-GCM (kepala ikut diautentikasi sebagai AAD), dan trailer SHA-256 seluruh berkas. Ditulis ke `.part` lalu di-rename agar berkas setengah jadi tidak pernah tampak lengkap. |
| Backup | Berjalan di proses utama dengan `pg_dump` yang dipaketkan; kata sandi database lewat variabel lingkungan, bukan argumen. Memeriksa ruang disk sebelum mulai, menghapus berkas gagal, mencatat setiap hasil (berhasil/gagal dengan pesan) di `backup_riwayat` dan audit. |
| Jadwal dan retensi | Backup harian otomatis saat aplikasi berjalan (dicek 2 menit setelah dibuka lalu tiap 10 menit, hanya bila backup terakhir lebih dari 20 jam). Retensi bawaan 14 harian + 8 mingguan **[menunggu]**, hanya menghapus backup harian otomatis; backup manual dan sebelum pemulihan tidak pernah dihapus. Peringatan "Backup harian terlewat" di status bar dan Pengaturan bila lebih dari 24 jam. |
| Lokasi | Folder dipilih lewat dialog Windows; peringatan bila berada di drive yang sama dengan data; ruang kosong ditampilkan. |
| Restore | Pilih berkas → baca kepala → buka DEK (DPAPI bila berkas dari instalasi ini, selain itu wajib kata sandi backup) → verifikasi checksum dan tag GCM → tolak skema yang lebih baru → `pg_restore` ke database terpisah `brinadental_restore` → migrasi bila backup lebih lama → bungkus ulang DEK dengan DPAPI komputer ini → server memeriksa jumlah data dan **memverifikasi rantai audit** di database pemulihan → tampilkan dampak (backup vs saat ini). Penerapan memerlukan kata sandi login dan ketik `PULIHKAN`, lalu membuat backup `PRE_RESTORE`, menukar database secara atomik (data lama disimpan sebagai `brinadental_sebelum_*`, satu salinan terakhir), menyalakan ulang server, mengakhiri semua sesi, dan mencatat `restore.selesai`. Gagal di langkah mana pun: database aktif tidak tersentuh. |
| Restore di instalasi baru | Tautan "Sudah punya backup? Pulihkan data dari backup" di setup awal; hanya tersedia selama instalasi belum disiapkan dan selalu memerlukan kata sandi backup. |
| Audit | Halaman `Pengaturan → Audit`: daftar terbaru dengan label Indonesia, filter kategori dan periode, paginasi. Tombol "Verifikasi integritas" menghitung ulang rantai SHA-256 dan menunjuk nomor baris pertama yang tidak cocok. Verifikasi juga dicatat. |
| Status database | Bagian Pengaturan: koneksi, versi PostgreSQL, ukuran data, versi skema dan jumlah migrasi, jumlah data utama, folder backup bawaan. |
| Kegagalan database | Watchdog proses utama memeriksa PostgreSQL lewat koneksi dan `SELECT 1` setiap 5 detik. Dua kegagalan berturut-turut menghentikan server dan menampilkan "Database lokal tidak terhubung" dengan penjelasan bahwa data tidak diubah dan tidak ada yang direset, tombol Coba lagi, dan folder log. Coba lagi menyalakan ulang layanan tanpa inisialisasi ulang data. |

## Hasil uji

| Uji | Hasil |
|---|---|
| Lint, format, typecheck (aplikasi dan proses utama) | Lulus |
| `npm test` | 226 tes lulus (21 baru: 4 unit format `.bdbak`, 6 unit retensi/jadwal, 7 integrasi backup–restore memakai `pg_dump`/`pg_restore` nyata, 5 integrasi layanan backup) |
| `npm run test:e2e` | 70 skenario lulus, dua kali berturut-turut (5 baru untuk T9) |
| `npm run dist` + `npm run test:pkg` | Installer NSIS terbangun; 11 langkah lulus, termasuk backup terenkripsi dengan `pg_dump` yang dipaketkan, status database, dan verifikasi audit |
| Pemindaian komentar | Tidak ada komentar di berkas baru dan berkas yang diubah di T9 |

Tes unit dan integrasi:
- **Format**: isi pulih identik; kepala dapat dibaca tanpa kunci; kunci salah, berkas terpotong, isi yang diubah, dan **kepala yang diubah** (walau checksum diperbarui) ditolak; berkas lain dikenali bukan backup; data tidak terbaca di berkas.
- **AC-19 (integrasi)**: backup dengan `pg_dump` nyata; berkas terpotong ditolak tanpa membuat database sementara atau mengubah data aktif; instalasi lain tanpa kata sandi → diminta, sandi salah → ditolak; skema lebih baru → ditolak; restore dengan kata sandi memulihkan pasien, audit (jumlah sama, rantai utuh), dan kunci data yang dibungkus ulang; tukar database menyimpan salinan lama dan trigger penguncian ikut terpasang; restore di instalasi yang sama memakai DPAPI; pembatalan menghapus database sementara.
- **AC-26**: baris audit yang diubah langsung di database (trigger dimatikan) terdeteksi tepat di nomor barisnya.
- **Layanan**: backup otomatis tidak berjalan sebelum setup, berjalan sekali per hari, gagal dicatat dengan pesan dan tidak dihitung sebagai backup terakhir, retensi hanya menghapus harian lama, pengaturan tersimpan dan diaudit.

Skenario E2E:
- Backup manual ke folder pilihan dengan peringatan drive sama; berkas `.bdbak` tidak memuat nama pasien; riwayat berhasil.
- Berkas backup rusak ditolak dengan pesan jelas; data aktif dan database sementara tidak berubah.
- Audit terfilter per kategori dan verifikasi "Rantai audit utuh" (**AC-26**).
- **AC-18**: PostgreSQL dihentikan mendadak saat aplikasi berjalan → layar "Database lokal tidak terhubung" → Coba lagi → login → jumlah pasien sama.
- **AC-19**: instalasi B yang baru memulihkan backup A dari layar setup; tanpa sandi dan sandi salah ditolak; dampak menampilkan jumlah pasien yang benar; setelah pemulihan login dengan akun A, jumlah pasien, pemeriksaan, consent bertanda tangan, dan pembayaran sama dengan saat backup; `restore.selesai` tercatat; rantai audit utuh; detail riwayat dan consent terbaca.

Bukti visual: `t9-backup.png`, `t9-audit.png`, `t9-database-terputus.png`, `t9-restore.png`.

## Temuan dan perbaikan

- **Watchdog berbasis port tidak mendeteksi PostgreSQL mati.** Saat postmaster dihentikan paksa, satu proses backend tetap hidup dan memegang socket port yang diwarisi, sehingga port masih menerima koneksi. Watchdog kini memakai koneksi protokol PostgreSQL dengan batas waktu. Skenario uji memakai `pg_ctl stop -m immediate` (setara crash) agar tidak meninggalkan proses yatim.
- **Fungsi pemeriksa dampak restore berada di berkas `"use server"`**, sehingga akan menjadi server action yang dapat dipanggil tanpa sesi. Dipindah ke modul server-only; aksi publik selalu memeriksa sesi atau status belum-setup.
- **RPC proses utama menyembunyikan alasan kegagalan.** Kode dan pesan aman (mis. `KUNCI_SALAH`, `RUSAK`, `RUANG`) kini diteruskan ke antarmuka; galat lain tetap generik.
- **Batas waktu RPC 10 detik** tidak cukup untuk backup besar; backup dan restore kini memakai batas 30–60 menit.

## Keputusan yang perlu dikonfirmasi

1. **Retensi bawaan** 14 harian + 8 mingguan. **[menunggu]**
2. **Salinan database sebelum restore** disimpan satu (terbaru) di dalam cluster lokal, di samping berkas `PRE_RESTORE`. Sesuai?
3. **Restore di instalasi lain selalu memerlukan kata sandi backup**, meskipun akun Windows sama.
4. **Backup otomatis hanya saat aplikasi terbuka** (tidak ada layanan latar belakang Windows).

## Belum tercakup / tindak lanjut

- Backup `PRE_UPDATE` dan pemulihan saat pembaruan gagal (T10).
- Uji AC-19 di dua mesin/VM fisik berbeda (saat ini dua instalasi terpisah di mesin yang sama dengan ID instalasi berbeda dan jalur kata sandi backup).
