# T6 — Laporan Informed Consent

Tanggal uji: 29 November 2026. Mesin: Windows 11 Home x64, skala 125%, mesin development.

## Yang dibangun

| Area | Isi |
|---|---|
| Database | Migrasi `consent`: tabel `consent` (menempel pada pemeriksaan, bukan versi), enum keputusan `SETUJU`/`MENOLAK`/`DITARIK`/`TIDAK_DIPERLUKAN`, pemberi `PASIEN`/`WALI`, metode bukti, dan jalur pencatatan (`WORKSPACE`/`LAYAR_PASIEN`). Kolom `sesi.mode_pasien_consent_id` untuk mode layar pasien. |
| Aturan di database | Keputusan, waktu, sidik isi, jalur, dan snapshot dokter terisi bersamaan. Setuju/menolak wajib berisi indikasi, manfaat, risiko, dan alternatif. Pemberi, metode, dan minimal satu tindakan wajib ada; wali wajib menyebut hubungan. "Tidak diperlukan" wajib beralasan. Tanda tangan di layar wajib berisi PNG + stroke dan hanya lewat layar pasien. Tanda tangan maksimal 512 KB. |
| Append-only | Trigger `consent_jaga` menolak UPDATE/DELETE pada consent yang sudah diputuskan dan menolak TRUNCATE. Penarikan adalah baris baru yang menautkan `consent_sebelumnya_id` (unik); database hanya mengizinkan penarikan atas persetujuan pada pemeriksaan yang sama. |
| Sidik isi | `hash_isi` = SHA-256 dari isi kanonik (tindakan, penjelasan, pemberi, metode, keputusan, alasan, dokter penjelas, waktu, jalur, dan SHA-256 PNG tanda tangan). Ditampilkan sebagai "Sidik isi" dan dapat diverifikasi ulang. |
| Tab Informed Consent | Banner **[menunggu validasi SOP]**. Consent baru per kelompok tindakan; tindakan terkait diketik (tabel tindakan dibuat di T7 dan akan ditautkan). Indikasi/tujuan, manfaat, risiko, alternatif, pemberi keputusan (nama pasien terisi otomatis bila "Pasien sendiri"), hubungan wali, metode bukti, keterangan bukti. Simpan draf dengan revisi optimistis, hapus draf dengan konfirmasi, penjaga perubahan belum tersimpan. |
| Catat keputusan | Dialog tanpa pilihan bawaan, alasan (wajib untuk "Tidak diperlukan"), peringatan bahwa keputusan tidak dapat diubah. Metode tanda tangan di layar hanya dapat diputuskan lewat layar pasien. |
| Riwayat keputusan | Per kelompok: keputusan berurutan (setuju → ditarik kembali), waktu, pemberi, metode, jalur, dokter penjelas, alasan, sidik isi, rekaman tanda tangan, dan isi penjelasan. Badge menunjukkan keputusan yang berlaku. "Catat penarikan" hanya untuk persetujuan yang berlaku. |
| Mode layar pasien | "Tampilkan ke pasien" mencatat mode di sesi, lalu proses utama memasang jendela **kiosk** (layar penuh). Halaman hanya berisi nama praktik, nama pasien, dokter penjelas, isi consent, pilihan keputusan tanpa bawaan, dan tanda tangan. Semua halaman, aksi server, dan API lain dialihkan atau ditolak selama mode aktif; jendela tidak dapat ditutup. Keluar lewat "Kembalikan ke dokter" tanpa kata sandi ulang (sejak Desember 2026; otorisasi dari sesi login dokter yang masih aktif, sebelum keputusan diminta konfirmasi); membuka kunci sesi atau keluar akun juga mengakhiri mode. |
| Signature pad | Canvas 560×200 logis (minimal 240×120), pointer events untuk mouse/pena/sentuh, latar putih, ekspor PNG + stroke dengan waktu. "Hapus tanda tangan" meminta konfirmasi. |
| Audit | `consent.keputusan` (keputusan, jalur, penarikan dari, sidik isi), `consent.layar_pasien_mulai`, `consent.layar_pasien_selesai`, dan `consent.layar_pasien_gagal` (hanya pada log lama, saat keluar masih memakai kata sandi). |

## Hasil uji

| Uji | Hasil |
|---|---|
| Lint, format, typecheck | Lulus |
| `npm test` | 175 tes lulus (22 baru: 12 unit aturan keputusan, rantai, dan skema; 10 integrasi consent di PostgreSQL nyata) |
| `npm run test:e2e` | 55 skenario lulus, dua kali berturut-turut (3 baru untuk consent) |
| `npm run dist` + `npm run test:pkg` | Installer NSIS terbangun; 8 langkah lulus, termasuk consent dan mode kiosk di build terpasang |
| Pemindaian komentar | Tidak ada komentar di berkas baru dan berkas yang diubah di T6 |

Tes integrasi (**AC-09**): persetujuan dan penolakan tercatat terpisah, dapat ditelusuri lewat audit, dan **penolakan tidak pernah terhitung sebagai persetujuan**; keputusan tanpa penjelasan, pemberi, atau alasan ditolak; tanda tangan di layar hanya lewat layar pasien dengan PNG valid; penarikan menjadi baris baru, persetujuan lama dan sidiknya tetap utuh; penolakan tidak dapat ditarik atau diubah menjadi setuju (layanan maupun SQL langsung); consent yang diputuskan tidak dapat diubah, dihapus, atau di-truncate; database menolak "setuju" tanpa penjelasan meskipun melewati layanan; revisi usang ditolak; consent baru hanya untuk pemeriksaan draf; mode layar pasien hanya untuk consent lengkap dan tercatat di sesi serta audit.

Skenario E2E:
- **AC-09 persetujuan**: isi consent, "Tampilkan ke pasien" → jendela kiosk; layar tidak menampilkan menu, nomor RM, atau data alergi; membuka `/dashboard` dan `/pasien` dialihkan kembali; jendela tidak dapat ditutup; tombol konfirmasi nonaktif tanpa pilihan dan tanpa tanda tangan; tidak ada pilihan tercentang otomatis; setelah konfirmasi, "Kembalikan ke dokter" kembali ke tab consent tanpa kata sandi; sebelum keputusan, dialog konfirmasi dan "Lanjutkan di layar pasien" mempertahankan kiosk; rekaman tanda tangan tampil.
- **Penarikan**: tampil berurutan Setuju → Ditarik kembali dan tertaut ke persetujuan.
- **AC-09 penolakan**: wali, formulir kertas, dicatat dokter dengan alasan; tombol catat nonaktif sebelum memilih; SQL langsung tidak dapat mengubah penolakan menjadi persetujuan; audit lengkap.

Bukti visual: `t6-layar-pasien.png`, `t6-consent.png`.

## Temuan dan perbaikan

- **Sidik isi tidak cocok saat diverifikasi.** Fungsi hash menyebarkan seluruh baris sehingga kolom revisi dan waktu ubah ikut terhitung. Kini hanya kolom isi yang dipilih eksplisit.
- **Tanda tangan di luar layar.** Area tanda tangan berada di bawah lipatan pada layar 125%; skenario E2E menggulir ke area tersebut sebelum menggambar.
- **Komentar eslint untuk `<img>`** tidak diperbolehkan (aturan tanpa komentar); diganti `next/image` tanpa optimasi.
- **Skenario T2 yang flaky.** Pada satu run, halaman berada di Riwayat Pemeriksaan saat skenario durasi kunci dimulai (balapan navigasi klien setelah berpindah enam menu dengan cepat). Skenario kini membuka Pengaturan secara eksplisit; dua run berikutnya lulus penuh.

## Keputusan yang perlu dikonfirmasi

1. **Template isi consent** (judul, bagian, dan kalimat pernyataan pasien) dan **metode bukti yang sah** menurut SOP praktik. Pilihan saat ini: tanda tangan di layar, formulir kertas bertanda tangan, lainnya (dengan keterangan). **[menunggu SOP]**
2. **Keputusan oleh pasien di layar** hanya Setuju/Menolak (atau Tarik pada penarikan). "Tidak diperlukan" hanya dapat dicatat dokter dengan alasan. Sesuai?
3. **Penarikan setelah pemeriksaan final** diizinkan (consent menempel pada kunjungan, bukan versi). Consent baru hanya untuk pemeriksaan draf. Sesuai?
4. **Saksi** belum menjadi kolom. Perlu ditambahkan jika SOP mewajibkan saksi.

## Belum tercakup / tindak lanjut

- **Tautan ke baris tindakan** dan validasi finalisasi "tindakan yang memerlukan consent harus memiliki persetujuan yang berlaku" di T7. Fungsi `susunRantai`/`disetujui` sudah siap dan teruji.
- **Cetak atau ekspor consent** untuk salinan pasien (T9/T10), menunggu format resmi.
- Mode layar pasien tetap tunduk pada kunci otomatis idle; jika pasien membaca lebih dari durasi kunci, dokter perlu membuka kunci (yang juga mengakhiri mode layar pasien).
