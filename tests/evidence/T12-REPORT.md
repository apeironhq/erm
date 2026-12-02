# T12 — Laporan Hardening (bagian tanpa dokter)

Tanggal uji: 2 Desember 2026. Mesin: Windows 11 Home x64, mesin development.

**Status: sebagian.** Bagian yang dapat diuji tanpa dokter dan tanpa perangkat lain sudah dijalankan dan lulus. UAT (AC-28), uji pembaca layar dengan Narrator/NVDA, instalasi di Windows bersih (AC-01), dan uninstall/install ulang (AC-24) belum dijalankan. Gate produksi dan langkahnya ada di `docs/GATE-PRODUKSI.md`.

## Ringkasan

| Area | Cara uji | Hasil |
|---|---|---|
| Offline menyeluruh (AC-17) | `npm run test:e2e:offline`: seluruh skenario E2E dijalankan dengan semua lalu lintas Chromium/Electron diarahkan ke proxy mati (loopback tetap langsung) | Lulus (dijalankan sebelum perbaikan fokus; perbaikan itu hanya mengubah gaya dan gulir). Status bar menampilkan "Internet: Offline"; pasien, pemeriksaan, odontogram, consent, finalisasi, koreksi, pembayaran, dokumen/PDF, backup, restore, audit, mulai ulang, dan pemulihan database tetap berjalan. Langkah SATUSEHAT dilewati karena memang membutuhkan jaringan; perilaku antreannya saat offline sudah diuji di T11 |
| Ukuran layar dan DPI (AC-25) | 24 halaman (termasuk workspace, detail pasien, detail riwayat, setiap bagian Pengaturan, Data Master) pada 1366×768 @100/125/150% dan 1920×1080 | Lulus. Tidak ada scroll horizontal, header/status bar/judul terlihat, dan tidak ada elemen yang keluar dari tepi kanan jendela |
| Keyboard (AC-25) | Tab di 6 halaman (dashboard, pasien baru, workspace, detail riwayat, Data Master, Pengaturan › Backup): setiap kontrol harus punya tanda fokus, nama yang dapat dibaca, dan tetap terlihat | Lulus setelah perbaikan (lihat Temuan). 133 kontrol dicapai |
| Reduced motion (AC-25) | `prefers-reduced-motion: reduce` di dashboard, daftar pasien, detail riwayat, workspace | Lulus. Tidak ada animasi yang berjalan |
| Kinerja (PRD §16.2) | `npm run test:kinerja`: instalasi baru + 10.000 pasien, 50.000 pemeriksaan, ±38.000 pembayaran sintetis | Lulus. Semua halaman tampil dalam ±140–270 ms (target ±2 detik). Lihat `t12-kinerja.md` |
| Pemindaian rahasia | Pola kunci privat, token GitHub/AWS/OpenAI/Slack, URL database bersandi, berkas `.env`/`.pfx`/`.pem`/`.bdbak`/dump di berkas terlacak, riwayat git, isi `app.asar`, dan `app-server` di build terpasang | Lulus. Hanya sandi uji/dev yang memang sintetis (`scripts/dev-db.mjs`, tes). Satu kecocokan pola AWS di wasm Prisma adalah potongan base64, bukan kunci |
| Halaman development | `/dev/komponen` di build produksi | Ditolak (`notFound`) bila alat dev tidak aktif |

## Temuan dan perbaikan

1. **Input formulir tanpa tanda fokus yang jelas.** Input, textarea, select, dan pemilih tanggal hanya mengubah warna border 1 px saat difokus dengan keyboard. Sekarang memakai garis fokus 2 px berwarna `focus-ring` (atau `danger` bila isian tidak valid), tanpa shadow.
2. **`outline-2` tidak tampil setelah `outline-none` (Tailwind 4).** `outline-none` mengatur `--tw-outline-style: none`, sehingga `focus-visible:outline-2` ikut tidak tampil. Ditemukan juga di ringkasan consent dan pemilih tanggal. Semua ditambah `focus-visible:outline-solid`.
3. **Stepper jumlah di tagihan** tidak punya tanda fokus sama sekali. Wadahnya kini menampilkan garis fokus saat angka difokus.
4. **Panel isi tab** (Identitas, Diagnosis, dan lainnya) dapat difokus dengan Tab tetapi tanpa tanda fokus. Sekarang bergaris fokus.
5. **Fokus tersembunyi di dialog panjang.** Di form pasien baru, saat Tab berputar dari tombol Tutup kembali ke "Nama lengkap", focus trap Radix memindahkan fokus tanpa menggulir, sehingga field yang aktif berada 160–450 px di atas area terlihat. Badan dialog dan drawer kini menggulir kontrol yang difokus agar terlihat.
6. **Uji daftar pemeriksaan sesekali gagal** karena kotak cari diisi sebelum halaman selesai dihidrasi. Langkah E2E kini mengulang isian sampai URL pencarian berubah.

## Catatan

- Memori proses Electron saat dashboard terbuka (termasuk proses GPU untuk model 3D) sekitar 1,2 GB working set, belum termasuk PostgreSQL dan server Next. Untuk target perangkat 4 GB perlu diukur ulang di perangkat kelas i3/4 GB. Bila berat, model 3D dashboard adalah kandidat pertama untuk dimatikan otomatis.
- Server Next di build terpasang menyertakan 36 berkas source map. Isinya kode aplikasi, bukan rahasia atau data pasien.
- Uji offline memakai proxy mati, bukan mencabut jaringan fisik. Proses Node (server Next) tidak memakai proxy itu; satu-satunya lalu lintas keluarnya adalah SATUSEHAT, yang di uji diarahkan ke server tiruan lokal.

## Checklist DESIGN_SYSTEM §14

| Butir | Status |
|---|---|
| Nama BrinaDental ERM konsisten | Lulus: `productName`, judul jendela, metadata halaman, installer |
| Hanya enam menu utama | Lulus; Katalog komponen hanya di build development |
| Light/Dark/Ikuti Sistem, font dan aset offline | Lulus: font lokal (`@font-face`), lulus E2E offline, screenshot kedua tema di `tests/evidence/` |
| Token sama, tanpa gradient/shadow dekoratif | Lulus: wash latar dan material kaca sesuai DESIGN_SYSTEM §1–§2 |
| Layout 1366×768, 1920×1080, DPI | Lulus (24 halaman, 4 ukuran) |
| Fokus, label, urutan keyboard, reduced motion | Lulus setelah perbaikan di atas; pembaca layar belum diuji |
| Status offline berbeda dari database gagal | Lulus: status bar memisahkan Database dan Internet; E2E database mati dan offline terpisah |
| Tidak ada nama/NIK di notifikasi OS atau judul jendela | Lulus: judul jendela tetap, tidak ada notifikasi OS |
| Dashboard dan tabel menangani data besar | Lulus (uji kinerja) |
| Butir klinis (odontogram, consent, field identitas, kenyamanan workflow) | Menunggu validasi dokter (UAT) |

## Belum dijalankan

| Butir | Alasan | Langkah |
|---|---|---|
| AC-28 UAT | Membutuhkan dokter | Lembar UAT di `docs/GATE-PRODUKSI.md` |
| Narrator/NVDA | Membutuhkan pengujian manual dengan pembaca layar | Jalankan alur pasien baru dan pemeriksaan dengan Narrator (Win+Ctrl+Enter) |
| AC-01 Windows bersih | Membutuhkan VM atau perangkat kosong | Pasang installer resmi di VM Windows 11 tanpa VC++ dan PostgreSQL |
| AC-24 uninstall/install ulang | Mengubah instalasi pengguna di komputer ini | Jalankan dengan izin, atau di VM |
| AC-21 penuh | Membutuhkan instalasi versi lama lalu pembaruan sungguhan | Pasang v0.0.3, terbitkan versi berikutnya, perbarui |
| Perangkat i3/4 GB | Tidak tersedia | Ulangi `npm run test:kinerja` di perangkat tersebut |
