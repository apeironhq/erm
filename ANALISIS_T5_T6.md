# Analisis T-5 dan T-6

Tanggal: 12 Desember 2026. Basis: versi 0.0.22 (commit 5d2de16).

Analisis dilakukan tanpa mengubah source code proyek. Prototipe dibuat di git worktree sementara di luar folder proyek dan dihapus setelah diukur.

**Pembaruan:** opsi C disetujui dan sudah diterapkan (§5).

## Ringkasan

| | Temuan | Rekomendasi |
|---|---|---|
| T-5 | Membuka "Tambah pasien" memakan 141 ms. Sekitar 90 ms dari jumlah itu adalah biaya merender formulir pasien sendiri; perpindahan rute hanya menambah ±45 ms. Rute terpisah juga menimbulkan masalah UX: filter dan pencarian daftar hilang, dan setelah Batal tombol Back membuka dialog lagi. | Jika ingin diperbaiki, pakai **modal berbasis state React** hanya untuk tombol di halaman Data Pasien. Ini pola yang sama dengan semua dialog lain di aplikasi. Rute `/pasien/baru` tetap ada untuk Dashboard, Rekam Medis, dan pengujian. Intercepting Route tidak disarankan. |
| T-6 | Akar penyebabnya **proteksi bawaan Chromium**, bukan bug aplikasi maupun Next.js. Chromium mengabaikan perubahan URL lewat History API bila terjadi lebih dari ±200 kali dalam 10 detik. | **Tidak perlu diubah.** Kondisi itu butuh ±20 perpindahan halaman per detik secara terus-menerus, mustahil dilakukan manusia. Proteksinya jangan dimatikan. |

Temuan tambahan di luar T-5/T-6: menu bawaan Electron menyediakan **Muat ulang (Ctrl+R)**. Menu ini membuang isian formulir yang belum disimpan tanpa konfirmasi (§3.4).

## 1. Metode

- Build produksi (Next standalone di Electron), dengan 2.000 pasien dan 10.000 pemeriksaan sintetis.
- Data uji ada di folder sementara yang dihapus setelah selesai.
- Setiap aksi diukur 5 kali setelah satu pemanasan, lalu diambil mediannya. Pengukuran dilakukan pada CPU normal dan CPU diperlambat 4× (meniru PC klinik yang lebih lemah).
- "Siap" berarti dialog tampil dan kolom Nama dapat diisi.
- Biaya jaringan, skrip, style, layout, dan query database dicatat per aksi lewat CDP dan `pg_stat_statements`.
- Prototipe T-5 dibangun di worktree terpisah dengan `node_modules` berupa hardlink, sehingga tidak ada berkas proyek yang berubah. Isinya:
  - **B:** parameter URL `/pasien?baru=1` di halaman yang sama.
  - **C:** modal berbasis state React.
  - **D:** Intercepting Route + Parallel Route (`pasien/layout.tsx`, `@modal/default.tsx`, `@modal/[...catchAll]`, `@modal/(.)baru`).
- T-6 diselidiki dengan merekam `history.pushState/replaceState/back/go`, event Navigation API, dan log konsol Chromium selama 300–1.800 navigasi cepat. Pengukuran dilakukan tanpa Playwright agar alat uji tidak memengaruhi hasil.

Varians pada CPU 4× cukup besar: varian A terukur 646 ms dan 874 ms pada dua pengujian terpisah. Karena itu angka CPU normal lebih dapat diandalkan untuk membandingkan varian.

## 2. T-5: "Tambah pasien" dan "Ubah data"

### 2.1 Cara kerja saat ini

- Tombol "Tambah pasien" adalah tautan ke `/pasien/baru`.
- Halaman itu merender ulang `HalamanDaftarPasien` dengan `sp={}`, lalu menampilkan `DialogFormPasien` di atasnya.
- Batal, Tutup, dan Escape memanggil `router.push(tutupKe)`, sehingga terjadi satu navigasi lagi kembali ke `/pasien`.
- Pola yang sama dipakai "Ubah data" (`/pasien/[id]/ubah`, yang merender ulang seluruh detail pasien).
- Pemeriksaan semua dialog lain menunjukkan pola rute-sebagai-modal hanya ada di dua tempat itu. Dialog lain memakai state React: Data Master, pembayaran, pengesahan, consent, odontogram, ekspor, dan Pengaturan. Yang diukur sebagai pembanding adalah dialog Data Master, yang terbuka dalam 40–45 ms.

### 2.2 Perbandingan kecepatan

| Aksi | A. Saat ini | B. Parameter URL | C. State React | D. Intercepting |
|---|---|---|---|---|
| Buka dari Data Pasien (CPU normal) | 141 ms | 128 ms | **94 ms** | 116 ms |
| Batal kembali ke daftar (CPU normal) | 78–81 ms | 70 ms | **39 ms** | 44 ms |
| Buka (CPU 4×) | 646–874 ms | 585 ms | **439 ms** | 671 ms |
| Batal (CPU 4×) | 427–484 ms | 404 ms | **145 ms** | 275 ms |
| Request server saat buka | 1 RSC (32 KB), 7 query | 1 RSC (32 KB), 9 query | tidak ada | 1 RSC (2 KB), 3 query |
| Buka daftar Data Pasien dari menu | 80 ms, 5 query | 86 ms | 81 ms, 7 query | 95 ms |

Sebagai pembanding, dialog "Tambah tindakan" di Data Master (state React, formulir kecil) terbuka dalam 41–45 ms.

Catatan untuk C: data formulir (jenis pasien, format nomor RM) dimuat bersama daftar. Ini menambah 2 query kecil (±0,3 ms) setiap kali daftar dibuka.

### 2.3 Dari mana biaya 141 ms berasal

- Pada C tidak ada navigasi sama sekali, tetapi membuka dialog tetap 94 ms, dua kali dialog Data Master. Jadi **±90 ms adalah biaya merender formulir pasien itu sendiri**. Perpindahan rute dan render ulang daftar hanya menambah ±45 ms saat buka dan ±40 ms saat tutup.
- Formulirnya berisi 176 elemen, 33 kontrol isian, 4 combobox, dan 6 radio. Profil CPU (rata-rata 10 kali buka) menunjukkan ±60 ms skrip per buka tanpa satu titik panas dominan.
- Biaya terbesar berupa layout paksa dan pembacaan gaya oleh komponen Radix (`useSize`, `Presence`) saat dialog pertama kali dipasang. Ini biaya layout normal dari formulir sebesar itu, bukan kode yang boros.

Dengan demikian, laporan sebelumnya (FINAL_OPTIMIZATION_REPORT.md, T-5) terlalu menyederhanakan dengan menyebut akar penyebabnya struktur rute. **Varian routing mana pun tidak akan membuat formulir pasien secepat dialog kecil.**

### 2.4 Perbandingan perilaku (diuji pada build)

| Perilaku | A. Saat ini | B. Parameter URL | C. State React | D. Intercepting |
|---|---|---|---|---|
| Filter dan pencarian di belakang dialog | **Hilang** (daftar tanpa filter, kotak cari kosong) | Tetap | Tetap | Tetap |
| Halaman setelah Batal | `/pasien`, **filter hilang** | Kembali ke daftar terfilter | Daftar terfilter (tidak pernah pindah) | Kembali ke daftar terfilter |
| Entri riwayat per buka+Batal | 2 | 1 | 0 | 1 |
| Back setelah Batal | **Membuka dialog lagi** | Daftar | Halaman sebelumnya | Halaman sebelumnya |
| Muat ulang saat dialog terbuka | Dialog terbuka lagi, isian hilang | Dialog terbuka lagi dengan filter, isian hilang | Dialog tertutup, isian hilang | Halaman penuh `/pasien/baru` (sama dengan A) |
| Dibuka dari Dashboard | Rute penuh | Rute penuh (tetap `/pasien/baru`) | Rute penuh (tetap `/pasien/baru`) | **Tidak diintersep**, sama dengan A |
| Tombol Simpan | Ke detail pasien baru | Sama | Sama | Sama |
| Konfirmasi perubahan belum disimpan (Batal, Tutup, Escape, klik menu, tutup aplikasi) | Ada | Ada (komponen sama) | Ada | Ada |
| Autentikasi | Layout `(app)` dan server action | Sama | Sama; data form ikut halaman daftar yang sudah terautentikasi | Sama; slot `@modal` di bawah layout `(app)` |

Pada keempat varian, Back saat isian sudah diketik menutup dialog tanpa konfirmasi. Namun aplikasi tidak menyediakan Back: menu hanya berisi Muat ulang, dan tidak ada tombol Kembali yang memanggil `router.back`. Masalah ini praktis tidak terjangkau pengguna. Tombol samping mouse belum diuji dengan mouse fisik; Electron tidak memetakannya ke Back secara bawaan.

### 2.5 Evaluasi tiap pilihan

**A. Pertahankan rute saat ini.**
- Kelebihan: tanpa risiko; seluruh E2E tetap berlaku.
- Kekurangan: filter dan pencarian hilang. Ini masalah UX nyata saat dokter mencari pasien, tidak menemukannya, lalu menambah pasien baru: setelah Batal, pencariannya hilang.
- Kecepatan tetap 141 ms.

**A+. Rute tetap, filter dibawa.**
- Isinya: `/pasien/baru` meneruskan `q`, `status`, dan `setelah` ke daftar di belakang dialog dan ke `tutupKe`.
- Perubahan kecil (±10 baris, satu halaman dan tautan tombol), tanpa perubahan routing.
- Memperbaiki hilangnya filter, tetapi tidak mempercepat apa pun dan Back setelah Batal masih membuka dialog lagi.
- Risiko sangat rendah.

**B. Parameter URL `?baru=1`.**
- Filter terjaga dan riwayat rapi.
- Kecepatan hampir sama dengan A (128 ms), karena setiap buka dan tutup tetap mengambil ulang halaman dari server.
- Menambah logika parameter ke halaman daftar. Rute `/pasien/baru` tetap dibutuhkan untuk Dashboard dan Rekam Medis, jadi ada dua cara membuka dialog yang sama.
- Manfaat kecil untuk kompleksitasnya.

**C. Modal berbasis state React (direkomendasikan bila T-5 dikerjakan).**
- Kecepatan: tercepat. Buka 141→94 ms, tutup 78→39 ms; pada CPU 4× 646–874→439 ms dan 427–484→145 ms. Tanpa request server saat buka dan tutup.
- Filter, pencarian, posisi gulir, dan halaman daftar terjaga karena tidak ada navigasi.
- Konsistensi: pola yang sama dengan semua dialog lain di aplikasi, sehingga mudah dipelihara.
- Cakupan perubahan:
  - tombol di `halaman-daftar.tsx` diganti komponen klien kecil;
  - `DialogFormPasien` diberi properti opsional `onTutup`;
  - data formulir dimuat bersama daftar (2 query kecil).
- Tidak berubah: rute `/pasien/baru`, server action, validasi, konfirmasi perubahan, alur Simpan, serta semua pintu masuk lain (Dashboard, Rekam Medis › Pasien baru, URL langsung, E2E yang membuka `/pasien/baru`).
- Kekurangan: muat ulang menutup dialog. Isian tetap hilang seperti pada varian lain, jadi tidak ada kerugian tambahan.
- Risiko regresi rendah. Satu skenario E2E baru diperlukan untuk tombol di daftar.

**D. Intercepting Route + Parallel Routes (tidak direkomendasikan).**
- Lebih lambat dari C (116 ms, dan 671 ms pada CPU 4×), karena tetap ada request server.
- Menambah empat berkas dengan aturan routing yang tidak terlihat dari kodenya:
  - slot `@modal` membutuhkan `default.tsx`;
  - `[...catchAll]` wajib ada agar modal tertutup saat pindah halaman;
  - penutupan dengan `router.back()`;
  - perbedaan perilaku antara navigasi lunak dan muat ulang.
- Hanya mengintersep navigasi dari dalam `/pasien`. Dari Dashboard tetap rute penuh, sehingga perilakunya berbeda tergantung asal klik.
- Muat ulang menampilkan versi halaman penuh dengan filter hilang, sama seperti A.
- Paling sulit dipelihara dan paling berisiko untuk tahap finalisasi.

**Alternatif lain yang ditimbang:**
- **Melonggarkan formulir agar lebih ringan:** profil tidak menunjukkan titik panas tunggal. Mengubah komponen formulir berisiko pada validasi dan aksesibilitas, untuk keuntungan kecil. Tidak disarankan sekarang.
- **Prefetch atau cache halaman:** tautan sudah di-prefetch. Waktu server hanya ±20 ms; biayanya ada di render klien, bukan jaringan.
- **"Ubah data" di detail pasien:** pola dan angkanya sama (144 ms buka, 74–79 ms tutup). Bila C disetujui, cara yang sama bisa diterapkan di sana dengan 1 query tambahan untuk daftar jenis pasien. Sebaiknya dikerjakan terpisah setelah C untuk daftar terbukti stabil.

### 2.6 Rekomendasi T-5

Untuk rilis yang sedang difinalisasi, pilih salah satu:

1. **C untuk tombol "Tambah pasien" di halaman Data Pasien saja** (disarankan).
   - Hasil: lebih cepat ±45 ms saat buka dan ±40 ms saat tutup (±200–300 ms pada PC lambat), dan filter tidak lagi hilang.
   - Tidak ada perubahan routing; rute dan pintu masuk lain tetap.
   - Butuh build ulang, regression test penuh, dan satu skenario E2E baru.
2. **A+ saja** bila belum ingin mengubah perilaku dialog. Ini hanya membawa filter ke `/pasien/baru`, tanpa peningkatan kecepatan. Risikonya paling kecil.

Intercepting Route (D) dan parameter URL (B) tidak disarankan: lebih rumit dari C, dengan hasil lebih lambat.

## 3. T-6: URL tertinggal saat navigasi sangat cepat

### 3.1 Gejala

Klik menu dikirim segera setelah judul halaman tampil (rata-rata satu navigasi per 17 ms). Pada 3–9 dari 900–1.800 klik:
- isi halaman dan menu aktif sudah berganti;
- `location.pathname` tetap di halaman sebelumnya sampai ±10,6 detik kemudian, saat klik ulang berhasil.

Dengan jeda 150 ms antarklik, kejadiannya 0 dari 900.

### 3.2 Bukti

1. Router Next memanggil `history.pushState` untuk tujuan yang benar pada setiap navigasi, termasuk navigasi yang gagal. Hanya ada satu panggilan per navigasi dan tidak ada `replaceState`, `back`, atau `go` susulan.
2. Pada navigasi yang gagal, Navigation API **tidak** mengeluarkan event `navigate` maupun `currententrychange` setelah `pushState` itu. Artinya browser menolak perubahan URL secara diam-diam.
3. Log konsol Chromium mencatat: *"Throttling navigation to prevent the browser from hanging. See https://crbug.com/1038223. Command line switch --disable-ipc-flooding-protection can be used to bypass the protection"*.
4. Jeda ±10,6 detik sesuai dengan jendela 10 detik proteksi tersebut. Chromium membatasi perubahan riwayat ±200 kali per 10 detik.
5. Source aplikasi tidak memanggil History API secara langsung: tidak ada `pushState`, `replaceState`, `back`, atau `go`. Router Next tidak membuat panggilan berlebih (1 per navigasi).

### 3.3 Kesimpulan dan rekomendasi T-6

- Ini proteksi keamanan Chromium terhadap halaman yang membanjiri riwayat, bukan bug BrinaDental maupun Next.js.
- Batas itu baru tercapai pada lebih dari ±20 perpindahan halaman per detik selama beberapa detik. Pengetikan di kotak pencarian dibatasi debounce 300 ms (paling banyak ±3 perubahan URL per detik), jadi juga tidak mendekati batas.
- Perbaikan T-5 dengan cara apa pun tidak berhubungan dengan T-6.
- **Rekomendasi: tidak ada perubahan kode.**
- Jangan menambahkan `--disable-ipc-flooding-protection`: itu mematikan proteksi stabilitas Chromium demi skenario yang tidak terjadi pada pengguna.
- Bagian T-6 di FINAL_OPTIMIZATION_REPORT.md, yang menduga penyebabnya router Next, perlu dikoreksi dengan temuan ini.

### 3.4 Temuan tambahan: Muat ulang tanpa konfirmasi

- Electron memakai menu bawaan (tersembunyi; `autoHideMenuBar`), yang berisi **Reload (Ctrl+R)** dan **Force Reload (Ctrl+Shift+R)**.
- Penjaga perubahan saat ini hanya bekerja pada klik tautan, pintasan aplikasi, dan menutup jendela. Muat ulang membuang isian formulir pasien, consent, atau pembayaran yang belum disimpan tanpa konfirmasi. Workspace rekam medis lebih aman berkat autosave draf.
- Muat ulang tidak bisa dicegah oleh varian T-5 mana pun.
- Opsi perbaikan (perlu persetujuan, terpisah dari T-5):
  - mengganti menu bawaan dengan menu tanpa Reload untuk build produksi; atau
  - menahan muat ulang ketika ada perubahan, memakai status `dirty` yang sudah ada.
- Keduanya hanya menyentuh `electron/main.ts`.

## 4. Yang belum diuji

- Prototipe C dan D hanya diukur untuk "Tambah pasien" dari halaman Data Pasien. "Ubah data" diukur hanya pada versi saat ini.
- Perilaku tombol samping mouse (Back/Forward) belum diuji dengan perangkat fisik.
- Semua angka berasal dari laptop pengembang (RTX 4060) dengan simulasi CPU 4×, bukan PC klinik.
- Prototipe tidak melewati regression test penuh, karena hanya dipakai untuk pengukuran dan dihapus setelahnya.

## 5. Implementasi opsi C (disetujui)

Perubahan:
- Tombol "Tambah pasien" di halaman Data Pasien, di kepala halaman maupun di tampilan daftar kosong, kini membuka `DialogFormPasien` dari state React.
- Data awal formulir dimuat bersama daftar lewat `propsFormPasienBaru`. Rute `/pasien/baru` memakai fungsi yang sama, jadi isian awal keduanya identik.
- Rute `/pasien/baru`, server action, validasi, konfirmasi perubahan, dan alur Simpan tidak berubah.

Dua masalah tertangkap E2E selama implementasi dan sudah diperbaiki:
1. **Fokus keyboard tidak kembali ke tombol** setelah dialog ditutup, karena dialog tidak memakai `DialogTrigger`. Kini fokus dikembalikan secara eksplisit.
2. **Judul popup `/pasien/baru` sempat kosong.** Konstanta judul diekspor dari modul `"use client"` lalu dipakai komponen server. Konstanta dipindahkan ke modul biasa (`judul-form.ts`).

Skenario E2E baru "Tambah pasien dari daftar membuka popup tanpa berpindah halaman (T-5)" memeriksa:
- URL, pencarian, dan isi daftar tidak berubah;
- isian awal kosong;
- Escape menutup dialog dan fokus kembali ke tombol;
- Batal dengan isian meminta konfirmasi, dan isian bertahan bila dokter memilih tetap;
- validasi tampil di dalam popup tanpa menghapus isian;
- menu samping terkunci dan Ctrl+K tidak berpindah halaman;
- isian lama tidak terbawa saat dialog dibuka lagi;
- tidak ada pasien tersimpan saat dibatalkan.

Hasil verifikasi pada kode akhir:

| Uji | Hasil |
|---|---|
| tsc, lint, format | Lulus |
| `npm test` | 389/389 |
| `npm run test:e2e` | 87 skenario lulus (termasuk skenario baru) |
| `npm run test:e2e:offline` | 86 skenario lulus |
| `npm run test:kinerja` (10.000 pasien) | Semua memenuhi target; daftar pasien median 181 ms |
| `npm run test:pkg` (build terpasang dibangun ulang) | Lulus |

Pengukuran sesudah (dua kali, median, 2.000 pasien):

| Aksi | Sebelum | Sesudah |
|---|---|---|
| Buka dari daftar terfilter, CPU normal | 141 ms | 100–103 ms |
| Batal, CPU normal | 78–81 ms | 39 ms |
| Buka, CPU 4× | 646–874 ms | 438–559 ms |
| Batal, CPU 4× | 427–484 ms | 148–198 ms |
| Buka daftar Data Pasien dari menu, CPU normal | 80 ms, 5 query | 84 ms, 7 query (dalam batas variasi) |

Perilaku sesudah:
- URL dan pencarian tetap saat dialog terbuka dan setelah Batal.
- Tidak ada entri riwayat tambahan.
- Muat ulang menutup dialog. Isian hilang, sama seperti sebelumnya (§3.4).

Installer dan auto-update belum diuji untuk perubahan ini. Keduanya diverifikasi CI saat rilis berikutnya.
