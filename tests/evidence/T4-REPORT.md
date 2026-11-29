# T4 — Laporan Workspace Pemeriksaan

Tanggal uji: 29 November 2026. Mesin: Windows 11 Home x64, skala 125%, mesin development.

## Yang dibangun

| Area | Isi |
|---|---|
| Database | Migrasi `pemeriksaan`: `pemeriksaan`, `pemeriksaan_versi`, `diagnosis`, `tindak_lanjut`, `icd10_sumber`, `icd10`. Relasi versi aktif (FK + unik). Constraint: nomor kunjungan/versi ≥ 1, batal wajib alasan, koreksi wajib alasan, "tidak ada tindak lanjut" harus tanpa isi, satu diagnosis utama per versi (indeks unik parsial). Indeks trigram untuk pencarian ICD-10. |
| Penguncian di database | Trigger: pemeriksaan tidak dapat dihapus; versi tidak dapat dihapus; versi yang sudah disahkan tidak dapat diubah, kecuali transisi ke DIGANTIKAN tanpa perubahan isi; diagnosis dan tindak lanjut hanya dapat diubah selama versinya DRAF; referensi ICD-10 dan sumbernya tidak dapat dihapus atau diubah kode/namanya. |
| ICD-10 | Importer `scripts/icd10.mjs`: CSV (pemisah `;`, tab, atau `,`, dengan header opsional, menolak kode ganda), checksum SHA-256, sumber baru menonaktifkan sumber lama tanpa menghapusnya. Mode `--sintetis` membuat 36 kode `SIN.xxx` bertanda "(data uji)". Tanpa referensi, diagnosis tidak dapat diketik bebas. Sumber sintetis ditandai "Data sintetis — bukan ICD-10 resmi" di workspace. |
| Membuat pemeriksaan | Dari detail pasien, dari Rekam Medis → Pemeriksaan baru (cari dan pilih pasien), atau dari registrasi pasien baru (`?lanjut=pemeriksaan`). `client_request_id` membuat klik berulang menghasilkan satu kunjungan. Nomor kunjungan per pasien dibuat dengan baris pasien dikunci. Pasien nonaktif ditolak. Draf yang sudah ada ditampilkan sebelum memulai pemeriksaan baru. |
| Daftar Rekam Medis | Pencarian nama atau nomor RM; filter status (Draf/Final/Batal) dan periode (hari ini, 7 hari, 30 hari, semua; dihitung di zona praktik); kolom diagnosis utama; aksi Lanjutkan/Lihat; paginasi keyset. |
| Workspace | Header: nama, status, nomor RM, umur saat kunjungan, kunjungan ke-n, tanggal/jam, dokter pelaksana. Peringatan alergi menetap di atas tab. Enam tab internal: Identitas, Anamnesis, Odontogram (T5), Informed Consent (T6), Tindak Lanjut, Tindakan (T7). Footer lengket: indikator simpan dan tombol Simpan draf. |
| Autosave | Disimpan 1,5 detik setelah berhenti mengetik, saat pindah tab, saat jendela disembunyikan, dan dengan Ctrl+S. *Optimistic lock* `revisi`; konflik ditampilkan dengan tombol Muat ulang, tanpa menimpa. Indikator: Belum disimpan / Menyimpan… / Tersimpan pukul HH.MM / Gagal menyimpan + Coba lagi. Penjaga perubahan T3 aktif selama ada perubahan yang belum tersimpan. |
| Tab Identitas | Identitas pasien terkini (draf) dengan tautan "Lihat profil terkini"; waktu kunjungan dapat diubah selama draf (tanggal + jam di zona praktik, tidak boleh di masa depan); dokter pelaksana dari profil; riwayat alergi/penyakit dapat diperbarui ke data pasien (tercatat sebagai revisi sumber `WORKSPACE` dengan ID pemeriksaan); konfirmasi "riwayat telah ditinjau" per kunjungan. |
| Tab Anamnesis | Subjektif, Objektif (dua kolom pada layar lebar), Diagnosis ICD-10 lewat combobox pencarian offline (awalan kode atau kata di nama), utama/sekunder, tambah/hapus, "Jadikan utama", dan Rencana perawatan. Diagnosis pertama otomatis menjadi utama; tidak ada pemilihan diagnosis otomatis. |
| Tab Tindak Lanjut | "Tidak ada tindak lanjut" eksplisit; instruksi; tanggal kontrol opsional (kosong ≠ hari ini); daftar tindak lanjut kunjungan sebelumnya (hanya-baca). |
| Detail pasien | Tombol "Pemeriksaan baru" dan tab Riwayat Pemeriksaan (tanggal, diagnosis utama, tanggal kontrol, status, Lanjutkan/Lihat). |
| Audit | `pemeriksaan.buat`, `pemeriksaan.buka`. Simpan draf tidak diaudit per ketikan; finalisasi dan koreksi diaudit di T7. |

## Hasil uji

| Uji | Hasil |
|---|---|
| Lint, format, typecheck | Lulus |
| `npm test` | 130 tes lulus (19 baru: util waktu, skema draf, importer, dan 12 tes integrasi pemeriksaan di PostgreSQL nyata) |
| `npm run test:e2e` | 49 skenario lulus, dua kali berturut-turut (11 baru untuk pemeriksaan) |
| `npm run test:pkg` | 6 langkah lulus, termasuk pemeriksaan baru dan autosave di build terpasang |

Tes integrasi: lima permintaan paralel dengan ID yang sama → satu kunjungan; nomor kunjungan per pasien; pasien nonaktif ditolak; SOAP/diagnosis/tindak lanjut tersimpan, utama otomatis, revisi usang ditolak; kode tidak dikenal dan waktu di masa depan ditolak; tindak lanjut kunjungan sebelumnya tersedia; versi DISAHKAN menolak perubahan isi, diagnosis, dan tindak lanjut tetapi mengizinkan DIGANTIKAN; versi, pemeriksaan, dan ICD-10 tidak dapat dihapus; database menolak dua diagnosis utama dan "tidak ada tindak lanjut" yang berisi; pencarian ICD-10 dan daftar pemeriksaan per status/periode/pasien.

Skenario E2E: daftar kosong; klik ganda "Mulai pemeriksaan" → satu kunjungan; alergi tampil di workspace; tanpa referensi ICD-10 tidak ada kolom diagnosis bebas; **AC-06** SOAP dan diagnosis tersimpan otomatis dan tetap utuh setelah pindah tab; tindak lanjut + Ctrl+S; konfirmasi riwayat dan pembaruan riwayat dari workspace; **AC-10** tindak lanjut sebelumnya tampil di kunjungan kedua; daftar, filter, dan riwayat di detail pasien; audit; **isian terakhir tetap ada setelah aplikasi dimatikan paksa**; **AC-13** draf dilanjutkan dari daftar setelah aplikasi dimulai ulang.

Bukti visual: `t4-anamnesis.png`, `t4-identitas.png`, `t4-tindak-lanjut.png`, `t4-daftar.png`.

## Temuan dan perbaikan

- **Foreign key versi aktif yang ditulis manual akan dihapus Prisma** pada migrasi berikutnya karena tidak tercatat di `schema.prisma`. Relasinya kini dideklarasikan di skema dan migrasi disesuaikan. Sudah dicek bahwa `prisma migrate dev` menghasilkan migrasi kosong.
- **Risiko kehilangan diagnosis.** Diagnosis yang kode referensinya hilang tidak dapat dibawa ke klien, sehingga autosave berikutnya akan menghapusnya. Ditutup di akar: baris ICD-10 dan sumbernya tidak dapat dihapus atau diubah (trigger); sumber lama hanya dinonaktifkan.
- **Proses `prisma migrate dev` yang menunggu input** tertinggal dan memegang advisory lock database dev. Dihentikan; migrasi berikutnya dibuat tanpa mode interaktif.
- **Footer lengket berlatar 95%** membuat teks di belakangnya tembus pandang. Diganti latar solid di workspace dan form pasien.
- **Aturan lint React** (`refs`, `immutability`, `purity`) menuntut pola yang aman: status autosave disinkronkan lewat satu setter, penjadwalan ulang lewat ref, dan pengecekan waktu dipindah ke fungsi modul.

## Keputusan yang perlu dikonfirmasi

- **Diagnosis wajib berasal dari referensi ICD-10.** Selama file ICD-10 resmi belum diimpor, diagnosis tidak dapat diisi sama sekali di build terpasang. **[menunggu file ICD-10]**
- **Waktu kunjungan** default saat pemeriksaan dibuat dan dapat diubah selama draf (KEPUTUSAN #8). Batas bawah tahun 2000, tidak boleh di masa depan. **[usulan]**
- **Setiap pembukaan workspace dicatat di audit** (`pemeriksaan.buka`), sejalan dengan `pasien.lihat`.

## Belum tercakup / tindak lanjut

- **Finalisasi, koreksi, dan pembatalan pemeriksaan** di T7 (tombol belum ditampilkan; aturan database sudah siap).
- **Odontogram (T5), informed consent (T6), tindakan dan pembayaran (T7)** masih ditandai "belum tersedia" di tab masing-masing.
- **Antarmuka impor ICD-10 di Data Master** (T8). Saat ini impor hanya lewat `node scripts/icd10.mjs`.
- **Penguncian sesi tidak menunggu autosave terakhir.** Jika Windows dikunci dalam 1,5 detik setelah mengetik, ketikan terakhir dapat belum tersimpan. Pertimbangkan *flush* sebelum kunci di T12.
