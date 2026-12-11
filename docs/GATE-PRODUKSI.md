# Gate produksi: langkah dan bukti

Aplikasi boleh dipakai dengan data pasien nyata hanya bila semua gate di `IMPLEMENTATION_PLAN.md` § "Gate sebelum data pasien nyata" terpenuhi. Dokumen ini menjabarkan cara menutup setiap gate, siapa yang melakukannya, dan bukti yang perlu disimpan. Temuan rujukan ada di `APPLICATION_AUDIT.md` (B-02 sampai B-05).

Status per 2 Desember 2026. Perbarui kolom status setiap kali sebuah gate ditutup.

| Gate | Pelaksana | Status | Bukti yang disimpan |
|---|---|---|---|
| Kamus odontogram, simbol, permukaan, dentisi divalidasi | Dokter | Belum | Daftar kondisi di Data Master yang ditandatangani dokter |
| Template dan metode bukti consent disetujui SOP | Dokter/praktik | Belum | SOP tertulis; banner "menunggu validasi SOP" dimatikan setelahnya |
| Field wajib finalisasi disepakati | Dokter | Belum | Catatan keputusan di `KEPUTUSAN.md` |
| ICD-10 resmi terpasang, versi tercatat | Dokter + pengembang | Belum | Nama sumber, versi, lisensi di Data Master › ICD-10 |
| Status/Jenis pasien dikonfirmasi | Klien | Menunggu (`KEPUTUSAN.md` #17) | Keputusan di `KEPUTUSAN.md` |
| Installer ditandatangani | Pemilik repo | Belum, repo belum punya secret sertifikat | Tanda tangan valid di Properti › Tanda Tangan Digital installer |
| Instal bersih, uninstall, instal ulang, dan pembaruan installer-ke-installer | Otomatis di CI | Workflow "Uji instalasi bersih" berjalan setelah setiap rilis | Run workflow yang lulus. SmartScreen dan antivirus tetap perlu dicoba di komputer praktik |
| Backup terpisah, jadwal, retensi, pemegang sandi; restore diuji | Dokter + pengembang | Sebagian: checklist dashboard sudah mengingatkan | Riwayat backup ke drive lain; catatan uji restore |
| BitLocker aktif di perangkat praktik | Pemilik perangkat | Perangkat pengembang: drive C: aktif. Perangkat praktik belum diperiksa | Butir "Aktifkan BitLocker" selesai di dashboard |
| SATUSEHAT terverifikasi | Pengembang + praktik | Belum, kredensial sandbox belum ada | Catatan uji sandbox (lihat bawah) |
| UAT disetujui dokter | Dokter | Belum | Lembar UAT di bawah, ditandatangani |

## 1. Sertifikat code signing (B-02)

1. Beli sertifikat code signing (OV atau EV) atas nama praktik atau pengembang. Simpan berkas `.pfx` dan sandinya di pengelola sandi, bukan di repo.
2. Di GitHub › repo › Settings › Secrets and variables › Actions:
   - Secret `WIN_CSC_LINK`: isi `.pfx` dalam base64 (`[Convert]::ToBase64String([IO.File]::ReadAllBytes("sertifikat.pfx"))`).
   - Secret `WIN_CSC_KEY_PASSWORD`: sandi `.pfx`.
   - Variable `WIN_PUBLISHER_NAME`: nama subjek sertifikat, persis seperti tertulis di sertifikat.
3. Rilis berikutnya otomatis ditandatangani dan `verifyUpdateCodeSignature` tidak lagi dimatikan (`.github/workflows/rilis.yml`).
4. Workflow Rilis kini berhenti bila sertifikat diisi tetapi `WIN_PUBLISHER_NAME` kosong (tanpa nama penerbit, aplikasi klinik akan menolak semua pembaruan), dan memeriksa bahwa `BrinaDental ERM.exe` serta installer bertanda tangan sah atas nama penerbit tersebut sebelum rilis diunggah.
5. Bukti: buka Properti installer › Tanda Tangan Digital, pastikan nama penerbit benar dan tanda tangan valid. Pasang, lalu pastikan SmartScreen menampilkan nama penerbit. Pada sertifikat OV, SmartScreen dapat tetap memperingatkan sampai installer mengumpulkan reputasi unduhan.
6. Klinik yang memakai versi tanpa tanda tangan tetap menerima rilis bertanda tangan pertama. Mulai versi itu, pembaruan yang ditandatangani penerbit lain ditolak.

Sebelum sertifikat asli ada, workflow `Uji tanda tangan` (`.github/workflows/uji-tanda-tangan.yml`) membuktikan alurnya dengan dua sertifikat uji self-signed yang hanya dipercaya di runner CI: build ditandatangani "penerbit uji" dengan opsi yang sama seperti workflow Rilis, lalu aplikasi harus menolak pembaruan yang ditandatangani penerbit lain dan menerima pembaruan dari penerbit yang sama. Ini tidak menggantikan sertifikat asli: SmartScreen dan kepercayaan Windows di komputer praktik tetap memerlukan sertifikat dari penerbit tepercaya.

Catatan: sertifikat EV yang berada di token USB atau HSM cloud tidak dapat dipakai lewat `WIN_CSC_LINK`. Untuk jenis itu workflow perlu disesuaikan dengan layanan penandatangan yang dipakai.

## 1a. Uji instalasi bersih (F-04)

Workflow `.github/workflows/instal-bersih.yml` berjalan otomatis setelah workflow Rilis lulus, atau manual lewat Actions › Uji instalasi bersih › Run workflow (isi versi, atau kosongkan untuk rilis terbaru). Setiap job memakai runner Windows baru tanpa data BrinaDental:

- **bersih:** unduh installer rilis, pasang tanpa dialog (`/S`), setup pertama di folder data bawaan, daftarkan pasien sintetis dan draf pemeriksaan, uninstall, pastikan folder data tetap ada, pasang ulang, masuk dengan akun lama, dan pastikan draf utuh.
- **pembaruan:** pasang rilis sebelumnya, isi data sintetis, pasang rilis baru di atasnya, lalu pastikan versi berganti dan data utuh.
- **non-admin:** buat akun Windows standar di runner, lalu sebagai akun itu (dipastikan tanpa hak admin) pasang installer tanpa elevasi, setup, isi data sintetis, buka ulang aplikasi, masuk, dan pastikan aplikasi serta data berada di folder akun tersebut.

Skrip penggeraknya `tests/e2e/instal-bersih.mjs`. Skrip ini menolak berjalan di luar CI karena menulis ke folder data bawaan; jangan jalankan di komputer praktik. Yang belum tercakup: SmartScreen, antivirus pihak ketiga, dan perangkat RAM rendah.

## 2. BitLocker (B-05)

Dashboard menampilkan butir "Aktifkan BitLocker di drive …" dan Pengaturan › Database menampilkan statusnya. Aplikasi membaca status tanpa hak administrator. Bila tampil "Belum dapat dipastikan", periksa manual:

1. Buka PowerShell sebagai administrator dan jalankan `manage-bde -status C:` (ganti huruf drive sesuai drive data aplikasi).
2. Pastikan "Protection Status" bernilai "Protection On".
3. Bila mati: Windows Pro, Pengaturan › Privasi & keamanan › Enkripsi perangkat atau Panel Kontrol › Enkripsi Drive BitLocker. Simpan kunci pemulihan di luar perangkat (akun Microsoft praktik atau cetakan yang disimpan aman).
4. Windows Home tanpa "Enkripsi perangkat" tidak memiliki BitLocker. Pilih perangkat yang mendukung, atau tingkatkan ke Pro.

Drive tujuan backup tidak perlu BitLocker karena berkas `.bdbak` sudah dienkripsi aplikasi.

## 3. Uji printer fisik (B-04)

E2E hanya memakai printer virtual. Ulangi langkah ini di printer yang dipakai praktik, sekali untuk setiap printer:

1. Pengaturan › Printer: pilih printer, ukuran kertas (58 mm, 80 mm, A5, atau A4), dan jumlah salinan.
2. Buat pemeriksaan uji dengan pasien sintetis, isi tagihan dengan minimal 6 baris tindakan dan satu biaya tambahan, catat pembayaran.
3. Cetak kuitansi dengan "Cetak sekarang" (senyap) dan dengan dialog cetak. Periksa:
   - Tidak ada teks terpotong di tepi kiri/kanan; total dan nomor transaksi terbaca.
   - Jumlah salinan sesuai pengaturan.
   - Kertas termal dipotong setelah dokumen, tidak ada kertas kosong panjang.
4. Cetak Rekam medis dan Informed consent ke printer A4/A5. Periksa kop, tanda tangan, dan nomor halaman.
5. Bukti: foto hasil cetak dan nama/model printer. Bila ada yang terpotong, catat ukuran kertas dan driver untuk diperbaiki.

## 4. SATUSEHAT sandbox (B-03)

Ikuti `docs/SATUSEHAT-KEBUTUHAN-DATA.md` § "Perlu verifikasi di sandbox", lalu jalankan `npm run uji:satusehat-sandbox` (§ "Uji sandbox otomatis") dan simpan laporannya sebagai bukti. Yang dibutuhkan dari praktik: kredensial sandbox (client ID dan secret), ID organisasi, dan ID lokasi. Data klinis yang masih kosong (Observation odontogram, `dischargeDisposition`, golongan darah/kehamilan, OHIS, Composition resume) perlu dikonfirmasi dokter sebelum mode produksi dibuka. Jangan menyatakan "terintegrasi SATUSEHAT" sebelum pengiriman ke sandbox resmi lolos tanpa penolakan.

## 5. UAT bersama dokter

Gunakan data sintetis atau pasien uji, jangan data pasien nyata. Setiap baris diisi Lulus/Gagal dan catatan.

Versi siap cetak dengan langkah per menu, keputusan pengesahan klinis (formulir consent, metode bukti, kamus kondisi gigi, syarat finalisasi, daftar tindakan, layar pasien, SATUSEHAT), tabel temuan, dan lembar persetujuan ada di `docs/uat/lembar-uat-dokter.html`. Buka di browser lalu cetak ke A4. Lembar yang sudah ditandatangani adalah bukti gate ini.

| No | Skenario | Hasil yang diharapkan | Lulus/Gagal | Catatan |
|---|---|---|---|---|
| 1 | Instalasi baru dan setup awal | Wizard selesai, kode pemulihan tersimpan, dashboard menampilkan checklist persiapan | | |
| 2 | Lengkapi checklist persiapan | Diagnosis resmi, kamus kondisi, tarif, folder backup di drive lain, backup pertama, BitLocker: semua tercentang dan kartu hilang | | |
| 3 | Daftarkan pasien baru dan cari kembali | Nomor RM sesuai format, pencarian nama/RM/NIK menemukan pasien | | |
| 4 | Pemeriksaan lengkap | Anamnesis, odontogram, diagnosis ICD-10, tindakan, rencana tersimpan otomatis; indikator simpan jujur | | |
| 5 | Informed consent di layar pasien | Layar pasien terkunci (kiosk), tanda tangan tersimpan, keputusan tercatat | | |
| 6 | Finalisasi | Kriteria kelengkapan jelas; setelah final, isi tidak dapat diubah | | |
| 7 | Koreksi berversi, termasuk tindakan baru yang perlu consent | Versi asli tetap ada, perbandingan tampil, consent dapat dibuat selama koreksi | | |
| 8 | Batalkan pemeriksaan | Wajib alasan; tidak dihitung di statistik; dokumen hanya rekam medis bertanda batal | | |
| 9 | Tagihan dan pembayaran | Tarif terisi dari master, pengurangan wajib alasan, status Lunas/Sebagian benar | | |
| 10 | Cetak kuitansi, rekam medis, consent | Sesuai bagian 3 | | |
| 11 | Backup manual dan restore ke perangkat lain | Restore meminta sandi backup, data utuh, audit terverifikasi | | |
| 12 | Kunci idle dan lupa kata sandi | Layar terkunci setelah idle; kode pemulihan bekerja sekali | | |
| 13 | Pembaruan aplikasi | Pembaruan terunduh, backup pra-pembaruan dibuat, data tetap utuh | | |
| 14 | Tema terang dan gelap | Semua layar terbaca di kedua tema | | |

Persetujuan UAT:

- Nama dokter: ______________________
- Tanggal: ______________________
- Tanda tangan: ______________________
