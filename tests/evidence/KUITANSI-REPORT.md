# Laporan Kuitansi Pembayaran dan Printer

Tanggal uji: 1 Desember 2026. Mesin: Windows 11 Home x64. Seluruh data uji sintetis. Melanjutkan fitur dokumen (`DOKUMEN-REPORT.md`) tanpa mengubah arsitekturnya.

## Batasan dari keputusan proyek

> Diperbarui 1 Desember 2026: batasan di bawah tidak berlaku lagi sejak mode tarif diaktifkan. Lihat `PEMBAYARAN-REPORT.md`.

PRD AC-11 dan KEPUTUSAN #1 menetapkan satu nominal pembayaran per kunjungan, tanpa tarif per tindakan, total tagihan, atau status lunas. Kuitansi karena itu memuat rincian tindakan dengan jumlahnya, satu **Total dibayar** dari transaksi tercatat beserta terbilang, dan status **Diterima** (ditambah "dikoreksi" bila pembayaran pernah diubah). Tidak ada nominal per tindakan yang dikarang.

## Yang dibangun

| Area | Isi |
|---|---|
| Template | Kuitansi A4 dan A5 (kerangka dokumen yang sama: kop, logo, nomor, Halaman X dari Y) dan struk thermal 58 mm / 80 mm (hitam pekat, garis putus-putus, tinggi mengikuti isi) |
| Isi | Identitas praktik, dokter, pasien, nomor RM, nomor kuitansi, tanggal bayar, kunjungan, rincian dan jumlah tindakan, total dibayar, terbilang, status, catatan pembayaran. Tanpa diagnosis, NIK, alergi, atau nomor gigi |
| Nomor kuitansi | `KW-<tanggal bayar>-<RM>-<kunjungan>[-R<revisi>]`, deterministik dari transaksi; tanpa tabel atau migrasi baru |
| Cetak ulang | Ditandai "Cetak ulang" bila audit mencatat cetak sebelumnya; tombol Cetak bukti di panel pembayaran workspace, Cetak ulang bukti di Riwayat, dan menu Dokumen |
| Pratinjau | Pilihan 58 mm, 80 mm, A5, A4 (awal mengikuti pengaturan), keterangan printer dan salinan; halaman digambar sesuai proporsi kertas |
| Cetak native | `webContents.print` dengan `pageSize` (mikron untuk thermal, A5/A4 bernama), margin nol untuk thermal, printer dan salinan dari pengaturan; dialog Windows untuk cetak dari pratinjau, senyap untuk cetak langsung |
| Pengaturan | Pengaturan → Printer & struk: printer (daftar dari Windows, termasuk printer bawaan), ukuran kertas, salinan 1–5, cetak otomatis setelah pembayaran dicatat, Tes cetak (halaman tanpa data pasien). Disimpan per komputer di `config.json` |
| Cetak otomatis | Setelah pembayaran tersimpan, bila diaktifkan, bukti dikirim senyap ke printer pengaturan; kegagalan tidak memengaruhi pembayaran dan diberi tahu untuk cetak ulang |
| Integritas | Mencetak hanya membaca data dan menulis audit `dokumen.cetak`; tabel pembayaran tidak disentuh |
| Perbaikan | `readConfig()` membuang `instalasiId` dan penanda pembaruan setiap aplikasi dibuka ulang (ID instalasi berganti, hasil update tak terlapor); kini dipertahankan bersama pengaturan printer |

## Hasil uji

| Uji | Hasil |
|---|---|
| Prettier, ESLint, typecheck | Lulus |
| `npx vitest run` | 272/272 lulus (16 baru: terbilang, nomor kuitansi, pengaturan printer, jalur ukuran) |
| `npm run test:e2e` | Semua skenario lulus |
| `npm run dist` + `npm run test:pkg` | Installer terbangun; smoke test build terpasang lulus |

Skenario E2E kuitansi (printer disimulasikan; opsi cetak yang dikirim ke Windows direkam dan diperiksa):
- Pengaturan printer disimpan lewat UI (58 mm, cetak otomatis) dan terbaca kembali.
- Tes cetak: senyap, lebar 58 000 µm, margin nol.
- Pratinjau mengikuti ukuran pengaturan; ganti ke A5 menggambar ulang; Cetak memakai dialog dengan `pageSize: "A5"` dan salinan dari pengaturan.
- Cetak langsung 80 mm: senyap, lebar 80 000 µm, tinggi sesuai isi.
- PDF keempat ukuran: lebar benar, satu halaman, tinggi thermal mengikuti isi.
- Nominal, revisi, dan waktu ubah pembayaran identik sebelum dan sesudah semua pencetakan; cetak tercatat di audit.

Verifikasi PDF (PyMuPDF):

| Ukuran | Kertas | Halaman | Batas teks horizontal |
|---|---|---|---|
| Thermal 58 mm | 57,8 × 91,0 mm | 1 | 5,1–53,1 mm |
| Thermal 80 mm | 80,1 × 99,1 mm | 1 | 4,1–76,1 mm |
| A5 | 148 × 210 mm | 1 | 11,0–137,3 mm |
| A4 | 210 × 297 mm | 1 | 15,9–194,0 mm |

Perbaikan dari pemeriksaan:
- Kuitansi A5 meluber ke halaman 2 → jarak, kotak total, dan ruang tanda tangan dirapatkan khusus A5.
- Tinggi struk thermal tetap 297 mm karena aturan `@page` hasil ukur kalah urutan dari template → disisipkan di akhir dokumen.
- Kegagalan di tengah skenario membiarkan printer tiruan dan pengaturan aktif sehingga skenario lain ikut gagal → pemulihan dipindah ke `finally`.

Bukti: `dokumen/kuitansi-{58,80,a5,a4}.pdf` dan `.png`.

## Belum diverifikasi

- Pencetakan ke printer thermal fisik dan printer standar sungguhan: driver thermal berbeda-beda dalam menerima ukuran kertas khusus; perlu tes cetak di perangkat klien (tombol Tes cetak tersedia untuk itu).
- Logo praktik pada kuitansi A4/A5 (instalasi uji tanpa logo; struk thermal sengaja tanpa logo agar jelas di printer termal).
