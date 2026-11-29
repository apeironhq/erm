# T7 — Laporan Tindakan, Pembayaran, Finalisasi, Koreksi, dan Batal

Tanggal uji: 29 November 2026. Mesin: Windows 11 Home x64, skala 125%, mesin development.

## Yang dibangun

| Area | Isi |
|---|---|
| Database | Migrasi `tindakan_pembayaran`: `master_tindakan` (nama unik tanpa membedakan huruf besar, kode ICD-9-CM opsional, `memerlukan_consent`, tarif nullable yang **tidak dipakai**, aktif, penanda sintetis), `tindakan` per versi (jumlah 1–999, gigi FDI valid, flag consent hasil salinan), `pembayaran` satu per kunjungan (nominal 0–999.999.999.999), dan `pembayaran_revisi`. |
| Penguncian di database | `tindakan` ikut trigger isi versi (hanya dapat diubah selama versi DRAF). Satu versi DRAF per pemeriksaan (indeks unik parsial). Trigger `pemeriksaan_jaga`: pemeriksaan batal tidak dapat diubah; pemeriksaan final tidak dapat kembali ke draf atau diubah waktu, pasien, dan nomor kunjungannya; status FINAL wajib menunjuk versi DISAHKAN. Trigger `pembayaran_jaga`: perubahan atau penghapusan pembayaran setelah final **wajib disertai baris `pembayaran_revisi` dalam transaksi yang sama**; kunjungan batal tidak dapat menerima pembayaran. `pembayaran_revisi` append-only. Master tindakan tidak dapat dihapus. |
| Versi kerja | Isi klinis selalu disunting pada versi DRAF: versi awal saat pemeriksaan draf, atau versi koreksi saat pemeriksaan final. Autosave, odontogram, dan workspace memakai versi kerja ini. Waktu kunjungan tidak dapat diubah melalui koreksi. |
| Tab Tindakan | Tabel tindakan: tambah dari master (nama, kode, dan kebutuhan consent disalin dari master) atau manual (kebutuhan consent dipilih dokter, tanpa nilai bawaan). Jumlah bilangan bulat positif, gigi FDI opsional, hapus baris. Tersimpan bersama autosave draf dengan pesan kesalahan per baris. Nama tindakan dapat ditambahkan ke consent dengan satu klik. |
| Pembayaran | Panel terpisah: "Belum diisi" berbeda dari Rp0, nominal berformat rupiah, tanggal bayar, catatan. Tanpa tarif, total tagihan, atau status lunas. Klik ganda tidak membuat entri ganda (unik per kunjungan + revisi; nilai yang sama dianggap sudah tersimpan). Setelah final, ubah atau hapus wajib alasan, tercatat di riwayat, dan tidak menyentuh versi klinis. |
| Finalisasi | Tombol Finalisasi menyimpan draf terakhir, lalu membuka dialog tinjau: pasien, nomor RM, kunjungan, dokter, dan daftar kelengkapan dengan tombol "Buka" ke tab terkait. Tombol pengesahan nonaktif sampai semua kriteria terpenuhi. Server memeriksa ulang, mengisi snapshot identitas (termasuk umur saat kunjungan, alergi, dan riwayat penyakit) dan snapshot dokter (nama, STR, SIP), lalu mengunci versi dalam satu transaksi. |
| Kriteria kelengkapan **[usulan]** | Riwayat alergi/penyakit ditinjau; subjektif atau objektif terisi; minimal satu diagnosis; tindak lanjut diisi atau dinyatakan tidak ada; kebutuhan consent setiap tindakan ditentukan; tindakan yang memerlukan consent memiliki persetujuan yang berlaku (rantai consent terakhir = Setuju, nama tindakan dicocokkan tanpa membedakan huruf besar/spasi). |
| Koreksi | "Buat koreksi" dengan alasan menyalin versi berlaku beserta diagnosis, tindak lanjut, tindakan, dan odontogram menjadi versi KOREKSI/DRAF. Versi berlaku tidak berubah sampai koreksi disahkan. Dialog sahkan menampilkan perbandingan per bagian (sebelum/sesudah). Saat disahkan: versi lama DIGANTIKAN, versi aktif pindah, audit mencatat bagian yang berubah. "Buang koreksi" menyimpan koreksi sebagai DIBUANG. |
| Batal | Hanya dari draf, wajib alasan, versi menjadi DIBUANG (isi tetap tersimpan dan terkunci), mode layar pasien terkait diakhiri. |
| Status | Banner versi: disahkan (dengan waktu dan "Buat koreksi"), koreksi belum disahkan (alasan dan versi yang berlaku), batal (alasan). Riwayat versi tampil ringkas. Daftar Rekam Medis dan detail pasien menampilkan "Final · koreksi draf". Status pembayaran tidak pernah diturunkan dari status medis. |
| Audit | `pemeriksaan.finalisasi`, `pemeriksaan.koreksi_buat`, `pemeriksaan.koreksi_sahkan` (bagian berubah), `pemeriksaan.koreksi_buang`, `pemeriksaan.batal`, `pembayaran.catat`, `pembayaran.ubah`, `pembayaran.hapus`. |

## Hasil uji

| Uji | Hasil |
|---|---|
| Lint, format, typecheck | Lulus |
| `npm test` | 195 tes lulus (20 baru: 7 unit kelengkapan dan skema, 13 integrasi pengesahan/pembayaran di PostgreSQL nyata) |
| `npm run test:e2e` | 61 skenario lulus, dua kali berturut-turut (6 baru untuk T7) |
| `npm run dist` + `npm run test:pkg` | Installer NSIS terbangun; 9 langkah lulus, termasuk tindakan, pembayaran Rp0, dan dialog tinjau finalisasi di build terpasang |
| Pemindaian komentar | Tidak ada komentar di berkas baru dan berkas yang diubah di T7 |

Tes integrasi:
- **AC-11**: tiga tindakan (master, manual, master) tersimpan berurutan tanpa tertukar; nama dan flag consent diambil dari master; jumlah dan gigi divalidasi skema dan database.
- **Finalisasi**: ditolak per kriteria; tindakan yang memerlukan consent ditolak saat consent menolak dan diterima setelah persetujuan; snapshot identitas dan dokter tersimpan; draf usang ditolak; SQL tidak dapat mengubah waktu kunjungan atau mengembalikan status ke draf.
- **AC-14**: koreksi menyalin seluruh isi termasuk odontogram; versi aktif tidak berubah sebelum pengesahan; perbandingan hanya menunjuk "Subjektif"; setelah disahkan versi 1 DIGANTIKAN dengan isi asli utuh dan versi 2 berlaku; kedua versi menolak UPDATE SQL; koreksi kedua ditolak selama masih ada draf; koreksi yang dibuang tersimpan.
- **Batal**: hanya dari draf, isi tetap ada, pemeriksaan batal tidak dapat diubah.
- **Pembayaran / AC-12**: belum diisi ≠ Rp0; tiga simpan paralel menghasilkan satu entri; revisi usang ditolak; setelah final, perubahan tanpa alasan ditolak oleh layanan **dan** trigger (UPDATE/DELETE SQL langsung); perubahan beralasan tercatat di `pembayaran_revisi`, isi versi klinis identik sebelum dan sesudah; riwayat tidak dapat diubah; hapus setelah final wajib alasan; pembayaran pertama setelah final diizinkan tanpa alasan; kunjungan batal menolak pembayaran.

Skenario E2E: tindakan dari master dan manual dengan validasi jumlah (**AC-11**), tanpa tampilan tarif/tagihan/lunas; pembayaran belum diisi → Rp150.000 dengan klik ganda menjadi satu entri; dialog finalisasi menolak kunjungan yang belum lengkap, kelengkapan dilengkapi termasuk consent dari usulan tab Tindakan, lalu finalisasi mengunci isi; ubah pembayaran setelah final wajib alasan dan versi klinis tidak berubah (**AC-12**); koreksi → perbandingan → pengesahan dengan versi asli tetap (**AC-14**); pembatalan draf dengan alasan.

Bukti visual: `t7-finalisasi.png`, `t7-final.png`, `t7-koreksi.png`.

## Temuan dan perbaikan

- **Regex jumlah kehilangan backslash** saat disunting lewat shell (`/^d+$/`), sehingga semua jumlah ditolak. Diganti `/^[0-9]+$/` dan diuji unit.
- **Uji "tanpa status lunas" salah sasaran**: kalimat keterangan "aplikasi tidak menghitung tagihan atau status lunas" ikut cocok. Pemeriksaan kini mencari label UI yang sebenarnya.
- **Variabel destrukturisasi tak terpakai** saat menyalin isi versi diganti pemetaan kolom eksplisit, sehingga kolom baru di masa depan tidak tersalin diam-diam.

## Keputusan yang perlu dikonfirmasi

1. **Kriteria kelengkapan finalisasi** di atas adalah usulan. Mohon konfirmasi kriteria wajib menurut praktik. **[menunggu]**
2. **Pencocokan consent dengan tindakan** memakai nama tindakan. Bila dua tindakan bernama sama memerlukan consent terpisah, perlu tautan per baris.
3. **Pembayaran pada kunjungan batal** ditolak, dan pembayaran yang sudah ada ikut terkunci saat kunjungan dibatalkan. Sesuai?
4. **Koreksi tidak dapat mengubah waktu kunjungan.** Bila waktu salah setelah final, perlu alur khusus.

## Belum tercakup / tindak lanjut

- **Pengelolaan master tindakan di Data Master** (T8). Saat ini master hanya diisi lewat `scripts/tindakan.mjs --sintetis` untuk pengujian.
- **Tampilan histori dari snapshot**: workspace final saat ini menampilkan banner alergi dari data pasien terkini; detail histori yang memakai snapshot versi dibangun di T8/T9.
- **Ringkasan pembayaran di dashboard** berdasarkan tanggal bayar (T9).
