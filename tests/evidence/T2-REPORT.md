# T2 — Laporan Setup Awal, Login, dan Sesi

Tanggal uji: 29 November 2026. Mesin: Windows 11 Home x64, skala 125%, mesin development.

## Yang dibangun

| Area | Isi |
|---|---|
| Database | Migrasi `auth_setup`: `profil_praktik`, `akun_dokter`, `format_rm`, `kunci_backup` (keempatnya singleton dengan `CHECK id = 1`), `sesi`, dan `audit_log`. Constraint zona waktu, durasi idle, dan format RM. Trigger yang menolak `UPDATE`, `DELETE`, dan `TRUNCATE` pada `audit_log`. |
| Setup | Wizard 7 langkah (560 px): profil dokter → identitas praktik (zona waktu, logo opsional) → format nomor RM dengan pratinjau → akun lokal → kata sandi backup (wajib berbeda dari login) → kode pemulihan (tampil sekali, salin, cetak, konfirmasi tanpa centang bawaan) → tinjau. Validasi per langkah di klien dan validasi ulang di server. |
| Login | Panel 400 px, tombol pill, pesan salah kredensial generik. Pembatasan percobaan: setelah 5 kali gagal, jeda 30 dtk × 2ⁿ (maks. 15 menit), tersimpan di database. |
| Sesi | Token acak 256-bit; hanya hash SHA-256 yang disimpan. Satu sesi aktif. Sesi lama diakhiri saat aplikasi dimulai, dan cookie dibersihkan oleh proses utama. |
| Kunci | Manual dari menu akun; otomatis setelah idle (default 10 menit, pilihan 5/10/15/30) yang ditegakkan di server; saat Windows dikunci atau tidur (`powerMonitor` → endpoint internal → semua sesi dikunci). Layar terkunci tidak menampilkan data apa pun. |
| Pemulihan | `/pulihkan` dengan username + kode pemulihan → kata sandi baru dan kode baru (dibuat di server, tampil sekali). Kode lama langsung tidak berlaku. Semua sesi diakhiri. |
| Kriptografi | scrypt bawaan (N=2¹⁷, r=8, p=1, format PHC) untuk kata sandi, kode pemulihan, dan KEK backup. DEK backup 256-bit dibungkus AES-256-GCM dua kali: dengan KEK dari kata sandi backup, dan dengan DPAPI lewat RPC ke proses utama. |
| RPC | Server Next ↔ proses utama lewat HTTP 127.0.0.1 dengan token acak per-launch di kedua arah (`dpapi.encrypt`/`decrypt`, `kunci-semua`). Mekanismenya sama di mode dev dan terpasang. |
| Audit | Rantai hash SHA-256 dengan advisory lock. Dicatat: setup, sesi mulai/kunci/buka/akhir, login gagal, buka kunci gagal, pemulihan berhasil/gagal, ganti kata sandi, ganti kode pemulihan, ubah profil, dan ubah idle. Ringkasan hanya berisi metadata, tanpa nilai rahasia. |
| Shell | Menu akun di sidebar (inisial, nama, praktik): Profil, Kunci sesi, Keluar. Tanggal dashboard memakai zona praktik. |
| Pengaturan | Profil dokter & praktik (termasuk logo; logo diverifikasi lewat signature berkas, maks. 512 KB), Tampilan, Keamanan (ganti kata sandi, durasi kunci, buat ulang kode pemulihan), dan Tentang. |

## Hasil uji

| Uji | Hasil |
|---|---|
| Lint, format, typecheck | Lulus |
| `npm test` | 91 tes lulus, termasuk 13 tes integrasi di PostgreSQL nyata (folder sementara) |
| `npm run test:e2e` | 26 skenario lulus |
| `npm run test:pkg` (build terpasang) | 4 langkah lulus |

Tes integrasi mencakup: setup kedua ditolak; constraint singleton menolak akun kedua lewat SQL langsung; tidak ada kata sandi atau kode dalam bentuk asli; hanya satu sesi aktif; kunci/buka; kunci massal; kode pemulihan hanya berlaku sekali; pembatasan setelah lima kegagalan; rantai audit utuh; trigger menolak UPDATE/DELETE/TRUNCATE; manipulasi terdeteksi walau trigger dimatikan oleh superuser.

Skenario E2E mencakup: AC-02 (dua instalasi terpisah, tidak ada jalur akun kedua); AC-03 (login benar/salah, logout, kunci manual, kunci Windows, kunci idle, halaman dan API ditolak saat terkunci, mulai ulang mewajibkan login); pemulihan akses; profil dan durasi idle tersimpan beserta audit; warna tombol utama; seluruh skenario T1; serta pemindaian log dan konfigurasi untuk memastikan tidak ada kata sandi, kode pemulihan, atau token.

Bukti visual: `t2-setup-kode.png`, `t2-login.png`, `t2-terkunci.png`, `t2-pengaturan-dark.png`, `t2-1366x768-*.png`, `t2-1920x1080-100.png`.

## Temuan dan perbaikan

- **Argon2id tidak bisa dipakai di Electron.** Electron memakai BoringSSL: `crypto.argon2` ada sebagai fungsi, tetapi algoritmanya tidak didukung. Tes integrasi lulus karena berjalan di Node sistem (OpenSSL), dan baru gagal di E2E. Diganti scrypt bawaan; TECHNICAL_DESIGN.md dan IMPLEMENTATION_PLAN.md diperbarui. Ditambahkan `tests/unit/electron-runtime.test.ts` yang menjalankan semua primitif kriptografi server di runtime Node milik Electron, supaya perbedaan semacam ini tertangkap otomatis.
- **`tailwind-merge` belum mengenal skala tipografi kustom** (`text-body`, `text-caption`, dan seterusnya), sehingga menghapus `text-primary-on`. Tombol utama sejak T1 tampil dengan teks gelap di atas teal (terang) dan teks putih di atas mint (gelap), kontras di bawah batas. Skala tipografi dan radius didaftarkan; tes unit dan pemeriksaan warna di E2E ditambahkan.
- **Saluran IPC langsung tidak sampai ke server di mode dev**, karena `next dev` menjalankan server di proses anak. Diganti HTTP lokal bertoken yang berlaku sama di dev dan terpasang.
- **Kode pemulihan yang dibuat saat render** menyebabkan hydration mismatch. Pembuatannya dipindah ke server action, atau ke event handler di wizard.

## Keputusan yang perlu dikonfirmasi

- **STR dan SIP dibuat opsional**, dengan petunjuk "isi sesuai ketentuan praktik". PRD menyebut kewajibannya mengikuti ketentuan yang berlaku. **[menunggu]**
- **Kebijakan kata sandi:** minimal 10 karakter, tanpa aturan komposisi. **[usulan]**
- **Logo praktik** disimpan di database (maks. 512 KB) dan hanya dapat diakses saat sesi aktif.

## Belum tercakup / tindak lanjut

- **Backup memakai DEK yang dibuat saat setup**; pembuatan dan pemulihan file backup dikerjakan di T9. Instalasi yang dibuat sebelum T2 (tanpa akun) akan menjalankan setup dan membuat kunci baru.
- **`BD_DATA_DIR` juga berlaku di build terpasang** (dipakai smoke test). Pertimbangkan membatasinya di T12.
- **Uji Narrator/NVDA** untuk alur setup dan login dijadwalkan di T12.
- **Aplikasi yang terpasang di komputer ini masih versi T1.** Installer T2 hanya diuji lewat build `win-unpacked` dengan folder data sementara, agar tidak membuat akun uji di data aplikasi yang terpasang.
