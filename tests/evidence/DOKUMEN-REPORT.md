# Laporan Cetak, Pratinjau, dan PDF

Tanggal uji: 1 Desember 2026. Mesin: Windows 11 Home x64. Seluruh data uji sintetis.

## Audit awal

| Yang sudah ada | Keputusan |
|---|---|
| `app:print`: mencetak seluruh jendela lewat dialog Windows, dipakai untuk kode pemulihan dengan CSS `@media print` | Dipertahankan apa adanya untuk kode pemulihan; tidak dipakai untuk dokumen |
| Data dokumen: `detailRiwayat` (versi sah, snapshot identitas dan dokter), `ambilOdontogram`, `daftarConsent` + tanda tangan, `ambilPembayaran` | Dipakai ulang; `detailRiwayat` diberi opsi `draf` untuk versi kerja. Tidak ada loader yang menduplikasi |
| Template dokumen, pratinjau, ekspor PDF | Belum ada; dibangun |

## Yang dibangun

| Area | Isi |
|---|---|
| Jenis dokumen | Identitas pasien, riwayat pemeriksaan (per pasien); rekam medis, resume medis, odontogram, rencana perawatan, tindak lanjut, rincian tindakan, bukti pembayaran (per kunjungan); informed consent (per rantai keputusan) |
| Template | `KerangkaDokumen`: kop praktik dan logo, judul, nomor `RM / K<kunjungan> / V<versi>`, waktu cetak, tanda air dan keterangan status, kaki halaman `@page` (praktik · dokumen · nomor · Halaman X dari Y). Bagian klinis dipakai ulang di semua dokumen |
| Halaman sumber | `/dokumen/<jenis>/<id>[?versi=n]`, wajib sesi aktif, warna terang tetap, logo dan tanda tangan sebagai data URL (offline) |
| Electron | Jendela tersembunyi tersandbox, validasi jalur ketat, cek pengalihan ke halaman kunci, `printToPDF` A4 dari ukuran CSS, `webContents.print` (dialog printer Windows), `showSaveDialog`, tampilkan di folder hanya untuk berkas yang baru disimpan. Jendela dokumen ditutup saat pratinjau ditinggalkan, halaman dimuat ulang, atau aplikasi keluar |
| Pratinjau | `/cetak?jenis=&id=`: halaman PDF yang sama digambar dengan pdf.js (`pdfjs-dist` 6.5.438, Apache-2.0, offline) sebagai lembar A4 putih; scrollbar mengikuti aplikasi; Simpan PDF, Cetak |
| Titik masuk | Menu Dokumen di Riwayat (versi yang sedang dilihat), workspace rekam medis untuk semua status (draf: "Dokumen draf"; final, koreksi belum disahkan, dan batal: dokumen versi yang berlaku), detail pasien. Daftar dokumen kunjungan disusun satu fungsi bersama (`src/lib/menu-dokumen.ts`) untuk workspace dan Riwayat |
| Draf dan final | Draf: tanda air DRAF, "belum disahkan", identitas terkini, umur dihitung dari tanggal kunjungan. Final: snapshot identitas dan dokter saat disahkan, pernyataan pengesahan elektronik dengan waktu dan versi. Dibatalkan dan versi digantikan diberi tanda dan keterangan |
| Kejujuran isi | Nilai kosong ditulis "Tidak diisi". Tanda tangan hanya dari rekaman consent; bila tidak ada, ditulis metode buktinya. Ruang tanda tangan dokter kosong untuk tanda tangan basah. Bukti pembayaran tanpa tarif atau tagihan |
| Privasi | Nama berkas `Jenis_NomorRM_Tanggal.pdf` tanpa nama pasien. NIK hanya pada identitas dan rekam medis lengkap. Riwayat pemeriksaan tidak menampilkan isi klinis kunjungan draf |
| Audit | `dokumen.pratinjau`, `dokumen.cetak`, `dokumen.pdf`; kategori "Dokumen dan cetak" |

## Hasil uji

| Uji | Hasil |
|---|---|
| Prettier, ESLint, typecheck | Lulus |
| `npx vitest run` | 256/256 lulus (4 baru: jenis dokumen, pola jalur, penolakan jalur asing, nama berkas) |
| `npm run test:e2e` | Semua skenario lulus, termasuk skenario baru dokumen. Satu putaran sempat gagal di "keluar dan login" (menu akun di Dashboard tidak terbuka dalam 30 detik, tidak menyentuh kode dokumen); putaran berikutnya lulus seluruhnya |
| `npm run dist` + `npm run test:pkg` | Installer terbangun; smoke test build terpasang lulus 11/11 |

Skenario E2E dokumen: buka menu Dokumen di Riwayat → pratinjau Rekam medis siap → Simpan PDF (dialog disimulasikan) menghasilkan PDF A4 → Cetak (printer disimulasikan karena dialog Windows tidak dapat diklik otomatis) → audit pratinjau, PDF, dan cetak tercatat → 12 PDF dibuat langsung lewat jembatan Electron dan diperiksa A4 serta jumlah halamannya → jalur `/dashboard` ditolak → status dokumen DRAF, DIGANTIKAN, dan FINAL benar.

Verifikasi PDF (PyMuPDF, terpisah dari E2E):

| Dokumen | Halaman | Ukuran | "Halaman X dari Y" | Tanda air |
|---|---|---|---|---|
| Rekam medis (final, versi 2) | 3 | A4 595×842 pt | Semua halaman | — |
| Rekam medis (versi 1) | 3 | A4 | Semua halaman | DIGANTIKAN |
| Rekam medis (draf) | 3 | A4 | Semua halaman | DRAF |
| Resume, odontogram, rencana, tindak lanjut, tindakan, pembayaran | 1 | A4 | Ya | — |
| Identitas, riwayat pemeriksaan | 1 | A4 | Ya | — |
| Informed consent (dengan penarikan) | 2 | A4 | Semua halaman | — |

Perbaikan dari pemeriksaan visual:
- Halaman kosong di akhir dokumen (tinggi `html/body` layout aplikasi ikut tercetak) → tinggi dilepas dan elemen lain disembunyikan saat dokumen.
- Diagram odontogram dan blok tanda tangan terbelah antarhalaman (Chromium tidak menahan `break-inside` di wadah flex) → dokumen memakai aliran blok.
- Pernyataan pengesahan tersisa sendirian di halaman 2 → jarak dirapatkan; odontogram, pembayaran, dan resume kini satu halaman.
- Umur saat kunjungan pada draf tertulis "Tidak diisi" → dihitung dari tanggal lahir dan tanggal kunjungan.
- Iframe pratinjau hanya setinggi ±185 px → dipasang absolut memenuhi panel.
- Penampil PDF Chromium menampilkan bingkai gelap dan scrollbar sendiri yang tidak dapat diatur → diganti penggambaran halaman dengan pdf.js (disetujui pemilik proyek); `plugins` pada jendela utama dimatikan lagi.
- Jendela dokumen tersembunyi tertinggal saat halaman dimuat ulang → ditutup otomatis pada navigasi jendela utama.

Bukti: `dokumen-pratinjau.png` (tangkapan asli jendela), `dokumen/*.pdf` (12 PDF), `dokumen/*.png` (halaman terpilih).

## Belum diverifikasi

- Dialog printer Windows dan hasil cetak fisik: alurnya diuji dengan printer simulasi; pencetakan ke printer sungguhan perlu dicoba di perangkat klien.
- Template informed consent dan metode bukti tetap **[menunggu]** validasi SOP; dokumen hanya menampilkan apa yang dicatat.
- Logo praktik sungguhan: diuji dengan tanda bawaan (instalasi uji tanpa logo).
