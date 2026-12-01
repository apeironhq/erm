# Laporan Tagihan dan Pembayaran

Tanggal uji: 1 Desember 2026. Mesin: Windows 11 Home x64. Seluruh data uji sintetis. Melanjutkan `KUITANSI-REPORT.md` dan `DOKUMEN-REPORT.md` tanpa modul kasir terpisah; pembayaran tetap berada di tab Tindakan pada rekam medis.

## Keputusan

Mode tarif PRD §6.6 diaktifkan atas permintaan pengguna (KEPUTUSAN #1–2 diperbarui). Dua pilihan yang ditanyakan: **sekali bayar per kunjungan** (tanpa cicilan; kekurangan tampil sebagai sisa dan dilunasi dengan mengubah pembayaran) dan **pengurangan pada total tagihan saja**.

## Yang dibangun

| Area | Isi |
|---|---|
| Data | Migrasi `20261201130000_tagihan_pembayaran`: kolom tagihan di `pembayaran`, tabel `pembayaran_item`, `nomor_transaksi_harian`, rincian sebelum/sesudah di `pembayaran_revisi`, constraint konsistensi angka, dan trigger `pembayaran_item_jaga` |
| Pembayaran lama | Nominal, tanggal, dan catatan tidak diubah. `total` NULL sehingga tampil sebagai "Nominal tercatat" tanpa status lunas; nomor transaksinya diisi nomor kuitansi `KW-…` yang dulu tercetak |
| Rincian | Tindakan dan jumlahnya diambil dari pemeriksaan; tarif awal dari Data Master bila diisi dan dapat disesuaikan (tarif master ikut disalin untuk jejak). Biaya tambahan manual: obat, bahan medis, biaya lain |
| Perhitungan | `src/lib/tagihan.ts`, dipakai form dan server. Server menghitung ulang dan tidak menerima total dari klien. Potongan persen dibulatkan ke rupiah terdekat |
| Pembayaran | Tunai, Transfer, QRIS, Debit, Lainnya (dengan keterangan). Uang diterima, kembalian (tunai), sisa, status Belum dibayar / Dibayar sebagian / Lunas / Tanpa biaya |
| Nomor transaksi | `TRX-YYYYMMDD-NNNN` per tanggal bayar; tetap saat pembayaran diubah; tidak dipakai ulang setelah dihapus |
| Data Master | Kolom tarif (opsional) di Data Master → Tindakan; tarif tampil di pilihan tindakan |
| UI | Editor inline dua kolom di panel Pembayaran kunjungan; ringkasan menempel; badge status; peringatan bila tindakan berubah setelah tagihan dicatat. Light dan dark mode memakai token design system |
| Cetak | Kuitansi A4/A5 dan struk thermal 58/80 mm memuat rincian, subtotal, pengurangan beserta alasan, total, uang diterima, kembalian, sisa, metode, status, nomor transaksi. Kop dari Profil Praktik. Tanpa diagnosis, NIK, alergi, nomor gigi, atau catatan klinis |
| Riwayat | Detail riwayat menampilkan nomor transaksi, total, dibayar, status, metode; tombol Cetak ulang struk |

## Hasil uji

| Uji | Hasil |
|---|---|
| Prettier, ESLint, typecheck | Lulus |
| `npm test` (unit + integrasi) | 284/284 lulus |
| `npm run test:e2e` | Semua skenario lulus |

Yang diuji otomatis dengan data sintetis:

- **Perhitungan** (unit `tagihan.test.ts`): subtotal, kembalian, sisa, potongan nominal dan persen, pembulatan setengah ke atas, potongan dibatasi subtotal, status termasuk Tanpa biaya, format nomor.
- **Server dan database** (integrasi `pengesahan.test.ts`): 2×140.000 + 25.333 + 3×5.000 dengan potongan 10% menghasilkan subtotal 320.333, potongan 32.033, total 288.300, kembalian 11.700 dari 300.000; tarif master 150.000 tersalin dan tidak berubah saat master diubah ke 999.000; transfer 200.000 dari 500.000 menjadi "Dibayar sebagian" dengan sisa 300.000; non-tunai melebihi total dan potongan melebihi subtotal ditolak; constraint database menolak total atau subtotal item yang tidak konsisten; tiga simpan serentak menghasilkan satu entri dan satu nomor; nomor 0001–0003 berurutan dan tidak dipakai ulang; setelah final perubahan pembayaran maupun rincian tanpa alasan ditolak oleh server dan trigger, versi klinis tidak berubah, revisi menyimpan total sebelum/sesudah.
- **Migrasi** (`migrasi.test.ts`): pembayaran format lama 175.000 revisi 2 tetap utuh setelah migrasi, bernomor `KW-20261120-<RM>-01-R2`, tanpa total, berstatus "Nominal tercatat".
- **Aplikasi Electron** (E2E): tarif master 125.000 terisi otomatis, tindakan tanpa tarif master dibiarkan kosong, biaya tambahan obat 25.000, subtotal Rp425.000, potongan 10% → total Rp382.500, uang 400.000 → kembalian Rp17.500, klik ganda menghasilkan satu entri, tarif master tersimpan 125.000 dan histori tidak berubah saat master diganti 999.000; setelah final, pembayaran 300.000 menjadi "Dibayar sebagian" sisa Rp82.500 dengan alasan wajib; ringkasan dashboard memakai nominal yang diakui (300.000).
- **Cetak**: kuitansi 58 mm, 80 mm, A5, A4 masing-masing satu halaman dengan lebar kertas yang benar (57,8 / 80,1 / 148,2 / 209,9 mm; tinggi thermal mengikuti isi), cetak native dan cetak otomatis lewat stub `webContents.print`, audit `dokumen.cetak`, data pembayaran tidak berubah karena dicetak.

## Bukti visual

- `pembayaran-editor.png`, `pembayaran-editor-gelap.png`: editor tagihan (terang, gelap).
- `pembayaran-tersimpan.png`, `pembayaran-tersimpan-gelap.png`: tagihan tersimpan (terang, gelap).
- `dokumen/kuitansi-a4.pdf`, `kuitansi-a5.pdf`, `kuitansi-58.pdf`, `kuitansi-80.pdf`: hasil cetak PDF, diperiksa visual dengan PyMuPDF.

## Belum diverifikasi

- **Printer fisik belum diuji.** Kompatibilitas dengan printer thermal 58/80 mm maupun printer A4/A5 sungguhan di perangkat klinik belum diverifikasi; pengujian di atas memakai PDF dan stub fungsi cetak. Perlu dicoba langsung di komputer klinik, termasuk pemotongan kertas dan driver printer.
- Tarif Data Master pada instalasi klien masih kosong sampai praktik mengisinya; sistem tidak mengarang tarif.
