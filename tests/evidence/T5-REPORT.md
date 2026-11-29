# T5 — Laporan Odontogram

Tanggal uji: 29 November 2026. Mesin: Windows 11 Home x64, skala 125%, mesin development.

## Yang dibangun

| Area | Isi |
|---|---|
| Database | Migrasi `odontogram`: `master_kondisi_gigi`, `odontogram` (satu per versi pemeriksaan), `odontogram_gigi` (status per gigi), `odontogram_temuan` (temuan per gigi dan permukaan). Constraint: nomor FDI valid (11–48, 51–85), simbol dan warna dari daftar tetap, singkatan 1–4 karakter, satu temuan unik per gigi + permukaan + kondisi. |
| Penguncian di database | Trigger `odontogram_jaga`: odontogram, status gigi, dan temuan hanya dapat diubah selama versi pemeriksaan DRAF. Kamus kondisi tidak dapat dihapus (hanya dinonaktifkan). Nama dan kode kondisi disalin ke temuan sehingga riwayat tetap terbaca walau kamus berubah. |
| Penomoran dan tata letak | FDI, empat baris standar (permanen atas, sulung atas, sulung bawah, permanen bawah). Kanan pasien di sisi kiri layar, dengan label "Kanan pasien"/"Kiri pasien" dan garis tengah. Pilihan dentisi Permanen/Campuran/Sulung, dengan saran dari umur pasien saat kunjungan (< 6 tahun sulung, < 13 tahun campuran). |
| Permukaan | Lima permukaan per gigi (Mesial, Distal, Oklusal/Insisal, Bukal/Labial, Palatal/Lingual) ditambah "Seluruh gigi". Label otomatis mengikuti jenis gigi dan rahang. Mesial selalu menghadap garis tengah. |
| Status gigi | Belum diperiksa (garis putus-putus), Normal (garis utuh + centang), Ada temuan. Normal ditolak jika ada temuan; Ada temuan otomatis saat temuan pertama ditambahkan dan kembali ke Belum diperiksa saat temuan terakhir dihapus. |
| Temuan | Beberapa temuan per gigi dan per permukaan; titik penanda jika satu permukaan memiliki lebih dari satu temuan. Kondisi permukaan hanya untuk permukaan; kondisi gigi (silang, lingkaran, segitiga) hanya untuk seluruh gigi. Catatan opsional dapat diubah. Setiap gigi independen. |
| Kamus kondisi | `scripts/kondisi-gigi.mjs --sintetis` mengisi 5 kondisi `SIN-P*`/`SIN-G*` bertanda "(data uji)". Tanpa kamus, status gigi tetap dapat dicatat dan workspace menampilkan peringatan. Kamus klinis tidak dibuat oleh aplikasi. |
| Panel detail | Judul "Gigi 26 — permukaan terpilih: Oklusal", tombol status, pemilih permukaan, kondisi tersaring per cakupan, catatan, daftar temuan dengan ubah catatan dan hapus. |
| Aksesibilitas | Diagram dapat dioperasikan penuh dengan keyboard: satu titik fokus (roving tabindex), panah pindah gigi sesuai posisi di layar, Enter/Spasi memilih. Setiap gigi punya label "Gigi 26, ada temuan, 3 temuan". Tampilan tidak bergantung warna saja: setiap kondisi punya pola atau simbol dan singkatan. Tombol Kontras tinggi dan zoom 80–160%. |
| Titik awal (baseline) | Jika odontogram kunjungan ini kosong dan pasien memiliki odontogram sebelumnya, tampil tawaran "Gunakan sebagai titik awal". Setelah konfirmasi, temuan disalin dan ditandai "Dari kunjungan sebelumnya", sementara semua gigi tetap Belum diperiksa. Odontogram lama tidak berubah. Dicatat di audit (`odontogram.baseline`). |
| Kunjungan sebelumnya | Hingga lima odontogram sebelumnya dapat dilihat hanya-baca di bawah diagram, juga sebelum dentisi dipilih. |
| Ringkasan | Tabel semua temuan (gigi, permukaan, kondisi, catatan, asal). Klik baris memilih gigi tersebut. |
| Tata letak | Panel detail di kanan bila lebar konten ≥ 960 px (container query), di bawah diagram bila lebih sempit. Pada zoom ≤ 100% diagram menyesuaikan lebar; di atas 100% diagram dapat digulir. |

## Hasil uji

| Uji | Hasil |
|---|---|
| Lint, format, typecheck | Lulus |
| `npm test` | 153 tes lulus (23 baru: 11 unit FDI/permukaan/tetangga dan 12 integrasi odontogram di PostgreSQL nyata) |
| `npm run test:e2e` | 52 skenario lulus, dua kali berturut-turut (3 baru untuk odontogram) |
| `npm run dist` + `npm run test:pkg` | Installer NSIS terbangun; 7 langkah lulus, termasuk odontogram tanpa kamus di build terpasang |
| Pemindaian komentar | Tidak ada komentar di berkas baru T5 |

Tes integrasi: dentisi wajib dipilih; gigi di luar dentisi ditolak; beberapa temuan per permukaan dan independen per gigi; temuan ganda dan cakupan yang tidak sesuai ditolak; aturan status Normal/Ada temuan; ubah catatan; hapus temuan terakhir mengembalikan status; ganti dentisi ditolak jika ada gigi yang tidak termasuk; titik awal hanya untuk odontogram kosong, dari pasien yang sama, tanpa mengubah sumber, dan tercatat audit; layanan dan SQL langsung tidak dapat mengubah odontogram versi DISAHKAN; FDI tidak valid ditolak database; kamus tidak dapat dihapus; simbol/warna di luar daftar ditolak.

Skenario E2E:
- **AC-07** pilih dentisi yang disarankan (32 gigi), tambah dua temuan di oklusal 26, satu di mesial 26, kondisi seluruh gigi pada 18, tandai 11 Normal. Database berisi persis empat temuan dan tiga status; gigi tetangga tidak berubah.
- Navigasi keyboard 11 → 12 → 42, fokus berpindah, Enter lalu status Normal. Orientasi (18 kiri, 28 kanan, 18 di atas 48) tetap setelah jendela diperkecil, kontras tinggi, dan zoom 120%.
- **AC-08** kunjungan kedua: odontogram lalu tampil hanya-baca, konfirmasi titik awal menyalin empat temuan bertanda baseline, gigi 11 kembali Belum diperiksa, menghapus temuan baru tidak mengubah odontogram lama, audit tercatat.

Bukti visual: `t5-odontogram.png`, `t5-kontras-zoom.png`, `t5-baseline.png`.

## Temuan dan perbaikan

- **Unik dengan permukaan kosong.** Prisma menghapus indeks `NULLS NOT DISTINCT` buatan tangan. Permukaan dibuat wajib dengan nilai `UTUH` untuk temuan seluruh gigi, sehingga `@@unique` biasa cukup dan migrasi berikutnya kosong.
- **Klik di tengah gigi memilih permukaan oklusal**, bukan seluruh gigi. Klik pada nomor atau bingkai gigi kini memilih seluruh gigi; permukaan dipilih dengan klik polygon atau tombol permukaan.
- **Panel tertumpuk di bawah diagram pada layar 125%.** Lebar konten logis ~1000 px. Sel gigi diperkecil (42 px), diagram menyesuaikan lebar pada zoom ≤ 100%, dan batas container query diturunkan ke 960 px.
- **Label status terpotong** di panel 300 px; ukuran teks dan tinggi tombol disesuaikan.

## Pertanyaan validasi untuk dokter

1. **Orientasi**: kanan pasien di kiri layar (seperti dokter berhadapan dengan pasien). Sudah sesuai kebiasaan praktik?
2. **Peta permukaan pada kotak gigi**: rahang atas — bukal/labial di atas, palatal di bawah; rahang bawah — lingual di atas, bukal/labial di bawah; mesial menghadap garis tengah. Sudah sesuai?
3. **Titik awal**: hanya temuan yang disalin, status gigi tidak. Apakah status Normal sebaiknya juga disalin?
4. **Kamus kondisi**: mohon daftar kondisi resmi praktik (kode, nama, cakupan permukaan/seluruh gigi, simbol, warna, singkatan). Pilihan simbol saat ini: isi, arsir, titik, kotak (permukaan); silang, lingkaran, segitiga (seluruh gigi). **[menunggu kamus dokter]**
5. **Dentisi campuran**: semua gigi permanen dan sulung ditampilkan dalam empat baris. Cukup, atau perlu menyembunyikan gigi yang belum erupsi?

## Belum tercakup / tindak lanjut

- **Pengelolaan kamus kondisi di Data Master** (T8). Saat ini hanya lewat skrip.
- **Finalisasi pemeriksaan** (T7) yang mengunci odontogram lewat status versi; aturan database sudah siap dan teruji.
- **Cetak odontogram** di ringkasan kunjungan (T9/T10).
- Perubahan odontogram langsung tersimpan per aksi (bukan lewat autosave draf), sehingga indikator "Tersimpan pukul" di footer tidak mencerminkan aksi odontogram; kegagalan ditampilkan sebagai toast.
