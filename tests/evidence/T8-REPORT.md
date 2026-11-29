# T8 — Laporan Riwayat, Dashboard, Data Master, dan Importer ICD-10

Tanggal uji: 29 November 2026. Mesin: Windows 11 Home x64, skala 125%, mesin development.

## Yang dibangun

| Area | Isi |
|---|---|
| Sumber data riwayat | Satu fungsi `daftarRiwayat` dipakai bersama oleh Riwayat Pemeriksaan global dan timeline di detail pasien. Filter pasien, pencarian nama/nomor RM, status, dan periode (zona praktik); urut tanggal terbaru; paginasi keyset. Setiap baris menunjuk versi yang berlaku, sehingga kunjungan yang dikoreksi tampil sekali dengan penanda "Dikoreksi · versi n". |
| Riwayat Pemeriksaan | Hanya kunjungan final dan batal (draf tetap di Rekam Medis). Kolom tanggal, pasien, nomor RM, diagnosis utama, ringkasan tindakan, status, dan penanda koreksi. Empty state untuk instalasi kosong dan pencarian tanpa hasil. |
| Detail riwayat | Halaman hanya-baca `/riwayat/[id]` dengan enam bagian yang sama seperti workspace. Identitas diambil dari **snapshot saat disahkan** (termasuk umur saat kunjungan, alergi, riwayat penyakit, dokter, STR, dan SIP), bukan data pasien terkini. Pemilih versi untuk semua versi yang sah (awal, koreksi, digantikan); versi yang digantikan diberi keterangan versi penggantinya. Kunjungan batal menampilkan alasan; draf dialihkan ke workspace. Odontogram hanya-baca, consent berurutan, tindakan, pembayaran, dan riwayat perubahan pembayaran. Membuka detail dicatat di audit. |
| Timeline pasien | Tab Riwayat Pemeriksaan di detail pasien kini memakai sumber yang sama, menampilkan ringkasan tindakan dan penanda koreksi; draf → Lanjutkan, final/batal → Lihat (detail riwayat). |
| Dashboard | Empat angka: total pasien aktif, pemeriksaan hari ini (tanpa batal), draf belum final, pembayaran hari ini (berdasarkan tanggal bayar di zona praktik, tanpa kunjungan batal, beserta jumlah catatan). Akses cepat (pasien baru, pemeriksaan baru, lanjutkan draf, cari pasien). Grafik pemeriksaan 14 hari (SVG ringan, garis teal, tabel tersembunyi untuk pembaca layar) dan kontrol 30 hari ke depan; keduanya menampilkan empty state bila kosong. Tabel pemeriksaan terbaru dengan Lanjutkan/Lihat. Tidak ada angka contoh atau persentase tanpa pembanding. |
| Data Master — ICD-10 | Referensi aktif (nama, versi, jumlah kode, tersedia offline, penanda sintetis), pencarian kode/nama, riwayat sumber. Importer CSV di aplikasi: periksa berkas (jumlah, sidik SHA-256, contoh lima kode) lalu impor sebagai referensi aktif. Mendukung BOM, header, kutip, dan pemisah `;`/tab/koma; menolak kode ganda, baris rusak, berkas non-UTF-8, dan berkas >20 MB. Sumber lama dinonaktifkan tanpa dihapus; berkas yang sama dengan referensi aktif ditolak. Diunggah lewat route multipart (tanpa batas ukuran server action), hanya untuk sesi aktif di luar mode layar pasien. |
| Data Master — Tindakan | Tambah/ubah nama, kode ICD-9-CM, kebutuhan consent (tanpa nilai bawaan), dan status aktif; jumlah pemakaian. Nama unik tanpa membedakan huruf besar/spasi. Tarif tidak ditampilkan. |
| Data Master — Kondisi gigi | Tambah kondisi dengan kode, nama, cakupan, simbol yang sesuai cakupan, warna, singkatan, dan pratinjau simbol. Setelah dibuat hanya nama dan status aktif yang dapat diubah, agar odontogram lama tetap tampil sama. Kondisi nonaktif tetap dimuat untuk menggambar odontogram lama, tetapi tidak dapat dipilih (dicek juga di server). |
| Data Master — Jenis pasien | Tambah/ubah nama dan status aktif dengan jumlah pasien; minimal satu jenis harus tetap aktif. |
| Audit | `master.tindakan_buat/ubah`, `master.kondisi_buat/ubah`, `master.jenis_pasien_buat/ubah`, `icd10.impor`, dan `pemeriksaan.buka` untuk detail riwayat. |

## Hasil uji

| Uji | Hasil |
|---|---|
| Lint, format, typecheck | Lulus |
| `npm test` | 205 tes lulus (10 integrasi baru untuk riwayat, dashboard, master, dan importer) |
| `npm run test:e2e` | 65 skenario lulus, tiga kali berturut-turut (4 baru untuk T8) |
| `npm run dist` + `npm run test:pkg` | Installer NSIS terbangun; 10 langkah lulus, termasuk dashboard, riwayat kosong, dan impor ICD-10 di build terpasang |
| Pemindaian komentar | Tidak ada komentar di berkas baru dan berkas yang diubah di T8 |

Tes integrasi:
- **AC-16**: instalasi kosong menghasilkan nol dan daftar kosong; setelah data sintetis (pasien nonaktif, final, draf, pembayaran kemarin, kunjungan batal berpembayaran, kunjungan 20 hari lalu, kontrol lewat), setiap angka sama dengan query SQL referensi; kontrol hanya yang akan datang dan tidak batal; tren 14 hari dan urutan pemeriksaan terbaru benar.
- **AC-15**: riwayat histori hanya final/batal tanpa id ganda; kunjungan yang dikoreksi tampil sekali dengan versi 2; filter pasien hanya mengembalikan pasien tersebut dan konsisten dengan timeline; pencarian tidak tertukar antarpasien; detail versi 1 menampilkan isi asli dan snapshot nama lama meskipun nama pasien diubah; draf tidak memiliki detail riwayat.
- **Master**: nama tindakan ganda ditolak; tindakan nonaktif tidak muncul untuk dipilih; mengganti nama/kode/flag consent master tidak mengubah tindakan pada kunjungan final; simbol yang tidak sesuai cakupan dan kode ganda ditolak; kondisi nonaktif tetap dimuat dengan simbolnya dan menolak temuan baru; nama temuan lama tetap; jenis pasien terakhir tidak dapat dinonaktifkan.
- **Importer**: BOM, kutip ganda, header, dan koma di nama terbaca; kode ganda, baris tanpa pemisah, dan berkas kosong ditolak; sumber baru aktif dan lama tetap ada; berkas sama ditolak; diagnosis kunjungan lama tetap terbaca.

Skenario E2E: dashboard kosong di instalasi baru (**AC-16**); dashboard setelah data uji sama dengan query referensi, termasuk Rp175.000 dari pembayaran yang dikoreksi (**AC-16**); riwayat tanpa draf, tanpa ganda, penanda koreksi, detail versi 2 dan versi 1 yang digantikan dengan identitas snapshot (**AC-15**); master tindakan baru dan dinonaktifkan, kondisi gigi baru dengan pratinjau, impor ICD-10 lewat berkas, histori tindakan dan diagnosis tidak berubah, audit lengkap.

Bukti visual: `t8-dashboard.png`, `t8-riwayat-detail.png`, `t8-master.png`.

## Temuan dan perbaikan

- **Kondisi gigi nonaktif hilang dari kamus** sehingga odontogram lama akan kehilangan simbolnya. Kamus kini memuat semua kondisi; hanya pemilihan dan server yang membatasi ke kondisi aktif.
- **Simbol kondisi dapat berubah** setelah dipakai akan mengubah tampilan odontogram lama. Kode, cakupan, simbol, dan warna kini tetap setelah dibuat.
- **Label tanggal terakhir pada grafik terpotong**; ruang kanan grafik diperlebar.
- **Input berkas tetap menampilkan nama berkas** setelah impor berhasil; input kini direset.
- **Selector tes**: judul empty state berupa paragraf, dan nominal yang dikoreksi muncul dua kali (nilai dan riwayat).

## Penyimpangan dari rencana

- **Grafik tren tanpa Recharts.** Satu grafik garis cukup dibuat dengan SVG langsung, tanpa menambah dependensi dan ukuran paket. Tampilan mengikuti design system (garis teal solid, sumbu ringan, tanpa gradien atau animasi) dan tersedia tabel untuk pembaca layar.
- Laporan T7 menyebut ringkasan pembayaran dashboard di T9; sesuai rencana, bagian itu selesai di T8.

## Keputusan yang perlu dikonfirmasi

1. **File ICD-10 resmi** belum tersedia. Format yang didukung: CSV kode dan nama per baris, UTF-8. Mohon konfirmasi sumber dan formatnya. **[menunggu file]**
2. **Riwayat global tidak menampilkan draf** (draf tetap di Rekam Medis dan timeline pasien). Sesuai?
3. **Pembayaran pada kunjungan batal tidak dihitung** di dashboard. Sesuai?
4. **Kamus kondisi gigi dan master tindakan produksi** masih menunggu daftar resmi dokter.

## Belum tercakup / tindak lanjut

- **Cetak/salinan rekam medis** dari detail riwayat (sesuai SOP) belum dibangun; di luar cakupan T8 kecuali diwajibkan.
- **Backup, restore, tampilan audit, dan status database** di T9.
