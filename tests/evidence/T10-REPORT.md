# T10 — Laporan Installer Final, Pembaruan Otomatis, dan Keamanan Migrasi

Tanggal uji: 30 November 2026. Mesin: Windows 11 Home x64, mesin development.

## Yang dibangun

| Area | Isi |
|---|---|
| Installer | NSIS per-user dengan ikon aplikasi, ikon installer/uninstaller, jalankan setelah selesai, dengan `.blockmap` agar pembaruan bisa mengunduh bagian yang berubah saja (unduhan penuh tetap jadi cadangan). Data di `%APPDATA%` tidak dihapus saat uninstall. Ikon final dari `resources/icon.svg` (gigi dengan daftar catatan) dibangkitkan ke `build/icon.ico` lewat `npx electron scripts/buat-ikon.cjs`, dan juga dipasang sebagai ikon jendela/taskbar. |
| Pengaman build | `tsup` kini tidak membundel paket npm `electron`; `after-pack` menolak build bila `main.js` ternyata memuatnya (penyebab crash dan proses menumpuk sebelumnya). |
| Pembaruan otomatis | `electron-updater`, tidak mengunduh dan tidak memasang otomatis. Pemeriksaan 30 detik setelah dibuka lalu tiap 6 jam, plus tombol "Periksa pembaruan" di Pengaturan → Tentang & pembaruan. Dialog global menampilkan versi, catatan rilis, ukuran; dapat ditunda ("Nanti saja"). Permintaan ke server rilis hanya `GET latest.yml` dan berkas installer — tanpa data pasien, dokter, atau praktik. |
| Sebelum memasang | Urutan wajib: tidak ada perubahan belum disimpan → ruang disk cukup → verifikasi SHA-512 paket → backup `PRE_UPDATE` terenkripsi di `backups/pre-update` lalu dibaca ulang dan didekripsi untuk memastikan valid → konfirmasi "Pastikan tidak ada pasien yang sedang ditangani" → layanan dihentikan → pasang dan mulai ulang. Gagal di langkah mana pun: instalasi ditunda dengan pesan jelas, data tidak tersentuh. |
| Sesudah memasang | Penanda di `config.json`; saat dibuka berikutnya hasil dilaporkan (berhasil/gagal) dan diaudit `pembaruan.siap`, `pembaruan.selesai`, `pembaruan.gagal`. |
| Migrasi | Satu transaksi; gagal = rollback penuh. Backup `PRE_UPDATE` dibuat sebelum migrasi yang tertunda dijalankan. Skema database lebih baru dari aplikasi (downgrade) ditolak dengan penjelasan. |
| Pipeline rilis | `.github/workflows/rilis.yml`: tag `v*` → cek versi dan catatan `docs/rilis/<tag>.md` → lint, format, typecheck, tes, E2E → build dan terbitkan ke repo rilis GitHub → smoke test paket. Membutuhkan variabel/secret repo (token rilis, sertifikat tanda tangan kode). |
| Pemulihan | `docs/PEMULIHAN-PEMBARUAN.md`: langkah bila pembaruan gagal, migrasi gagal, atau perlu kembali ke versi sebelumnya memakai backup `PRE_UPDATE`. |

## Hasil uji

| Uji | Hasil |
|---|---|
| Lint, format, typecheck | Lulus |
| `npx vitest run` | 235 tes lulus (9 baru: 6 unit alur pembaruan, 3 integrasi migrasi) |
| `npm run test:e2e` | 70 skenario lulus, tiga kali berturut-turut |
| `npm run dist` + `npm run test:pkg` | Installer terbangun; smoke test build terpasang lulus |
| `npm run test:update` (build terpaket 0.0.1 → rilis uji 0.0.2 dari feed lokal) | 8 langkah lulus |
| Pemindaian komentar | Tidak ada komentar di berkas T10 |
| Proses tersisa setelah setiap uji | 0 |

Uji pembaruan (aplikasi terpaket sungguhan, feed lokal `127.0.0.1`):
- **AC-20**: rilis 0.0.2 terdeteksi, catatan rilis tampil, dapat ditunda; panel menampilkan "Pembaruan tersedia".
- Permintaan ke server rilis diperiksa: hanya GET, tanpa data sensitif.
- Unduhan dengan progres nyata sampai status siap dipasang.
- **AC-22**: isian belum disimpan memblokir persiapan instalasi tanpa membuat backup dan isian tidak hilang; paket dengan SHA-512 tidak cocok ditolak ("Paket pembaruan rusak atau tidak sah") dan tidak bisa disiapkan; kegagalan backup/ruang disk menunda instalasi (unit).
- Persiapan instalasi membuat tepat satu backup `PRE_UPDATE` berformat `BDBAK1`, tercatat di audit dan riwayat backup.
- Server rilis tidak terjangkau tampil sebagai offline, fungsi lokal tetap berjalan.

Uji integrasi migrasi:
- **AC-21 (tingkat database)**: database dengan skema lama dimigrasi ke skema terbaru; jumlah dan isi data identik dengan pembanding sebelum/sesudah.
- **AC-23**: migrasi yang sengaja gagal tidak mengubah database sama sekali; pemulihan dari backup `PRE_UPDATE` berhasil.
- Penjaga downgrade menolak skema yang lebih baru.

Perbaikan selama T10:
- Paket `electron` ikut terbundel ke `main.js` → aplikasi terpaket crash dan uji berulang meninggalkan ratusan proses. Diperbaiki di `tsup.config.ts` dan dijaga `after-pack`.
- Feed uji tanpa `app-update.yml` membuat unduhan gagal; feed uji kini menulis konfigurasi updater sendiri (hanya untuk `BD_UPDATE_URL` ke `127.0.0.1`).
- Port 9 diblokir Chromium (`ERR_UNSAFE_PORT`); uji offline memakai port lokal yang tertutup.

## Belum diverifikasi / menunggu

- **AC-21 penuh** (pasang installer 0.0.1 lalu update ke 0.0.2 sampai aplikasi baru berjalan) dan **AC-24** (uninstall + install ulang mempertahankan data) memerlukan pemasangan sungguhan di komputer ini; belum dijalankan tanpa izin. Tombol "Pasang dan mulai ulang" belum ditekan di uji otomatis.
- Belum ada repo rilis GitHub dan remote; pipeline rilis belum pernah dijalankan.
- Belum ada sertifikat tanda tangan kode; `verifyUpdateCodeSignature` aktif sehingga rilis produksi wajib ditandatangani.
- Ikon masih sementara.

Bukti tangkapan layar: `t10-tersedia.png`, `t10-siap-pasang.png`, `t10-paket-rusak.png`.
