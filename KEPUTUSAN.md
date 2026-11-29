# BrinaDental ERM — Log Keputusan

Keputusan yang melengkapi `PRD.md` dan `DESIGN_SYSTEM.md`. Ditetapkan 29 November 2026. Item bertanda **[menunggu]** tetap perlu konfirmasi klien/dokter sebelum produksi.

## Klinis dan data

| # | Topik | Keputusan |
|---|---|---|
| 1 | Nominal pembayaran | Satu nominal total per kunjungan. Tabel tindakan hanya berisi nama, jumlah, gigi terkait (opsional). |
| 2 | Entri pembayaran | Satu entri per kunjungan (nominal + tanggal bayar + catatan opsional); koreksi tercatat di audit dengan alasan. |
| 3 | Kewajiban consent | Master Tindakan memiliki flag `memerlukan consent`. Tindakan di luar master ditentukan dokter saat input. |
| 4 | Status kunjungan | Draf, Final, Koreksi, Batal (Batal wajib alasan). Terpisah dari status pembayaran dan SATUSEHAT. |
| 5 | Alergi/riwayat baru saat pemeriksaan | Dapat diubah dari workspace; memperbarui profil pasien (dengan riwayat perubahan) dan tersimpan di snapshot kunjungan. |
| 6 | Diagnosis | Mendukung banyak diagnosis dengan penanda utama/sekunder. |
| 7 | Kode tindakan | Master Tindakan memiliki kolom kode ICD-9-CM opsional untuk persiapan SATUSEHAT. |
| 8 | Tanggal kunjungan | Terisi waktu saat pemeriksaan dibuat; dapat diubah dokter selama Draf. |
| 9 | Penyimpanan draf | Autosave berkala ke PostgreSQL (debounce setelah berhenti mengetik) + tombol Simpan draf / Ctrl+S. Indikator status jujur. |
| 10 | Odontogram | FDI, 5 permukaan per gigi (M, D, O/I, B/L, L/P), snapshot penuh per kunjungan. Kamus kondisi dan simbol disimpan sebagai data master, bukan hard-code. **[menunggu]** validasi dokter. |
| 11 | Mode consent pasien | Tombol "Tampilkan ke pasien": layar penuh berisi isi consent dan tanda tangan saja; keluar memerlukan password dokter. |
| 15 | Nomor RM | Format dapat diatur dokter saat setup (prefix, panjang, nomor awal) agar bisa meneruskan nomor lama; unik per instalasi; diperlakukan sebagai string. |
| 17 | Status & Jenis pasien | Status = status pernikahan; Jenis = Umum (opsi tambahan via master). **[menunggu]** konfirmasi klien. |

## Keamanan dan operasional

| # | Topik | Keputusan |
|---|---|---|
| 12 | Pemulihan akun | Recovery code ditampilkan sekali saat setup untuk disimpan/dicetak dokter; dapat mereset password. Tanpa akun tersembunyi. |
| 13 | Enkripsi | File backup dienkripsi aplikasi dengan kunci dari password backup terpisah. Database aktif dilindungi BitLocker dan izin file Windows. |
| 14 | Kunci sesi | Default idle 10 menit, dapat diubah di Pengaturan. |
| 16 | Zona waktu | WIB/WITA/WIT dipilih saat setup profil praktik. |
| 19 | Ctrl+K | Fokus pencarian pasien (nama, nomor RM, NIK). |

## Teknis

| Topik | Keputusan |
|---|---|
| Arsitektur | Server Next.js standalone berjalan tersembunyi di proses Electron, bind hanya ke 127.0.0.1 dengan port acak dan token sesi. |
| ICD-10 | File resmi disediakan user/klien. Development memakai importer + data sintetis. |
| Code signing | Sertifikat disediakan user/klien nanti. Development build tanpa tanda tangan. |

## Penyelarasan dokumen

- Label sidebar memakai **Riwayat Pemeriksaan** (sesuai PRD), bukan "Riwayat".
- Nama produk cukup tampil di title bar; header sidebar memakai logo/wordmark tanpa duplikasi teks yang sama.
- Status Batal ditambahkan ke workspace, daftar Rekam Medis dan Riwayat.
