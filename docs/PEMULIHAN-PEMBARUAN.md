# Pemulihan bila pembaruan belum berhasil

Panduan ini untuk dokter atau petugas bantuan. Data pasien tidak dihapus oleh installer maupun oleh pembaruan yang gagal.

## Di mana data dan backup berada

| Isi | Lokasi |
|---|---|
| Database | `%LOCALAPPDATA%\BrinaDental\pgdata` |
| Backup sebelum pembaruan | `%LOCALAPPDATA%\BrinaDental\backups\pre-update\BrinaDental-pre-update-*.bdbak` |
| Backup harian dan manual | Folder yang dipilih di Pengaturan → Backup & pemulihan (bawaan `%LOCALAPPDATA%\BrinaDental\backups`) |
| Log | `%LOCALAPPDATA%\BrinaDental\logs` (tombol "Buka folder log" pada layar kesalahan) |
| Log cadangan | `%TEMP%\BrinaDental-log-galat.log`, hanya terisi jika `main.log` gagal ditulis; baris pertama memuat penyebabnya |

Aplikasi dipasang di `%LOCALAPPDATA%\Programs\BrinaDental ERM`. Menghapus atau memasang ulang aplikasi tidak menyentuh folder `%LOCALAPPDATA%\BrinaDental`.

## Yang dilakukan aplikasi secara otomatis

1. Sebelum memasang pembaruan dari dalam aplikasi: menolak bila ada perubahan belum disimpan, memeriksa ruang disk dan keaslian paket, lalu membuat dan memeriksa backup sebelum pembaruan.
2. Saat versi baru pertama kali dibuka dan struktur data perlu diperbarui: membuat backup sebelum pembaruan bila belum ada untuk struktur data saat itu, lalu memperbarui struktur dalam satu transaksi.
3. Bila pembaruan struktur gagal, seluruh perubahan dibatalkan dan database tetap seperti sebelum pembaruan. Layar menampilkan "Pembaruan belum berhasil".

## Langkah A — Pasang kembali versi sebelumnya (pilihan pertama)

Gunakan ini bila layar "Pembaruan belum berhasil" muncul. Database belum berubah sehingga versi lama dapat langsung membukanya.

1. Tutup aplikasi.
2. Jalankan installer versi sebelumnya (`BrinaDental-Setup-<versi>.exe`) dari arsip rilis praktik.
3. Buka aplikasi dan masuk seperti biasa. Periksa beberapa pasien dan pemeriksaan terakhir.
4. Laporkan isi folder log kepada pengembang sebelum mencoba memperbarui lagi.

## Langkah B — Pulihkan backup sebelum pembaruan

Gunakan ini bila data tampak tidak lengkap setelah pembaruan, atau langkah A tidak berhasil.

1. Pastikan aplikasi yang terpasang adalah versi yang membuat backup tersebut atau lebih baru. Aplikasi menolak backup dari versi yang lebih baru.
2. Buka Pengaturan → Backup & pemulihan → Pulihkan data.
3. Pilih berkas terbaru di `backups\pre-update`. Berkas dari komputer yang sama tidak memerlukan kata sandi backup.
4. Periksa ringkasan: tanggal backup, jumlah pasien, pemeriksaan, consent, dan pembayaran.
5. Masukkan kata sandi login, ketik `PULIHKAN`, lalu pilih Pulihkan data. Aplikasi membuat backup data saat ini terlebih dahulu, kemudian memuat ulang.
6. Masuk kembali dan periksa Pengaturan → Audit → Verifikasi integritas.

Bila aplikasi tidak dapat dibuka sama sekali: pasang versi sebelumnya (langkah A), lalu lakukan langkah B dari versi tersebut.

## Langkah C — Instalasi bersih di komputer pengganti

1. Pasang installer terbaru.
2. Pada setup awal pilih "Sudah punya backup? Pulihkan data dari backup".
3. Pilih berkas backup terbaru dan masukkan kata sandi backup dari komputer asal.

## Yang tidak boleh dilakukan

- Jangan menghapus folder `%LOCALAPPDATA%\BrinaDental`.
- Jangan menyalin folder `pgdata` saat aplikasi berjalan.
- Jangan mengedit database secara langsung. Catatan final dan audit dilindungi dan perubahan langsung akan terdeteksi.
