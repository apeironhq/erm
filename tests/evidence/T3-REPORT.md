# T3 — Laporan Data Pasien

Tanggal uji: 29 November 2026. Mesin: Windows 11 Home x64, skala 125%, mesin development.

## Yang dibangun

| Area | Isi |
|---|---|
| Database | Migrasi `pasien`: tabel `pasien`, `pasien_revisi`, `master_jenis_pasien` (seed "Umum"), enum `StatusInfo`, ekstensi `pg_trgm` dengan indeks trigram untuk nama dan nomor RM. Constraint: format NIK 16 digit, jenis kelamin L/P, nama dan nomor RM tidak kosong, status ADA wajib disertai rincian (alergi/riwayat penyakit), nonaktif wajib beralasan, tanggal lahir ≥ 1900. Trigger: pasien tidak dapat dihapus; riwayat perubahan hanya dapat ditambah. |
| Nomor RM | Dibuat dalam transaksi dengan `SELECT … FOR UPDATE` pada `format_rm`, melewati nomor yang sudah dipakai lewat input manual. Nomor RM lama dapat diisi manual (unik). Nomor RM tidak dapat diubah setelah dibuat. |
| Duplikat | Sebelum menyimpan: NIK sama (tidak dapat dipaksakan), atau kemiripan nama ≥ 0,45 (trigram) dengan tanggal lahir sama → dialog tinjauan dengan tautan ke pasien yang ada. Konfirmasi tercatat di audit. Tidak ada penggabungan otomatis. |
| Daftar | Pencarian nama (tanpa beda huruf besar/kecil), awalan nomor RM, atau NIK 16 digit persis; filter aktif/nonaktif/semua; paginasi keyset 25 baris. Kolom: nomor RM, nama, umur dan jenis kelamin, jenis pasien, penanda alergi. NIK, alamat, dan rincian riwayat tidak tampil di tabel. |
| Registrasi/ubah | Kelompok Identitas, Sosial dan kontak, Jenis pasien, Riwayat kesehatan. Status alergi dan riwayat penyakit eksplisit: Belum diketahui / Tidak ada yang dilaporkan / Ada (+ rincian). Umur dihitung saat diketik. Tanggal lahir di masa depan ditolak di klien dan server. Isian tidak hilang saat validasi gagal. Ubah data memakai *optimistic lock* (`revisi`) dan alasan opsional. |
| Detail | Header (nomor RM, umur, jenis kelamin, jenis pasien), peringatan alergi (merah) atau "status alergi belum diketahui" (kuning), tab Identitas & Riwayat Kesehatan (NIK lengkap hanya di sini), Riwayat Pemeriksaan (menunggu T4), Riwayat perubahan (nilai sebelum → sesudah, sumber, alasan). |
| Nonaktifkan | Dialog dengan alasan wajib; dapat diaktifkan kembali; riwayat tetap ada. |
| Penjaga perubahan | Klik tautan di dalam aplikasi saat formulir berubah memunculkan dialog "Perubahan belum disimpan". Menutup jendela memunculkan dialog native lewat proses utama (status *dirty* dikirim via IPC). |
| Ctrl+K | Membuka Data Pasien dengan kotak pencarian terfokus; di halaman Data Pasien langsung memfokuskan pencarian. |
| Audit | `pasien.buat`, `pasien.ubah`, `pasien.lihat` (setiap detail dibuka), `pasien.nonaktifkan`, `pasien.aktifkan`. |
| Data sintetis | `scripts/seed-pasien.mjs` (CLI dengan `--url` eksplisit dan modul untuk tes). NIK berawalan 99 (kode provinsi yang tidak ada) dan alamat "Jalan Sintetis". |

## Hasil uji

| Uji | Hasil |
|---|---|
| Lint, format, typecheck | Lulus |
| `npm test` | 111 tes lulus (unit + integrasi di PostgreSQL nyata; tiap berkas integrasi memakai database sendiri) |
| `npm run test:e2e` | 38 skenario lulus (13 skenario baru untuk Data Pasien) |
| `npm run test:pkg` | 5 langkah lulus, termasuk pendaftaran dan deteksi duplikat dengan `pg_trgm` di build terpasang |

Uji integrasi Data Pasien: nomor RM berurutan; **20 pendaftaran paralel menghasilkan 20 nomor RM unik**; nomor yang dipakai manual dilewati; nomor manual ganda ditolak; duplikat nama mirip + tanggal lahir sama perlu konfirmasi; nama berbeda tidak dianggap duplikat; NIK sama tidak dapat dipaksakan; perubahan tercatat dengan nilai sebelum/sesudah dan alasan; revisi usang ditolak; status selain ADA mengosongkan rincian; DELETE pasien dan riwayat ditolak; database menolak ADA tanpa rincian; tanggal lahir masa depan ditolak; penonaktifan wajib alasan dan tetap dapat dicari; pencarian nama/nomor RM/NIK; paginasi keyset tanpa duplikat atau baris terlewat.

Skenario E2E AC-04: semua field asli tersedia; nomor RM RM-000001/RM-000002; umur "36 tahun 6 bulan" untuk lahir 17 Mei 1990 pada 29 November 2026; peringatan alergi tampil; duplikat ditinjau; NIK sama ditolak; tabel tanpa data sensitif; Ctrl+K; nonaktifkan; paginasi 60 pasien sintetis; isian bertahan saat error; penjaga perubahan saat pindah halaman dan saat menutup jendela; shell tidak ikut tergulir.

Bukti visual: `t3-form-pasien.png`, `t3-detail-pasien.png`, `t3-daftar-pasien.png`.

## Temuan dan perbaikan

- **Konstanta yang diekspor dari modul `"use client"` tidak dapat dipakai di server component.** Nilai awal formulir yang ikut terkirim hanyalah referensi klien, sehingga semua field selain jenis pasien `undefined`. Konstanta dipindah ke `components/pasien/nilai.ts`.
- **React 19 me-reset formulir ber-`action` setelah submit**, sehingga isian hilang saat validasi gagal (bertentangan dengan DESIGN_SYSTEM). Formulir pasien dibuat terkontrol dan dikirim lewat `startTransition`.
- **`beforeunload` tidak cocok untuk Electron.** Pembatalan unload diblokir diam-diam tanpa dialog, dan navigasi di dalam aplikasi tidak memicunya sama sekali. Diganti dengan status *dirty* via IPC, konfirmasi penutupan di proses utama, dan pencegat klik tautan (sesuai TECHNICAL_DESIGN §5.2).
- **Input tersembunyi Radix (radio/select) berposisi `absolute` tanpa kontainer berposisi** membuat dokumen meluber, sehingga seluruh shell ikut tergulir ke atas saat fokus berpindah. Kontainer gulir `main` diberi `position: relative`, dan `html`/`body` memakai `overflow: clip`. E2E kini memeriksa bahwa shell tidak tergulir dan status bar tetap di dasar jendela.
- **Daftar tab menampilkan scrollbar vertikal kecil.** Garis bawah tab diganti *inset shadow*.

## Keputusan yang perlu dikonfirmasi

- **Tanggal lahir dibuat wajib** (umur harus dihitung sesuai PRD). Pasien yang tidak mengetahui tanggal lahir pasti belum ditangani. **[menunggu]**
- **Jenis kelamin opsional**, pilihan L/P (PRD: "sesuai kebutuhan yang disepakati"). Kemungkinan wajib untuk SATUSEHAT. **[menunggu]**
- **Opsi agama dan status pernikahan** memakai daftar umum; Status dan Jenis pasien ditandai "menunggu konfirmasi klien" di build development. **[menunggu]**
- **Ambang kemiripan nama 0,45 (trigram)** adalah usulan; dapat disesuaikan setelah uji dengan data klien. **[usulan]**
- **Setiap pembukaan detail pasien dicatat di audit** (`pasien.lihat`). Ini sesuai PRD §15 (akses tercatat), tetapi menambah volume audit.

## Belum tercakup / tindak lanjut

- **Tombol "Pemeriksaan baru"** di detail pasien belum ditampilkan; dibuat di T4.
- **Perubahan alergi/riwayat dari workspace pemeriksaan** (sumber `WORKSPACE`) sudah didukung layanan, tetapi UI-nya di T4.
- **Indeks trigram memakai ekspresi `lower(nama)`** yang tidak dapat dinyatakan di `schema.prisma`. Sudah dicek: `prisma migrate dev` saat ini menghasilkan migrasi kosong (tidak ada `DROP INDEX`). Tetap tinjau SQL setiap migrasi baru.
- **Generator data sintetis menulis langsung ke database** tanpa catatan audit; hanya untuk development dan tes.
