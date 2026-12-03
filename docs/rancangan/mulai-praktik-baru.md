# Rancangan: Mulai Praktik Baru

Status: **disetujui dan diimplementasikan** (commit c479f62 untuk T1/T4, 20cc7e3 untuk fitur). Lihat bagian 14 untuk status setiap temuan dan cakupan uji.

## 1. Ringkasan

Fitur ini memungkinkan satu komputer dipakai dokter lain setelah dokter sebelumnya selesai. Data dokter lama tidak dihapus, tidak diubah, dan tidak dicampur dengan praktik baru. Arsip praktik lama disimpan sampai dihapus manual oleh pihak yang berwenang sesuai ketentuan retensi rekam medis.

Ada satu batasan yang harus dipahami sebelum fitur ini dibangun: **pemisahan di dalam aplikasi bersifat logis, bukan batas keamanan.** Semua database berada di satu cluster PostgreSQL dan dijalankan oleh akun Windows yang sama. Siapa pun yang bisa masuk ke akun Windows itu dapat membaca arsip melalui pgAdmin atau alat lain. Untuk pemisahan yang kuat, dokter baru harus memakai akun Windows terpisah (lihat bagian 9).

## 2. Temuan dari kode saat ini

| # | Lokasi | Temuan | Risiko |
|---|---|---|---|
| T1 | `electron/services/backup.ts`, `tukarDatabase()` | Setelah penukaran, semua database berawalan `brinadental_sebelum_` kecuali yang terbaru dihapus (`sisa.rows.slice(1)` lalu `DROP DATABASE`). | **Arsip praktik lama bisa hilang** saat pemulihan berikutnya. Ini harus diperbaiki sebelum fitur apa pun memakai pola ini. |
| T2 | `backup.ts`, `siapkanRestore()` | Jika berkas `.bdbak` berasal dari instalasi yang sama (`instalasiId` cocok) dan header memuat `dekDpapi`, kunci dibuka lewat DPAPI tanpa sandi backup. | Arsip dari praktik lama bisa dipulihkan oleh praktik baru **tanpa sandi** selama `instalasiId` sama. |
| T3 | `electron/main.ts`, `instalasiId()` | `instalasiId` disimpan di `config.json` dan dibuat sekali per komputer. | Praktik baru harus mendapat `instalasiId` baru. Jika tidak, T2 berlaku untuk arsip. |
| T4 | `main.ts`, IPC `backup.hapus` | Renderer bisa menghapus berkas `.bdbak` apa pun melalui `pathMutlak` tanpa pemeriksaan jenis. | Arsip praktik lama bisa terhapus dari UI Backup. |
| T5 | `src/server/backup/service.ts`, `terapkanRetensi` | Retensi hanya untuk jenis `HARIAN`; `PRE_UPDATE` hanya menyimpan yang terbaru. | Arsip harus memakai jenis tersendiri agar tidak ikut aturan ini, dan juga tidak boleh ikut dihapus. |
| T6 | `backup.ts`, `hapusDbRestore()` | Hanya `brinadental_restore` yang dihapus saat batal. | Aman, tetapi nama arsip tidak boleh bertabrakan. |
| T7 | `src/server/auth/service.ts` | Username hanya diisi saat setup. `sudahSetup()` = ada baris di `akun_dokter`. | Database baru harus benar-benar kosong agar Setup Wizard muncul. |

## 3. Evaluasi `.bdbak` sebagai arsip

**Kelebihan**
- Terenkripsi AES-256-GCM dengan kunci data (DEK) yang dibungkus sandi backup. Berkas tidak bisa dibaca tanpa aplikasi dan sandi.
- Ada verifikasi (`verifikasiBerkas`) sebelum dipakai.
- Bisa dipindah ke media lain. Ini penting untuk arsip jangka panjang.
- Tidak bergantung pada cluster yang sedang berjalan.

**Kekurangan**
- Pemulihan butuh aplikasi dan sandi backup, sehingga tidak praktis untuk akses cepat.
- Ukuran besar, dan jumlahnya bertambah.
- Harus dijaga dari T2, T4, dan T5.

**Kesimpulan:** `.bdbak` cocok sebagai **arsip utama** (sumber kebenaran untuk jangka panjang). Database yang diganti nama tetap disimpan **sementara** sebagai titik rollback sampai praktik baru berhasil, lalu tidak dipakai lagi kecuali untuk penghapusan manual.

## 4. Desain arsip

- **Lokasi:** folder `arsip-praktik\<id-praktik>\` di dalam `dataRoot`, terpisah dari `backups\`.
- **Jenis baru:** `ARSIP_PRAKTIK`. Tidak masuk retensi HARIAN, MANUAL, maupun PRE_UPDATE.
- **Pembuatan:** dengan sandi backup dokter lama, selalu diminta. Mekanisme DPAPI dinonaktifkan untuk jenis ini. Header tetap menyimpan `dekTerbungkus` dan `kdf`, tetapi `dekDpapi` dikosongkan.
- **Verifikasi:** `verifikasiBerkas` dijalankan dan harus berhasil sebelum langkah berikutnya.
- **Pemulihan dari arsip:** tidak tersedia di UI biasa. Jika suatu saat diperlukan, prosedurnya dilakukan oleh pihak berwenang dengan sandi arsip.
- **Penghapusan:** tidak ada tombol di UI. Hanya lewat prosedur manual yang didokumentasikan (lihat bagian 10).
- **Database yang diganti nama:** `brinadental_arsip_<id>`. Tidak boleh dihapus otomatis oleh fungsi apa pun. Hanya boleh dihapus manual.

## 5. Alur Mulai Praktik Baru

**Prasyarat (dicek sebelum apa pun berubah)**
1. Sesi aktif dan kata sandi dokter saat ini terverifikasi (`verifikasiPasswordDokter`).
2. Tidak ada draf yang belum disimpan, tidak ada restore atau backup yang sedang berjalan, dan tidak ada layar pasien aktif.
3. Ruang disk cukup untuk arsip dan database baru.

**Langkah**
1. **Backup wajib.** Buat `ARSIP_PRAKTIK` dengan sandi backup dokter lama, lalu verifikasi. Jika gagal, berhenti. Tidak ada yang berubah.
2. **Konfirmasi.** Dokter mengetik nama praktik persis seperti di profil. Tampilkan apa yang akan terjadi: data lama diarsipkan, tidak dihapus, dan aplikasi akan dimulai ulang.
3. **Kunci penulisan.** Tandai status `PERALIHAN` di `config\peralihan.json`. Semua mutasi ditolak selama status ini aktif. Putuskan koneksi ke database aktif.
4. **Ganti nama database aktif** menjadi `brinadental_arsip_<id>`. Ini operasi metadata yang cepat dan atomik.
5. **Buat database baru** `brinadental` dari `template0`, lalu terapkan migrasi.
6. **Tulis konfigurasi baru.** `instalasiId` baru, pengaturan backup dikosongkan, dan folder backup diarahkan ke folder praktik baru. Ditulis ke berkas sementara lalu diganti secara atomik.
7. **Hapus tanda `PERALIHAN`.** Catat audit `praktik.mulai_baru` di database baru, dengan nama praktik lama dan baru. Tanpa data pasien.
8. **Mulai ulang aplikasi.** Boot membaca database baru, `sudahSetup()` bernilai salah, dan Setup Wizard muncul.

**Rollback**
- Gagal sebelum langkah 4: tidak ada perubahan database. Hanya ada arsip baru yang bisa dihapus.
- Gagal setelah langkah 4 dan sebelum langkah 7: putus koneksi, hapus database `brinadental` yang baru (kosong dan dibuat sistem), ganti nama `brinadental_arsip_<id>` kembali menjadi `brinadental`, hapus `peralihan.json`. Dokter melihat pesan yang jelas, dan data tidak berubah.
- Crash di tengah proses: saat boot, jika `peralihan.json` ada, sistem memeriksa keadaan database dan menjalankan rollback yang sesuai. Jika keadaannya tidak bisa dipastikan, aplikasi berhenti di layar pemulihan dan tidak menulis apa pun.
- Setiap rollback dicatat di log dan di audit.

## 6. Pemisahan kredensial dan konfigurasi

| Item | Sebelum | Sesudah |
|---|---|---|
| Database | `brinadental` | `brinadental` baru + `brinadental_arsip_<id>` |
| Sandi cluster (`secrets.json`, `pgPassword`) | satu | tetap satu (satu cluster). Tidak diubah. |
| `instalasiId` (`config.json`) | satu | baru |
| Sandi backup | satu | baru untuk praktik baru. Arsip tetap memakai sandi lama. |
| DEK (`kunci_backup`) | satu | baru (ada di database baru) |
| Folder backup | `backups\` | `backups\` baru untuk praktik baru. Arsip di `arsip-praktik\`. |

Kredensial dokter lama tidak disalin ke praktik baru. Dokter baru mendaftar lewat Setup Wizard.

## 7. Setup Wizard dan restart

- Wizard tidak perlu diubah. Ia muncul karena database baru kosong.
- Restart dilakukan dengan `app.relaunch()` lalu `app.exit()`. Sebelum itu, layanan Postgres dihentikan dengan benar.
- Setelah restart, `pembaruan` tidak diperiksa ulang secara khusus. Ini perlu dikonfirmasi saat implementasi.

## 8. Perbaikan `tukarDatabase()` (T1)

Usulan perubahan, dikerjakan **sebelum** fitur baru dibangun:
- Hapus `DROP DATABASE` otomatis dari `tukarDatabase()`. Database `_sebelum_` dibiarkan dan dicatat.
- Batasi pola yang dikenali sebagai sisa restore ke `brinadental_sebelum_%` saja. `brinadental_arsip_%` tidak pernah disentuh.
- Penghapusan sisa restore menjadi aksi manual lewat prosedur yang didokumentasikan, tidak otomatis.

Konsekuensi: database `_sebelum_` akan menumpuk. Ini harus ditampilkan di Pengaturan (nama dan ukuran) agar disk tidak penuh tanpa disadari. Peringatan disk yang sudah ada tetap berlaku.

## 9. Batasan dan alternatif yang lebih kuat

- Di dalam aplikasi, dokter baru yang punya akses ke akun Windows yang sama tetap bisa membaca arsip lewat alat database. Ini tidak bisa dicegah dari dalam aplikasi.
- **Alternatif yang kuat tanpa mengubah aplikasi:** akun Windows terpisah untuk setiap dokter. Setiap akun punya `%LOCALAPPDATA%` sendiri, sehingga cluster, sandi, dan arsip terpisah.
- **Alternatif jangka panjang:** satu cluster per praktik (folder `pgdata`, port, dan sandi sendiri). Ini perubahan arsitektur dan perlu persetujuan tersendiri.

## 10. Penghapusan arsip

- Hanya dilakukan secara manual oleh pihak yang berwenang sesuai ketentuan retensi rekam medis yang berlaku. Lamanya retensi perlu dipastikan oleh pemilik praktik.
- Prosedur tertulis: cek ketentuan, pastikan ada salinan di tempat lain, lalu hapus berkas `.bdbak` dan database arsip. Dilakukan dengan persetujuan tertulis dan dicatat.
- Aplikasi tidak menyediakan tombol hapus arsip.

## 11. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Arsip terhapus oleh `tukarDatabase` (T1) | Kehilangan data medis | Perbaikan T1 sebelum fitur, dan uji integrasi yang memastikan `brinadental_arsip_*` tetap ada |
| Arsip dipulihkan tanpa sandi (T2) | Kebocoran data antarpraktik | Jenis `ARSIP_PRAKTIK` selalu memakai sandi, tanpa DPAPI |
| Arsip terhapus dari UI (T4) | Kehilangan data | Tolak `backup.hapus` untuk jenis arsip |
| Crash di tengah peralihan | Database tidak konsisten | Penanda `peralihan.json` dan rollback saat boot |
| Rollback gagal | Database tidak bisa dibuka | Hentikan di layar pemulihan, jangan menulis, catat log |
| Dokumen lama berubah identitas | Ketidaksesuaian dokumen | Dokumen memakai `snapshotDokter`; perlu diverifikasi untuk consent dan draf |
| Disk penuh karena arsip dan sisa restore | Layanan gagal | Pengecekan ruang sebelum peralihan, dan tampilan ukuran arsip |
| Nama praktik tidak unik | Konfirmasi keliru | Konfirmasi membandingkan dengan nama profil saat ini |
| Log memuat data pasien | Kebocoran | Log hanya nama praktik dan stempel waktu |
| Pembaruan aplikasi saat peralihan | Migrasi ganda | Peralihan mengunci pembaruan selama proses |

## 12. Rencana uji (setelah persetujuan)

- Integrasi dengan Postgres asli: peralihan sukses, arsip utuh (verifikasi ulang), database baru kosong.
- Injeksi kegagalan di setiap langkah (1 sampai 8), lalu cek rollback.
- Crash simulasi di setiap titik, lalu cek pemulihan saat boot.
- Uji regresi `tukarDatabase` untuk T1.
- Uji bahwa `ARSIP_PRAKTIK` tidak bisa dipulihkan tanpa sandi dan tidak bisa dihapus lewat IPC.
- E2E: dokter A, mulai praktik baru, dokter B daftar, data A tidak terlihat.
- Uji ulang update dan backup yang sudah ada.

## 13. Keputusan yang dibutuhkan

1. Setujui perbaikan T1 dan T4 sebagai langkah pertama.
2. Setujui format arsip `.bdbak` sebagai arsip utama, dengan database yang diganti nama sebagai titik rollback.
3. Tentukan siapa yang berwenang menghapus arsip dan ketentuan retensi yang berlaku.
4. Pilih apakah pemisahan logis di dalam aplikasi cukup, atau dokter baru wajib memakai akun Windows terpisah.

## 14. Status implementasi

| # | Perbaikan | Uji |
|---|---|---|
| T1 | `tukarDatabase()` tidak lagi menghapus database `_sebelum_` lama. | `tests/integration/backup.test.ts`: penukaran kedua mempertahankan database `_sebelum_` pertama. |
| T2 | Backup `ARSIP_PRAKTIK` ditulis dengan `dekDpapi` kosong, jadi selalu perlu sandi backup. | `tests/integration/praktik-baru.test.ts`: berkas arsip ditolak tanpa sandi (`PERLU_SANDI`), ditolak dengan sandi salah (`KUNCI_SALAH`), dan terbuka dengan sandi benar, walaupun `instalasiId` sama. |
| T3 | Peralihan memanggil `gantiInstalasiId()` (`electron/services/config.ts`). | `tests/unit/config-instalasi.test.ts`: ID baru ditulis ke `config.json`, pengaturan lain tetap. `praktik-baru.test.ts`: dipanggil tepat sekali saat peralihan sukses. |
| T4 | IPC `backup.hapus` memakai `hapusBerkasBackup()`, yang menolak berkas di folder `arsip-praktik`. | `tests/unit/arsip-praktik.test.ts`: berkas arsip sungguhan tidak terhapus, backup biasa terhapus, jalur `..` tidak lolos. |

Belum diuji: alur E2E dua dokter (dokter A, praktik baru, dokter B) dan peralihan pada aplikasi hasil installer.
