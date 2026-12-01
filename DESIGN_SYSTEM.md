# BrinaDental ERM — Design System

> Dental Records, Simplified.

| Identitas | Ketentuan |
|---|---|
| Produk | BrinaDental ERM |
| Platform | Aplikasi desktop Windows (Electron) |
| Target | Dokter gigi praktik mandiri; satu akun dokter per instalasi |
| Bahasa UI | Bahasa Indonesia |
| Arah visual | Premium Modern Dental Desktop, desktop-first, local-first |
| Tema | Light (default), Dark, Ikuti Sistem |
| Acuan kebutuhan | `PRD.md` |

## 1. Filosofi desain

BrinaDental ERM adalah ruang kerja klinis digital yang membantu dokter gigi menyelesaikan pemeriksaan dengan cepat, nyaman, dan terstruktur. Antarmuka harus memiliki kualitas visual software desktop modern, tanpa terlihat seperti template admin web generik, aplikasi Windows lama, atau landing page pemasaran.

Inspirasi utama adalah screenshot dialog pembaruan Sokudo yang diberikan: permukaan gelap solid, satu panel terpusat, batas tipis, radius halus, hierarki judul dan deskripsi, informasi versi dalam panel kecil, progress bar sederhana, dan dua aksi dengan prioritas yang jelas. Terapkan prinsip tersebut pada login, dialog dan pengaturan, bukan menyalin merek, logo, warna biru, atau kebijakan pemblokiran update milik Sokudo. Linear menjadi arah estetika untuk navigasi dan kerapian workspace; Raycast menjadi arah estetika untuk kepadatan informasi dan dialog yang ringkas. Kedua nama terakhir adalah inspirasi konseptual, bukan spesifikasi yang disalin dari produk mereka.

**Pembaruan arah visual (November 2026).** Empat referensi dashboard kesehatan dan produktivitas modern (HealthPulse, MintDen, Kintsugi, Cloud Dock) dirangkum menjadi bahasa visual BrinaDental, bukan disalin: kanvas netral bernuansa mint dengan kartu putih/charcoal berradius besar yang mengambang tanpa shadow (HealthPulse, Kintsugi); sidebar berlabel yang tenang di atas kanvas, bukan panel terpisah (Kintsugi); sapaan personal dan kartu utama dengan objek 3D gigi berkualitas sebagai titik fokus (MintDen, HealthPulse); hierarki judul besar dan status aktif yang tegas (Cloud Dock). Warna ungu/biru, foto stok, maskot kartun, dan kartu promosi dari referensi tidak diambil.

### Prinsip utama

1. **Doctor-first:** informasi klinis penting dan aksi pemeriksaan harus lebih menonjol daripada dekorasi.
2. **Desktop-first:** manfaatkan layar lebar, navigasi keyboard dan mouse, serta jendela mandiri tanpa browser chrome.
3. **Quiet interface:** whitespace proporsional, garis pemisah seperlunya; kedalaman berasal dari material kaca (tepi putih bergradasi dan sorot dalam), **tanpa box shadow**.
4. **Compact, not cramped:** kepadatan informasi yang efisien tanpa memperkecil teks secara ekstrem.
5. **Predictable:** posisi aksi, label, ikon, status, dan perilaku komponen konsisten di seluruh halaman.
6. **Clinical clarity:** identitas pasien, alergi, status catatan dan konteks kunjungan selalu dapat ditemukan.
7. **Honest feedback:** indikator simpan, koneksi, backup dan update berasal dari hasil nyata, bukan animasi sukses palsu.
8. **Privacy by design:** informasi sensitif tidak muncul di notifikasi sistem, layar terkunci, judul jendela, atau pesan error teknis.

### Identitas kesehatan gigi

Gunakan pendekatan Modern Dental Desktop: permukaan putih bersih atau charcoal netral, aksen Dental Teal, Soft Mint sebagai warna pilihan/permukaan aksen, logo gigi minimalis, serta odontogram sebagai identitas klinis utama. Karakter kesehatan gigi berasal dari kombinasi warna, ikon, istilah dan alur kerja klinis, bukan dekorasi atau dominasi warna hijau. Sidebar tetap netral; aksen dipakai pada aksi utama, pilihan aktif, fokus, grafik dan identitas produk. Jangan mewarnai seluruh panel atau header dengan teal.

### Larangan visual

- Glassmorphism hanya selektif (sidebar, header, status bar, dialog, popover, kartu login, kartu Aktivitas klinis) di atas latar dengan wash teal/aqua yang sangat lembut. Tidak memakai gradient pada tombol/teks/kartu data, efek glow, neumorphism, shadow tebal bertumpuk, atau dekorasi medis besar. Kartu data memakai kaca beku dengan opasitas cukup (60–72%) agar tetap terbaca; tidak ada box shadow di seluruh aplikasi (kecuali halo fokus input sebagai indikator aksesibilitas).
- Tidak membungkus setiap kelompok label dalam card. Gunakan section, divider dan jarak; panel hanya ketika ada batas fungsi yang nyata.
- Tidak menggunakan ilustrasi dokter, foto stok, maskot/kartun, emoji, kartu promosi, sidebar gelap yang berat pada tema terang, atau banyak warna aksen.
- Satu-satunya ilustrasi besar adalah render 3D gigi pada kartu sapaan Dashboard (lihat §8.2 dan §8.8). Ilustrasi tidak dipakai di login, formulir klinis, atau sebagai dekorasi tambahan.
- Tidak menjadikan semua tombol primary; satu aksi utama per konteks.
- Tidak meniru browser address bar, hamburger mobile sebagai navigasi utama, atau halaman panjang dengan seluruh aplikasi ikut bergulir.
- Tidak menampilkan statistik, data pasien, tarif, atau status klinis dummy pada instalasi produksi.

## 2. Branding dan identitas

- Nama pada login, title bar, pengaturan, installer dan updater: **BrinaDental ERM**.
- Wordmark yang ditampilkan: `BrinaDental` dengan `ERM` sebagai penanda produk; jangan mengganti branding menjadi EMR atau RME.
- Tagline: `Dental Records, Simplified.` Digunakan pada login/setup dan Tentang Aplikasi; tidak diulang di semua halaman.
- Arah logo: simbol gigi minimalis dengan garis bersih dan bentuk yang mudah dikenali, boleh memiliki detail lengkung halus. Ikon aplikasi dapat memakai latar Dental Teal solid dengan simbol putih pada Light dan simbol charcoal gelap pada Dark; varian monokrom untuk ukuran kecil. Wordmark tetap dominan netral dengan aksen pada ERM bila sesuai. Logo final merupakan aset yang perlu ditetapkan; jangan memakai logo klinik sebagai logo aplikasi.
- Aset ikon aplikasi: siapkan SVG sumber dan ICO Windows dengan ukuran 16, 32, 48 dan 256 px; tampil konsisten pada taskbar, shortcut, installer dan title bar.
- Logo praktik opsional merupakan identitas dokter, terpisah dari merek produk. Nama dokter berasal dari profil instalasi. `drg. Sabrina Talitha Aisyah` hanya contoh klien pertama, tidak ditanam permanen dalam UI.
- Avatar default gunakan inisial, bukan foto stok orang. Foto atau logo pribadi hanya jika dokter memilih sendiri.

## 3. Color system

Palet menggabungkan Clean Medical White pada Light Mode dan Premium Charcoal pada Dark Mode, dengan Dental Teal sebagai aksen serta Soft Mint/Deep Mint untuk pilihan aktif. Permukaan tetap dominan netral, bukan dashboard berwarna hijau. Nilai di bawah menjadi acuan semantic tokens lintas halaman; tidak boleh setiap halaman membuat palet sendiri. Semua warna adalah solid. Tema gelap bukan sekadar invert warna.

### 3.1 Token warna dasar

| Token | Light | Dark | Kegunaan |
|---|---|---|---|
| `background` | #E2ECED | #091012 | Latar aplikasi dengan wash radial teal/aqua lembut |
| `glass` / `glass-strong` | rgba(255,255,255,.70/.86) | rgba(15,24,26,.68/.86) | Sidebar, header, status bar / dialog, popover, kartu login; blur 20–24 px |
| `surface` | #FFFFFF | #111A1C | Kartu, panel, form, tabel, dialog |
| `surface-subtle` | #F5F8F8 | #1C2223 | Kelompok data, header tabel, field read-only |
| `surface-hover` | #ECF2F1 | #232A2B | Hover |
| `surface-selected` | #E2F1EF | #1B3533 | Soft Mint / Deep Mint; navigasi terpilih, kartu sapaan Dashboard |
| `foreground` | #172526 | #F0F5F5 | Teks utama |
| `muted-foreground` | #536568 | #A0ADAE | Teks sekunder, placeholder |
| `border` | #E3EAEA | #263031 | Garis rambut kartu dan divider; bukan bingkai tebal |
| `control-border` | #7E8E8F | #7C898A | Batas field saat diperlukan untuk identifikasi |
| `primary` | #087E80 | #65D6CC | Dental Teal; aksen, link, pilihan aktif |
| `primary-text` | #08696B | #65D6CC | Teks aksen kecil pada permukaan netral atau mint |
| `primary-fill` | #087E80 | #65D6CC | Latar tombol utama |
| `primary-on` | #FFFFFF | #102E2C | Teks tombol utama |
| `primary-hover` | #066B6D | #83E4DC | Hover tombol utama |
| `focus-ring` | #087E80 | #65D6CC | Fokus keyboard |
| `overlay` | rgba(12,14,15,0.36) | rgba(0,0,0,0.65) | Latar modal |

### 3.2 Token status semantik

| Status | Light text/icon | Light background | Dark text/icon | Dark background |
|---|---|---|---|---|
| Success | #166534 | #EAF6EE | #86EFAC | #163423 |
| Warning | #92400E | #FFF4DE | #FCD34D | #3B2D16 |
| Danger | #B91C1C | #FDECEC | #FCA5A5 | #3C2024 |
| Info | #1D4ED8 | #EAF1FF | #93C5FD | #1D2D49 |
| Neutral | #536568 | #F0F4F4 | #A0ADAE | #242829 |

Gunakan `primary-text` untuk label kecil beraksen, terutama di atas Soft Mint; jangan menggunakan warna aksen dekoratif sebagai pengganti token teks yang kontras. Warna status digunakan hemat, misalnya peringatan alergi, kegagalan simpan, backup dan integrasi. Status biasa tidak harus berupa badge berwarna; gunakan teks kecil dan ikon jika cukup. Warna tidak boleh menjadi satu-satunya pembeda kondisi gigi, status pemeriksaan, atau hasil tindakan. Gunakan simbol, label dan legenda.

Target aksesibilitas visual: WCAG 2.2 AA untuk kriteria yang relevan pada desktop (kontras teks biasa minimal 4,5:1; teks besar dan batas kontrol/indikator bermakna minimal 3:1 sesuai kriteria yang berlaku). Uji pasangan warna nyata termasuk hover, focus, selected dan dark mode. Border dekoratif boleh lebih samar; batas input dan fokus yang diperlukan harus tetap terlihat. Disabled bukan alasan untuk menyembunyikan informasi penting.

### 3.3 Implementasi tema

Gunakan satu kumpulan semantic tokens lintas Tailwind CSS, shadcn/ui, SVG odontogram dan dialog Electron. Tema Light adalah default untuk ruang klinis. Pengguna dapat memilih Dark atau Ikuti Sistem pada Pengaturan. Simpan preferensi lokal per instalasi. Jika tema sistem tidak tersedia, gunakan Light. Font dan aset harus dikemas lokal, bukan CDN. Pastikan title bar, splash, login, dialog update, chart dan native dialog yang dapat dikustomisasi tidak menciptakan kilatan putih/hitam saat perubahan tema. Native dialog yang mengikuti Windows dapat berbeda secara visual; tetap pertahankan fungsi dan keterbacaan.

## 4. Typography

**Font utama: Plus Jakarta Sans** (variabel 200–800, SIL OFL 1.1, karya Tokotype Indonesia), dibundel lokal di `public/fonts` dengan Inter sebagai cadangan. Judul memakai berat 600 dengan tracking rapat (−0.02 s.d. −0.03em); label grup sidebar 11 px huruf kapital dengan tracking lebar; angka KPI tabular. `word-spacing` sedikit dilebarkan agar teks Indonesia tetap lega.

Gunakan **Inter** sebagai font utama; Geist dapat menjadi alternatif hanya jika dipilih konsisten untuk seluruh aplikasi. Fallback: Segoe UI, system-ui, sans-serif. Distribusikan aset font berlisensi secara lokal; tidak membutuhkan internet. Gunakan angka tabular untuk nomor, tarif, statistik dan progress; monospaced hanya untuk versi aplikasi atau kode jika membantu.

| Token | Ukuran / line-height | Weight | Penggunaan |
|---|---|---|---|
| Display | 28 / 36 px | 600 | Welcome/setup, jarang |
| Page title | 24 / 32 px | 600 | Judul halaman |
| Section title | 18 / 26 px | 600 | Judul kelompok utama |
| Panel title | 16 / 24 px | 600 | Judul dialog/section ringkas |
| Body | 14 / 21 px | 400 | Konten, label medis, field |
| Body emphasis | 14 / 21 px | 500–600 | Tombol, label penting |
| Table | 13 / 20 px | 400–500 | Isi tabel compact |
| Caption | 12 / 18 px | 400–500 | Metadata dan helper |
| KPI | 28 / 36 px | 600 | Angka dashboard |

Hindari teks inti 10–11 px, judul kapital semua, font berat pada semua label, dan letter spacing berlebihan. Teks medis panjang tetap dapat dipilih dan dibaca seluruhnya; jangan memotong diagnosis atau alergi tanpa akses detail. Nomor RM/NIK diperlakukan sebagai string, bukan angka yang diberi separator ribuan. Rupiah memakai format Indonesia, misalnya Rp150.000. Tanggal klinis ditampilkan `29 November 2026` atau `29 Nov 2026`; waktu `09.30 WIB` sesuai zona praktik. Umur dihitung pada tanggal kunjungan sesuai PRD, tidak disimpulkan dari data contoh.

## 5. Spacing, ukuran, radius, dan ikon

Skala spacing berbasis 4 px: 4, 8, 12, 16, 20, 24, 32, 40, 48. Gunakan 4–8 untuk ikon/label, 12–16 untuk field, 20–24 untuk section, 24–32 untuk halaman. Jangan membuat margin acak.

| Komponen | Target ukuran |
|---|---|
| Title bar | 40 px, menyatu dengan kanvas (tanpa garis bawah) |
| Sidebar terbuka / ringkas | 240 / 72 px, putih dengan logo; item aktif pill Dental Teal solid |
| Item navigasi | 44 px tinggi, pill, ikon 18 px |
| Page header | Judul 26/34 px semibold dengan tracking rapat; deskripsi 14 px |
| Padding halaman | 24 px; 16 px pada viewport sempit |
| Status bar | 28–32 px |
| Button normal | 40 px; compact 34 px; besar 44 px |
| Input / select | 40 px; textarea sesuai konten |
| Table row | 48 px default; 40 px compact jika tetap terbaca |
| Table header | 40 px, latar `surface-subtle` |
| Field/modal/panel aplikasi radius | 12 / 20 / 26 px; tombol pill |
| Panel/kartu radius | 18 px; chip ikon 12 px |
| Border | 1 px jika diperlukan |
| Dialog update | Lebar target 440–480 px; padding 24–32 px |
| Dialog form kompleks | 560–720 px, atau workspace penuh untuk pemeriksaan |

Ikon memakai Lucide React secara konsisten, outline 1.5–2 px, 16–20 px untuk navigasi dan aksi, 24–32 px untuk dialog. Ikon aplikasi dan ilustrasi odontogram bukan ikon Lucide generik. Ikon-only wajib memiliki accessible name dan tooltip; aksi utama menggunakan label. Tombol window controls menggunakan area klik sesuai perilaku Windows. Jangan mencampur banyak keluarga ikon atau memakai emoji sebagai ikon menu klinis.

## 6. Desktop application shell

Aplikasi terbuka sebagai window Electron tersendiri, bukan browser eksternal. Custom title bar harus mempertahankan minimize, maximize/restore, close, area drag, double-click maximize, keyboard dan window snapping yang didukung Windows. Gunakan integrasi native jika custom chrome mengurangi kompatibilitas atau aksesibilitas. Jangan menggambar tombol window palsu atau membiarkan drag region menelan klik.

```
┌─────────────────────────────────────────────────────────────────────────┐
│ ◇ BrinaDental ERM                                     ─   □   ×        │
├──────────────────┬──────────────────────────────────────────────────────┤
│ BrinaDental ERM  │ Judul halaman                 [Aksi utama]          │
│                  ├──────────────────────────────────────────────────────┤
│ Dashboard        │                                                      │
│ Data Pasien      │              Workspace utama                        │
│ Rekam Medis      │              Scroll independen                      │
│ Riwayat          │                                                      │
│                  │                                                      │
│ Data Master      │                                                      │
│ Pengaturan       │                                                      │
│                  │                                                      │
│ [Inisial] Dokter │                                                      │
├──────────────────┴──────────────────────────────────────────────────────┤
│ ● Database terhubung    Internet: Offline             v1.0.0            │
└─────────────────────────────────────────────────────────────────────────┘
```

Layout penuh jendela tanpa celah: sidebar glass setinggi jendela di kiri (logo di area drag teratas, label grup huruf kapital kecil, item aktif pill Dental Teal solid), header glass 64 px di atas konten yang sekaligus menjadi area drag jendela dan menyisakan ruang tombol jendela Windows, berisi kolom pencarian pill (Ctrl+K) dan chip profil; status bar glass tipis di bawah kolom konten. Latar aplikasi `background` dengan wash radial teal/aqua sangat lembut agar glass memiliki kedalaman. Kartu konten berupa kaca beku (`--card`, blur 18 px) berradius 20 px dengan tepi putih bergradasi (terang di kiri atas dan kanan bawah) serta sorot dalam 1 px; tidak ada box shadow. Latar Light diberi wash teal/aqua yang lebih pekat (#E2ECED) agar tepi kaca putih terlihat. Tombol pill; field radius 12 px dengan halo fokus teal; tab berupa segmented pill glass dengan tab aktif teal solid; dialog/popover/select glass-strong. Judul halaman 32 px.

### 6.1 Navigasi

Enam menu mengikuti PRD secara persis: Dashboard, Data Pasien, Rekam Medis, Riwayat Pemeriksaan, Data Master, Pengaturan. Kelompok atas untuk aktivitas; kelompok bawah untuk konfigurasi. Semua label tampil ketika sidebar terbuka. Mode ringkas menampilkan ikon dan tooltip, tidak mengubah menu. Gunakan Soft Mint/Deep Mint untuk item aktif, teks `primary-text` dan weight 500, bukan kotak solid besar atau sidebar teal penuh. Breadcrumb pendek hanya ketika ada hierarki, misalnya `Rekam Medis / Detail Pemeriksaan`; hindari mengulang judul yang sama di tiga lokasi.

Profil dokter di bawah sidebar menyediakan akses profil dan keluar/kunci sesi; tidak ada role switcher, pemilih organisasi, undangan anggota, atau multi-akun. Status bar ringan menampilkan kesehatan database lokal, koneksi internet dan versi. Koneksi offline biasa memakai status netral karena fungsi lokal tetap tersedia. Kegagalan database adalah kondisi berbeda yang memerlukan aksi pemulihan. Notifikasi update dapat muncul sebagai titik/label pada Pengaturan atau banner ringkas; bukan pop-up terus-menerus.

### 6.2 Ukuran layar dan resizing

Target PRD: layar 1366×768 dan rekomendasi 1920×1080. Uji area client nyata setelah taskbar, title bar dan DPI scaling Windows (100%, 125%, 150%, serta skala lebih tinggi bila diperlukan). Jangan menyamakan resolusi fisik dengan lebar CSS; pada 1366×768 dengan skala 150%, ruang logis jauh lebih kecil.

- Lebar workspace cukup: dua kolom bila membantu; jangan memaksa tiga panel.
- Lebar logis sekitar 1200 px ke bawah: sidebar dapat diciutkan; panel pendukung dibuat collapsible.
- Lebar logis sekitar 960 px ke bawah: form menjadi satu kolom bila diperlukan, panel detail odontogram turun ke bawah/menjadi drawer, aksi tetap dapat dijangkau.
- Minimum window tentatif sekitar 900×560 logical px bila work area mendukung; turunkan secara adaptif jika layar lebih kecil. Validasi dengan perangkat klien, jangan memaksa minimum yang melampaui work area.
- Gunakan scroll pada workspace, tabel atau diagram bila diperlukan, bukan pada title bar. Tidak ada horizontal scroll global. Scroll horizontal lokal tabel/diagram diperbolehkan dengan petunjuk dan kolom penting tetap dapat diakses.
- Ingat ukuran, posisi dan tema jendela secara lokal. Jika monitor berubah, pastikan window kembali ke area layar terlihat. Jangan mengingat data pasien sensitif dalam title bar atau thumbnail khusus.

## 7. Component system

Komponen menggunakan shadcn/ui yang dikustomisasi, bukan default template tanpa penyesuaian. Semua state harus didesain dan dapat diuji.

| Komponen | Standar |
|---|---|
| Button | Primary solid Dental Teal, secondary neutral, outline, ghost, destructive; ukuran konsisten. Tombol login dan aksi utama dialog pembaruan boleh pill (radius penuh), tombol workspace tetap radius 8–10 px agar compact. Hover halus; focus terlihat; loading mencegah klik berulang dan tidak mengubah lebar secara tiba-tiba. |
| Input | Label di atas field, nilai terlihat, placeholder bukan pengganti label. Required/optional sesuai SOP. Pesan error di bawah field, jangan hapus input saat error. |
| Textarea | Nyaman untuk SOAP; minimal 3 baris, dapat diperbesar. Hindari editor rich text kompleks bila teks biasa cukup. |
| Select / Combobox | Cari dengan keyboard, dropdown tidak terpotong, hasil kosong jelas. ICD-10 menampilkan kode dan nama lengkap; pilihan hanya dari sumber sah. |
| Date picker | Bisa diketik dan dipilih; format lokal, validasi tanggal. Jangan mengisi tanggal klinis yang belum diputuskan secara otomatis. |
| Table | Header jelas, baris ringkas, hover halus, sort/filter berlabel, aksi baris konsisten. Pagination untuk data besar; tidak ada tabel gridline vertikal penuh. |
| Tabs | Tab underline atau segment sederhana; selected state terlihat; keyboard dan focus; navigasi tab tidak menghilangkan isian. |
| Badge | Hanya untuk status bermakna, warna lembut, label eksplisit; bukan untuk setiap judul atau metadata. |
| Panel / card | Gunakan bila ada pengelompokan nyata; background solid dan border halus; jangan nested cards tanpa alasan. |
| Dialog | Judul, konteks, isi, aksi utama dan aksi batal. Fokus masuk ke dialog, tidak keluar ke belakang; kembali ke pemicu setelah ditutup. |
| Drawer | Untuk detail pendukung, bukan memecah seluruh pemeriksaan menjadi modal bertingkat. |
| Toast | Singkat untuk feedback ringan; tidak memuat NIK, nama pasien atau detail klinis pada notifikasi OS. Kesalahan yang menghambat pekerjaan tetap terlihat inline. |
| Tooltip | Untuk ikon, singkatan dan kontrol yang memerlukan penjelasan; bukan satu-satunya cara mengetahui fungsi. |
| Progress | Gunakan angka aktual jika diketahui; indeterminate jika tidak. Label fase yang sesuai, bukan persentase buatan. |
| Skeleton | Bentuk ringkas sesuai layout; tidak menampilkan angka palsu. Hormati reduced motion. |
| Empty state | Judul yang spesifik, deskripsi satu kalimat, aksi relevan. Bedakan belum ada data dengan hasil pencarian kosong. |
| Alert | Risiko penting ditempatkan dekat aksi yang terpengaruh. Alert alergi tidak hilang hanya karena berpindah tab. |
| Separator | Garis tipis untuk batas fungsi, jangan membingkai tiap elemen. |

### 7.1 Perilaku umum formulir

Field read-only tetap dapat dibaca; gunakan penanda read-only, bukan disabled yang tidak terbaca. Jangan menggunakan placeholder untuk menandakan normal, tidak ada alergi, atau nol pembayaran. Bedakan kosong, belum diketahui, tidak ada yang dilaporkan, dan nilai nol sesuai konteks. Gunakan ringkasan kesalahan saat finalisasi dan fokus ke field pertama yang memerlukan perbaikan. Jangan menutup form bila simpan gagal. Tampilkan status `Belum disimpan`, `Menyimpan…`, `Tersimpan pukul …`, atau `Gagal menyimpan` sesuai hasil sesungguhnya.

## 8. Spesifikasi halaman

### 8.1 Splash, setup awal, login dan kunci sesi

Splash opsional tampil singkat dengan logo, nama produk dan fase inisialisasi yang nyata. Tidak ada delay buatan. Jika database gagal terhubung, tampilkan `Database lokal belum tersedia` dengan aksi Coba lagi dan Bantuan pemulihan; jangan menawarkan reset data tanpa prosedur yang sah.

Setup pertama menggunakan panel terpusat (lebar sekitar 560 px) dengan urutan: Profil dokter → Identitas praktik → Akun lokal → Tinjau dan selesai. Field mengikuti PRD (nama dokter, STR, SIP, nama/alamat praktik, telepon, username, password dan logo opsional). Tampilkan progress langkah, tombol Kembali/Lanjut dan kesalahan inline. Jangan menawarkan pendaftaran akun kedua. Data wajib mengikuti hasil validasi kebutuhan praktik. Tidak menggunakan email cloud sebagai prasyarat login.

Login menggunakan panel terpusat lebar 360–400 px pada background netral (Clean Medical White atau Premium Charcoal), logo gigi dan wordmark BrinaDental ERM di atas panel, border tipis, radius 16 px, tanpa shadow. Panel memuat judul `Selamat datang kembali`, deskripsi singkat, username, kata sandi, toggle tampil/sembunyi password dan tombol Masuk berbentuk pill dengan Dental Teal. Label `Rekam medis tersimpan secara lokal` dan versi aplikasi dapat ditampilkan sebagai teks sekunder; jangan tampilkan status koneksi berhasil tanpa verifikasi. Tidak menggunakan login sosial atau ilustrasi besar. Tema aktif mengikuti preferensi lokal, termasuk sebelum autentikasi. Pesan salah kredensial tidak membocorkan detail teknis. Sesi terkunci menutupi semua data medis; dokter harus mengautentikasi ulang. Logout/kunci tidak menghilangkan draf yang telah disimpan. Jika ada perubahan belum disimpan, ikuti guard penyimpanan sebelum keluar.

### 8.2 Dashboard

Tujuan: membuka aktivitas dokter dengan cepat, bukan menjadi halaman analitik bisnis. Judul `Dashboard` 32 px dengan sapaan sesuai jam praktik dan tanggal; akses cepat (Lanjutkan draf, Pasien baru, Pemeriksaan baru) di kanan judul. Dua kolom: kiri berisi tiga kartu KPI, kartu Jadwal kontrol (chip tujuh hari ke depan, hari ini disorot, titik untuk hari yang memiliki kontrol, lalu kartu pasien kontrol), dan tabel Pemeriksaan terbaru dalam bingkai membulat; kanan berisi kartu Aktivitas klinis dengan render 3D molar di atas lingkaran solid, tiga statistik mini (hari ini, 14 hari, kontrol), dan grafik batang kapsul pemeriksaan per hari.

```
Dashboard                                      [+ Pemeriksaan baru]
Ringkasan aktivitas praktik hari ini

 Total pasien    Pemeriksaan hari ini    Draf        Pembayaran hari ini
      0                   0               0                Rp0
 ─────────────────────────────────────────────────────────────────────
 Akses cepat: [+ Pasien baru] [Lanjutkan draf] [Cari pasien]

 Tren pemeriksaan (jika data tersedia)       Tindak lanjut (jika ada tanggal)
 ─────────────────────────────────────────────────────────────────────
 Pemeriksaan terbaru                                     [Lihat riwayat]
 No. RM | Nama pasien | Tanggal | Status | Aksi
```

- KPI berupa kartu dengan ikon bulat Dental Teal solid berukuran kecil, label, dan nilai 32 px tabular; tanpa warna-warni per kartu.
- Kartu Aktivitas klinis berada di bawah kolom kiri pada lebar < 1280 px.
- Statistik berasal dari data nyata. Pembayaran berdasarkan tanggal pembayaran, bukan laba. Tidak menampilkan indikator persentase kenaikan jika tidak memiliki data pembanding valid.
- Grafik berupa batang kapsul Dental Teal di atas jalur abu-abu (SVG ringan), axis ringan, tanpa gradient area. Label dan tooltip lokal; data kosong menunjukkan `Belum ada pemeriksaan untuk periode ini`.
- Pemeriksaan terbaru menampilkan aksi `Lanjutkan` untuk draf atau `Lihat` untuk final; tidak mengubah status hanya karena pembayaran tercatat.
- Jika ada tindak lanjut bertanggal, tampilkan ringkasan kontrol tanpa memperkenalkan sistem reservasi/antrean baru.

### 8.3 Data Pasien

Toolbar: judul, pencarian berdasarkan nama/nomor RM/NIK sesuai PRD, dan tombol `Tambah pasien`. Tabel compact: nomor RM, nama, umur (dengan konteks tanggal bila perlu), jenis pasien, informasi ringkas yang relevan, dan aksi. Jangan tampilkan NIK penuh, alamat lengkap atau riwayat penyakit di tabel default. NIK lengkap hanya pada detail yang sesuai dan diakses dokter.

Registrasi menggunakan halaman form atau dialog yang cukup luas, dengan kelompok:

| Section | Field |
|---|---|
| Identitas | Nama, nomor RM, NIK, tempat lahir, tanggal lahir, umur otomatis, jenis kelamin sesuai kebutuhan yang disepakati |
| Sosial dan kontak | Alamat, agama, pekerjaan, status, kontak bila diperlukan |
| Jenis pasien | Default Umum; pilihan lain menunggu konfirmasi |
| Riwayat kesehatan | Riwayat penyakit dan alergi dengan status diketahui/tidak diketahui |

Status sementara dimaknai status pernikahan sesuai asumsi PRD, tetapi label/opsi final perlu konfirmasi. Nomor RM mengikuti format yang disetujui dan unik; tidak memakai nomor urut fiktif pada produksi. Peringatan kemungkinan duplikat menampilkan informasi untuk peninjauan, bukan langsung menggabungkan pasien. Simpan dan Batal tersedia konsisten pada footer.

Detail pasien: header nama, nomor RM, identitas ringkas, peringatan alergi dan tombol `Pemeriksaan baru`. Navigasi internal `Identitas & Riwayat Kesehatan` serta `Riwayat Pemeriksaan`. Dokter dapat membuka detail pemeriksaan lama atau melanjutkan draf yang benar. Identitas historis tidak berubah secara diam-diam ketika profil terkini disunting.

### 8.4 Rekam Medis — daftar dan workspace

Daftar pemeriksaan menampilkan pencarian, filter periode/status, dan tombol `Pemeriksaan baru`. Kolom utama: pasien, nomor RM, tanggal kunjungan, dokter bila relevan, status, aksi. Pemeriksaan baru memilih pasien terdaftar atau membuka registrasi pasien; kembali ke workflow setelah pendaftaran berhasil. Hindari pembentukan kunjungan ganda ketika pengguna menekan tombol dua kali.

Workspace adalah pusat aplikasi. Identitas ringkas dan alergi selalu berada dekat area kerja. Enam tab internal (bukan enam menu sidebar):

```
‹ Rekam Medis / Detail Pemeriksaan                       [Draf]
Nama pasien • Nomor RM • Tanggal kunjungan
Dokter pelaksana: [nama dari profil]        [Peringatan alergi bila ada]
─────────────────────────────────────────────────────────────────────
Identitas | Anamnesis | Odontogram | Informed Consent | Tindak Lanjut | Tindakan
─────────────────────────────────────────────────────────────────────
                      Konten tab aktif
                      Area scroll independen
─────────────────────────────────────────────────────────────────────
Status penyimpanan                    [Simpan draf] [Finalisasi]
```

Footer aksi tetap dapat diakses tanpa menutupi konten. Tab boleh dipindah bebas sesuai proses klinis; tidak wajib berurutan sebagai wizard. Indikator kelengkapan hanya jika kriteria benar-benar diketahui, bukan tanda centang karena tab sudah dibuka. Tab dapat bergulir horizontal pada layar sempit dengan petunjuk dan navigasi keyboard. Status Draf, Final dan Koreksi dibedakan dengan teks/ikon; status pembayaran dan SATUSEHAT merupakan status berbeda.

#### Tab 1 — Identitas Pasien

Tampilkan seluruh field asli PRD dalam kelompok ringkas. Dokter pelaksana berasal dari profil. Umur sesuai tanggal kunjungan, riwayat penyakit dan alergi dapat ditinjau/dikonfirmasi. Untuk pemeriksaan final tampilkan snapshot historis; tautan `Lihat profil terkini` membedakan informasi saat ini dari catatan lama. Identitas pasien tidak diinput ulang pada setiap pemeriksaan.

#### Tab 2 — Anamnesis

Empat section S/O/A/P: `Subjektif`, `Objektif`, `Diagnosis (ICD-10)`, `Rencana Perawatan`. Label lengkap lebih penting daripada singkatan. Gunakan dua kolom S/O hanya jika lebar memungkinkan; satu kolom pada layar sempit. Textarea mendukung catatan panjang. Diagnosis memakai combobox offline kode dan nama, daftar diagnosis terpilih, serta aksi tambah/hapus dalam draf. Jangan membuat kode fiktif, menebak diagnosis, atau memaksa hasil dari odontogram. Rencana perawatan adalah keputusan dokter, tidak otomatis menjadi tindakan yang selesai dilakukan.

#### Tab 3 — Odontogram

Gunakan standar visual bagian 9. Diagram merupakan fokus utama; panel temuan dan legenda berada di samping atau bawah. Catatan sebelumnya tersedia sebagai referensi dengan tanggal dan aksi konfirmasi bila ingin menggunakannya sebagai baseline. Jangan mengisi kondisi normal tanpa pemeriksaan. Perpindahan tab menyimpan state yang benar; jangan mereset diagram.

#### Tab 4 — Informed Consent

Formulir terdiri dari tindakan terkait, penjelasan indikasi/tujuan/manfaat/risiko/alternatif sesuai SOP, identitas pemberi persetujuan, hubungan wali jika ada, waktu, dokter pemberi penjelasan, keputusan dan bukti. Tampilan untuk pasien/wali bersih, teks cukup besar, tanpa data pasien lain. Pilihan `Setuju`, `Menolak`, `Ditarik kembali`, atau status tidak diperlukan sesuai SOP tidak boleh tercentang otomatis. Jika memakai tanda tangan di layar, canvas minimal 240×120 px dan mendukung pointer; aksi `Hapus tanda tangan` memerlukan konfirmasi jika sudah terisi. Metode ini belum dianggap tanda tangan elektronik tersertifikasi; keputusan metode bukti menunggu validasi. Jangan menampilkan tanda tangan palsu atau label sah tanpa dasar.

#### Tab 5 — Tindak Lanjut

Textarea instruksi/catatan dokter, tanggal kontrol bila diperlukan, serta penanda tidak ada tindak lanjut jika memang diputuskan. Tanggal kosong tidak berarti kontrol hari ini. Tampilkan riwayat tindak lanjut sebelumnya secara read-only dengan tanggal. Jangan membuat booking, notifikasi WhatsApp, atau jadwal otomatis.

#### Tab 6 — Tindakan & Pembayaran

Tabel baris tindakan dengan `Nama tindakan`, `Jumlah`, dan aksi edit/hapus dalam draf; tombol `Tambah tindakan`. Jumlah adalah bilangan bulat positif. Di bawahnya panel **Pembayaran kunjungan** (mode tarif aktif sejak 1 Desember 2026, KEPUTUSAN #1–2), bukan modul kasir terpisah:

- **Belum ada tagihan**: kotak garis putus-putus berisi jumlah tindakan yang akan masuk dan tombol `Buat tagihan`.
- **Editor inline** dua kolom (≥ 1280 px; menumpuk di bawahnya). Kiri: tabel rincian. Baris tindakan dari pemeriksaan hanya mengizinkan ubah tarif, dengan keterangan asal tarif (`tarif master`, `Disesuaikan dari master Rp…`, atau `tarif master belum diisi`). Biaya tambahan memiliki jenis (Obat, Bahan medis, Biaya lain), nama, jumlah, tarif, dan tombol hapus. `Samakan dengan tindakan` muncul bila tindakan berubah. Kanan: ringkasan di permukaan `surface-subtle` yang menempel saat menggulir: subtotal, pengurangan (Rp/% + alasan), garis putus-putus ala struk, total tagihan ukuran `section`, metode sebagai pilihan tersegmentasi, uang diterima dengan tombol `Uang pas`, kembalian/sisa yang diperbarui langsung (`aria-live`), status, tanggal, catatan, dan alasan perubahan bila sudah final.
- **Tersimpan**: badge status bertitik di judul (Lunas = success, Dibayar sebagian = warning, Belum dibayar = danger, Tanpa biaya dan Nominal tercatat = neutral), baris meta `TRX-… · tanggal · metode` dengan nomor transaksi mono, daftar rincian, dan ringkasan angka. Sisa pembayaran memakai warna warning. Peringatan muncul bila tindakan kunjungan berubah setelah tagihan dicatat.
- Angka selalu tabular dan rata kanan; satu aksen (primary) hanya untuk aksi utama dan pilihan aktif.

```
Tindakan medis                                       [+ Tambah tindakan]
Nama tindakan                    Jumlah               Aksi
[ Pilih / isi tindakan    ]      [ 1  ]                [Hapus]
─────────────────────────────────────────────────────────────────────
Pembayaran kunjungan  ● Lunas                [Ubah tagihan] [Cetak struk]
Rincian            Jml   Tarif (Rp)  Subtotal │ Subtotal        Rp425.000
Tambal komposit      2   [125.000]   250.000  │ Pengurangan 10%  −42.500
Obat kumur (obat)    1   [ 25.000]    25.000  │ - - - - - - - - - - - - -
[+ Biaya tambahan]                            │ Total tagihan   Rp382.500
                                              │ Metode [Tunai|Transfer|QRIS…]
                                              │ Uang diterima [400.000][Uang pas]
                                              │ Kembalian        Rp17.500
```

Pembayaran lama yang tercatat sebelum mode tarif ditampilkan sebagai `Nominal tercatat` tanpa status lunas, dengan aksi `Lengkapi rincian`. Pembayaran yang dikoreksi setelah finalisasi medis mengikuti alur koreksi/audit, tanpa membuka ulang isi klinis final. Dokter dapat menyimpan catatan medis meskipun pembayaran belum dicatat.

#### Finalisasi dan koreksi

Tombol `Finalisasi` membuka dialog tinjau: pasien, nomor RM, tanggal kunjungan, dokter, dan kelengkapan yang diperlukan. Teks menjelaskan bahwa catatan final akan dikunci dan koreksi berikutnya tercatat. Jangan memakai checkbox pengesahan default. Setelah sukses, pindah ke detail read-only dan tampilkan waktu pengesahan. Jika gagal, tetap di draf dengan pesan spesifik. Pada catatan final, aksi `Buat koreksi` menyediakan alasan, versi asal dan perbandingan yang relevan; versi lama tetap tersedia. Jangan memakai tombol Edit/Hapus biasa untuk catatan final.

### 8.5 Riwayat Pemeriksaan

Sediakan daftar global dan timeline pasien yang mengambil sumber data sama. Filter pasien, periode dan status; urutkan tanggal terbaru sebagai default. Tampilkan nama, nomor RM, tanggal, ringkasan diagnosis/tindakan yang diperlukan dan status. Buka detail read-only dengan navigasi enam bagian yang sama. Tampilkan penanda versi koreksi dan tanggal, tidak mencampur histori dengan draf baru. Untuk salinan rekam medis yang sah, akses dari detail sesuai SOP; cetak PDF terformat adalah cakupan terpisah kecuali diperlukan untuk memenuhi kewajiban. Jangan membuat tombol ekspor massal tanpa kebutuhan.

### 8.6 Data Master

Tab `ICD-10` dan `Tindakan`. ICD-10: pencarian kode/nama, sumber dan versi data yang digunakan, status ketersediaan offline. Tidak ada kode contoh pada produksi. Tindakan: nama, status aktif dan tarif hanya bila mode tarif disetujui. Perubahan referensi tidak mengubah histori final. Gunakan dialog form singkat untuk perubahan master yang diizinkan; nonaktifkan referensi lama bila perlu, bukan hapus yang merusak histori.

### 8.7 Pengaturan

Layout dua panel: daftar kategori ringkas di kiri, konten kanan tanpa card berlebihan. Kategori:

| Kategori | Konten |
|---|---|
| Profil dokter & praktik | Identitas lokal, logo opsional, simpan perubahan; tidak ada manajemen multi-user |
| Tampilan | Light, Dark, Ikuti Sistem; kepadatan tabel bila diperlukan |
| Keamanan | Ganti kata sandi, penguncian sesi dan recovery sesuai rancangan yang disetujui |
| Backup & Restore | Status cadangan terakhir, lokasi yang sah, jadwal, backup sekarang, pemulihan terkontrol |
| Integrasi SATUSEHAT | Konfigurasi aman dan status pengiriman aktual, kegagalan dan pengiriman ulang sesuai PRD |
| Audit | Riwayat aktivitas relevan yang dapat ditinjau, bukan diubah bebas |
| Tentang & Pembaruan | Nama aplikasi, versi, channel, periksa update, changelog, informasi sistem yang diperlukan |

Jangan menampilkan token, password, private key, NIK pasien atau data teknis rahasia pada panel diagnosis dukungan. Backup gagal memerlukan alert yang dapat ditindaklanjuti. Restore wajib menjelaskan dampak dan autentikasi ulang, verifikasi file serta konfirmasi. Pilih lokasi melalui native file dialog Windows bila memungkinkan. Tidak mengklaim sukses sebelum hasil aktual tersedia.

### 8.8 Ilustrasi 3D gigi

- Aset: `public/ilustrasi/gigi-molar.webp` — render 3D molar mandibula generik (lima tonjol, servikal, dua akar) dari Blender, dibuat ulang dengan `scripts/aset-3d/gigi-molar.py`. Lisensi: milik proyek. Bukan anatomi pasien dan bukan sumber informasi klinis.
- Material enamel gading dengan subsurface halus dan coat tipis, akar sementum lebih hangat dan matte; pencahayaan studio tiga titik dengan rim mint tipis; latar transparan agar sama baiknya pada Light dan Dark.
- Dipakai hanya pada kartu Aktivitas klinis di Dashboard di atas dua lingkaran solid (`surface-subtle`, `surface-hover`, tanpa gradasi), dimuat lokal (WebP ±20 KB), `alt` kosong karena dekoratif.
- Odontogram tetap 2D. Odontogram 3D interaktif dikembangkan terpisah setelah validasi klinis (skill `dental-3d-engineer`).

### 8.9 Dokumen cetak dan PDF

- **Kertas A4**, margin 16 mm (bawah 18 mm), satu kolom isi selebar 178 mm. Tipografi Plus Jakarta Sans 9,5 pt untuk isi, judul bagian 10,5 pt semibold, nomor RM dan kode ICD dalam monospace.
- **Kop** di halaman pertama: logo praktik (atau tanda gigi bila belum ada logo), nama, alamat, telepon; di kanan judul dokumen, nomor dokumen `RM / K<kunjungan> / V<versi>`, dan waktu cetak. Satu garis Dental Teal di bawah kop menjadi satu-satunya aksen warna.
- **Kaki setiap halaman**: nama praktik · jenis dokumen · nomor dokumen (· status bila bukan final) di kiri, `Halaman X dari Y` di kanan.
- **Isi** berupa bagian berjudul dengan garis rambut, pasangan label–nilai dua atau tiga kolom, dan tabel dengan header abu-abu tipis yang berulang di setiap halaman. Nilai kosong ditulis "Tidak diisi", bukan dikosongkan diam-diam. Bagian pendek tidak dipotong antarhalaman; baris tabel tidak terbelah.
- **Status**: draf, dibatalkan, dan versi yang digantikan mendapat tanda air diagonal abu-abu sangat tipis dan kotak keterangan di bawah kop. Dokumen final tanpa tanda air dan ditutup pernyataan pengesahan elektronik.
- **Tanda tangan**: hanya gambar yang benar-benar direkam di consent. Bila tidak ada, ruang tanda tangan berisi keterangan metode bukti. Ruang tanda tangan dokter selalu kosong untuk tanda tangan basah.
- **Layar pratinjau**: judul dokumen 32 px, keterangan pasien dan jumlah halaman, aksi Simpan PDF (garis tepi) dan Cetak (utama). Setiap halaman tampil sebagai lembar putih selebar maksimal 820 px dengan garis rambut dan radius 6 px di atas panel `surface-subtle`, keterangan `Halaman X dari Y` di bawahnya, jarak antarhalaman 24 px; scrollbar mengikuti aturan aplikasi (muncul saat digulir).

- **Kuitansi pembayaran** tersedia dalam A4, A5, thermal 80 mm, dan thermal 58 mm.
  - A4/A5 memakai kop dan kaki halaman yang sama; A5 memakai margin 11 mm dan isi 8,5 pt.
  - Struk thermal: isi selebar 48 mm (58 mm) atau 72 mm (80 mm), teks hitam pekat tanpa latar abu-abu, pemisah garis putus-putus, total dibayar paling menonjol, terbilang di bawahnya, tinggi kertas mengikuti panjang isi.
  - Cetak ulang ditandai "Cetak ulang"; kunjungan yang dibatalkan ditandai di bawah judul.
- **Pratinjau kuitansi** menampilkan pilihan ukuran kertas berbentuk pill tersegmentasi (aktif Dental Teal) dan keterangan printer serta jumlah salinan dengan tautan ke Pengaturan. Halaman thermal ditampilkan 1,6× agar terbaca.
- **Pengaturan → Printer & struk**: pilihan printer (termasuk printer bawaan Windows), jumlah salinan, kartu ukuran kertas, opsi cetak otomatis, tombol Tes cetak dan Simpan.

## 9. Standar visual odontogram

Odontogram adalah komponen klinis khusus, bukan ilustrasi dekoratif. Bentuk gigi, simbol kondisi, penomoran dan pemetaan permukaan harus divalidasi dokter dan standar yang relevan sebelum penggunaan nyata. Palet dan layout di bawah mengatur pengalaman interaksi, bukan menetapkan kamus klinis final.

### 9.1 Struktur diagram

- Gunakan SVG yang tajam pada skala berbeda dan pencetakan bila diperlukan.
- Gigi permanen 32, gigi sulung 20, dan dentisi campuran sesuai validasi PRD; sediakan pemilihan mode yang jelas, jangan menganggap semua gigi telah tumbuh atau normal.
- Orientasi kanan/kiri pasien ditampilkan eksplisit. Untuk tampilan menghadap pasien, kanan pasien berada di kiri layar; jangan menukar penomoran ketika resizing atau mengganti tema.

```
Kanan pasien                                         Kiri pasien
Rahang atas: 18 17 16 15 14 13 12 11 | 21 22 23 24 25 26 27 28
Rahang bawah:48 47 46 45 44 43 42 41 | 31 32 33 34 35 36 37 38
```

Untuk gigi sulung dengan orientasi sama: rahang atas 55–51 | 61–65; rahang bawah 85–81 | 71–75. Gunakan pemetaan FDI yang diverifikasi. Jangan memakai satu bentuk gigi yang sama untuk semua nomor bila representasi klinis membutuhkan perbedaan anatomi.

### 9.2 Interaksi dan detail

Header: jenis dentisi, tanggal kunjungan, legenda, dan kontrol zoom bila diperlukan. Diagram menampilkan nomor gigi yang terbaca; panel detail menampilkan nomor terpilih, permukaan yang dipilih, kondisi, catatan dan daftar temuan. Sediakan indikator pemilihan (outline teal yang berbeda dari simbol diagnosis), area klik permukaan yang akurat, tombol/daftar alternatif untuk keyboard, aksi tambah/sunting/hapus temuan pada draf, dan riwayat per kunjungan. Target area klik gigi sekitar 32–40 logical px; gunakan zoom atau scroll internal jika layar tidak mencukupi, bukan memperkecil sampai salah pilih. Setelah memilih, tampilkan label eksplisit seperti `Gigi 26 — permukaan terpilih: …` berdasarkan pilihan aktual.

Gunakan istilah permukaan sesuai standar yang disetujui dokter (misalnya mesial, distal, oklusal/insisal, bukal/labial, lingual/palatal sesuai jenis gigi). Satu gigi dapat memiliki beberapa temuan pada permukaan yang berbeda. Diagram tidak boleh menyederhanakan temuan menjadi satu warna yang menimpa temuan lain. Status belum diperiksa, normal, hilang dan temuan lain harus dibedakan. Jika data tidak diketahui, jangan menampilkan bentuk normal sebagai diagnosis tersimpan.

### 9.3 Visual klinis

Warna interaksi teal, garis anatomi netral, status belum diperiksa menggunakan penanda netral yang jelas. Legenda simbol dan warna kondisi disediakan setelah standar klinis diverifikasi. Jangan menetapkan merah = karies atau biru = tambalan sebagai aturan final hanya berdasarkan mockup. Jika warna digunakan, simbol/pola dan label tetap diperlukan. Dark mode menyesuaikan kontras garis/permukaan tanpa mengubah arti simbol; sediakan tampilan berkontras tinggi yang nyaman untuk pemeriksaan. Pembandingan histori tidak boleh menyembunyikan tanggal atau mengubah data lama. Seluruh pemetaan FDI, hit area, simbol, kondisi per permukaan dan histori diuji melalui kasus sintetis bersama dokter.

## 10. Online Auto Update — dialog bergaya Sokudo

Pembaruan online melalui GitHub Releases merupakan persyaratan produk. UI pembaruan harus terasa seperti dialog desktop native: ringkas, terpusat, fokus pada status dan aksi, bukan halaman iklan. Referensi Sokudo menggunakan panel gelap, metadata versi, progress bar dan dua tombol; BrinaDental memakai Dental Teal sebagai aksen ikon, progress dan aksi utama dengan panel netral sesuai tema aktif, bukan panel hijau penuh.

### 10.1 Layout dialog

Lebar target 440–480 px, radius 16 px, padding 24–32 px, border halus 1 px, tanpa shadow dekoratif. Ikon download/update 28–32 px di atas, judul 20–24 px semibold dan deskripsi singkat. Panel metadata memakai surface-subtle dengan baris versi sekarang, versi terbaru, channel Stable, ukuran jika diketahui. Changelog singkat dengan opsi detail yang dapat digulir. Progress track tinggi 5–6 px, label fase/angka aktual. Footer dua aksi dengan primary lebih menonjol; posisi konsisten (sekunder kiri, utama kanan pada dialog biasa). Aksi utama dapat berbentuk pill seperti referensi Sokudo; tombol utama dapat melebar untuk fase instalasi. Tidak ada countdown restart paksa.

```
┌──────────────────────────────────────────────┐
│                    ↓                         │
│            Pembaruan tersedia                │
│ Versi terbaru BrinaDental ERM siap diunduh.   │
│                                              │
│ Versi saat ini                    1.0.0      │
│ Versi terbaru                     1.1.0      │
│ Channel                          Stable      │
│                                              │
│ Apa yang baru?                               │
│ [Ringkasan perubahan versi aktual]            │
│                                              │
│       [Nanti saja]  [Unduh pembaruan]         │
└──────────────────────────────────────────────┘
```

Versi pada wireframe merupakan ilustrasi saja. Saat tidak ada rilis baru, gunakan versi nyata dan status yang sesuai.

### 10.2 State pembaruan

| State | Teks utama | Aksi / perilaku |
|---|---|---|
| Idle | Periksa pembaruan | Tombol manual di Pengaturan; cek otomatis di background |
| Checking | Memeriksa pembaruan… | Spinner halus; jangan menghalangi pemeriksaan |
| No update | Aplikasi sudah menggunakan versi terbaru | Hanya setelah pengecekan berhasil; tampilkan waktu terakhir |
| Offline | Tidak dapat memeriksa pembaruan saat offline | Coba lagi saat online; fungsi lokal tetap berjalan |
| Available | Pembaruan tersedia | Nanti saja / Unduh pembaruan; versi dan changelog |
| Downloading | Mengunduh pembaruan… | Progress aktual, ukuran/kecepatan jika diketahui; lanjut bekerja bila aman |
| Download failed | Unduhan belum selesai | Coba lagi; jangan menyatakan paket siap |
| Ready | Pembaruan siap diinstal | Nanti saja / Siapkan instalasi |
| Active draft / unsaved | Selesaikan atau simpan pemeriksaan terlebih dahulu | Kembali ke pemeriksaan; jangan restart paksa |
| Verification | Memeriksa paket pembaruan… | Tidak boleh instal paket tidak sah/rusak |
| Backup | Mencadangkan data… | Fase aktual; jika gagal, tunda instalasi dan beri tindakan pemulihan |
| Installing | Memasang pembaruan… | Jelaskan aplikasi akan ditutup setelah konfirmasi; jangan beri tombol batal jika fase tidak aman dibatalkan |
| Migration / startup | Menyiapkan data dan membuka aplikasi… | Tampilkan fase aktual; jangan tampilkan sukses sebelum versi dan data terverifikasi |
| Success | Pembaruan berhasil | Versi yang benar; Lihat perubahan / Selesai |
| Failed / recovery | Pembaruan belum berhasil | Tampilkan status yang diketahui, bantuan pemulihan yang teruji, tanpa rahasia |

Update biasa tidak wajib segera dipasang. Kebijakan update kritis/mandatory hanya setelah keputusan produk dan keamanan yang jelas; jangan meniru teks `Update required` Sokudo untuk setiap versi. Dokter harus bisa menuntaskan pekerjaan dengan aman, menyimpan draf dan mengikuti prosedur recovery. Jangan memblokir akses catatan lokal secara diam-diam karena server update offline. Pengecekan GitHub tidak mengirim data pasien. Status sinkronisasi SATUSEHAT berada di area integrasi terpisah.

## 11. Pola interaksi desktop dan feedback

| Shortcut usulan | Fungsi |
|---|---|
| Ctrl+K | Fokus pencarian aplikasi/pasien sesuai konteks; tidak membuka data tanpa autentikasi |
| Ctrl+S | Simpan draf aktif, bukan finalisasi |
| Ctrl+N | Pemeriksaan baru pada konteks yang sesuai; gunakan guard perubahan belum disimpan |
| Ctrl+F | Cari dalam daftar aktif jika tersedia |
| Esc | Tutup dropdown/dialog yang dapat dibatalkan; tidak membatalkan operasi kritis secara paksa |
| Tab / Shift+Tab | Navigasi fokus secara logis |

Shortcut merupakan usulan desain; cek benturan dengan input, Windows dan kontrol Electron. Jangan mengikat finalisasi, restore, penghapusan atau pengesahan consent pada shortcut tanpa konfirmasi. Shortcut tidak boleh mengganggu pengetikan di textarea, combobox atau dialog. Gunakan focus visible 2 px, urutan fokus sesuai alur, dan kembalikan fokus setelah modal ditutup. Native file dialog, clipboard dan print hanya digunakan pada konteks yang sah; penyalinan data sensitif harus terkendali.

### 11.1 Motion

Hover/focus 100–150 ms, pergantian panel/modal 150–200 ms, perubahan sidebar sekitar 180–220 ms. Gunakan transisi opacity/transform ringan bila membantu. Tidak ada bouncing, parallax, animasi chart berulang atau animasi yang menunda input. Hormati prefers-reduced-motion dan pengaturan aksesibilitas. Operasi backend tidak boleh memblokir UI; progress mengikuti proses nyata.

### 11.2 Unsaved changes dan error

Jika pengguna menutup jendela, berpindah pasien atau logout saat ada perubahan belum disimpan, dialog menawarkan `Simpan draf`, `Buang perubahan` (jika diizinkan dan dengan konfirmasi sesuai dampak), dan `Kembali`. Jika penyimpanan gagal, tetap pada workspace. Jangan mengklaim data tersimpan hanya karena state UI berubah. Kegagalan database berbeda dari offline internet; tampilkan `Database lokal tidak terhubung` dengan tindakan Coba lagi/Bantuan, bukan membuat database kosong. Disk penuh, backup gagal, integrasi gagal dan update gagal menampilkan pesan spesifik tanpa stack trace, token atau data pasien.

## 12. Pedoman bahasa dan aksesibilitas

- Gunakan Bahasa Indonesia profesional: `Tambah pasien`, `Pemeriksaan baru`, `Simpan draf`, `Finalisasi`, `Riwayat Pemeriksaan`, `Cadangkan data`, `Pulihkan data`, `Periksa pembaruan`.
- Istilah yang lazim seperti ICD-10, Odontogram, Informed Consent, Stable dan Backup & Restore dapat dipertahankan dengan penjelasan bila perlu. Branding tetap BrinaDental ERM.
- Pesan error menjelaskan masalah dan langkah berikutnya. Hindari kode error teknis sebagai satu-satunya pesan, kalimat menyalahkan, atau label generik `Something went wrong`.
- Komponen dapat digunakan dengan keyboard, screen reader Windows (uji dengan Narrator atau NVDA), mouse dan scaling. Gunakan label programatik untuk field, role semantik yang tepat, nama ikon-only dan pengumuman status yang diperlukan tanpa membacakan data pasien secara berlebihan.
- Jangan menyembunyikan aksi penting hanya pada hover. Pastikan fokus tidak tertutup oleh sticky footer/header, teks dapat diperbesar, dan dialog scrollable tanpa kehilangan tombol.
- Peringatan alergi, status klinis dan kondisi odontogram harus dapat dipahami tanpa membedakan warna. Tidak memakai red/green saja.

## 13. Pemetaan kebutuhan UI terhadap PRD

| Acuan PRD | Komponen/halaman desain | Hasil yang perlu diperiksa |
|---|---|---|
| AC-01–03 | Shell, setup, login, lock | Window mandiri; satu akun dokter; data terlindungi |
| AC-04–05 | Data Pasien, tab Identitas | Field asli, nomor RM, umur, duplikat, pasien lama |
| AC-06 | Anamnesis dan combobox ICD-10 | Isian tetap utuh, referensi offline sah |
| AC-07–08 | Odontogram | Gigi/permukaan akurat, temuan dan histori konsisten |
| AC-09 | Informed Consent | Keputusan dan bukti yang sah dapat ditinjau |
| AC-10–12 | Tindak Lanjut, Tindakan | Catatan terkait kunjungan; pembayaran manual dan koreksi |
| AC-13–15 | Workspace, finalisasi, histori | Draf, read-only, koreksi, pencarian |
| AC-16 | Dashboard | Statistik nyata, empty state benar |
| AC-17–19 | Status bar, backup/restore, error | Offline tetap bekerja; kegagalan jelas; recovery diuji |
| AC-20–24 | Tentang dan dialog update | Notifikasi, tunda, unduh, backup, instal, gagal/recovery |
| AC-25 | Semua halaman, tema, resizing | Desktop-first, keyboard, DPI, kontras |
| AC-26–28 | Audit, integrasi, UAT | Privasi, status aktual, validasi dokter |

## 14. Checklist kualitas visual sebelum rilis

- [ ] Nama BrinaDental ERM konsisten pada login, window, pengaturan, updater dan installer.
- [ ] Hanya enam menu utama sesuai PRD; tidak ada modul kasir, reservasi, inventaris, AI, portal pasien atau multi-user yang ditambahkan tanpa persetujuan.
- [ ] Light Mode default, Dark Mode dan Ikuti Sistem konsisten; font dan aset tersedia offline.
- [ ] Seluruh komponen menggunakan token yang sama; tidak ada gradient atau shadow dekoratif.
- [ ] Identitas kesehatan gigi terlihat lewat logo, Dental Teal, Soft Mint, dan workspace klinis tanpa dominasi teal pada sidebar/permukaan.
- [ ] Login dan dialog update bergaya Sokudo konsisten pada Light dan Dark; teks aksen kecil menggunakan token yang memenuhi kontras.
- [ ] Layout tidak terpotong pada 1366×768 dan 1920×1080 serta DPI scaling Windows yang ditargetkan; tombol window bekerja.
- [ ] Form identitas berisi seluruh field asli, dengan asumsi/field tambahan ditandai untuk konfirmasi.
- [ ] Enam tab workspace mempertahankan isian ketika berpindah; simpan dan finalisasi dapat dijangkau.
- [ ] Identitas pasien, alergi, status draf/final dan konteks kunjungan jelas.
- [ ] Odontogram diuji nomor FDI, permukaan, orientasi, simbol, mode dentisi, riwayat dan keyboard.
- [ ] Consent tidak tercentang otomatis; metode bukti dan isi disetujui dokter.
- [ ] Status lunas hanya muncul bila tagihan tercatat; tarif tidak dikarang bila Data Master kosong.
- [ ] Dashboard dan tabel menangani loading, empty, error, data panjang dan data besar tanpa mock produksi.
- [ ] Fokus, kontras, label, tooltip, urutan keyboard dan reduced motion diuji pada kedua tema.
- [ ] Dialog update mendukung semua state, tidak mengganggu pemeriksaan aktif dan tidak mengklaim sukses palsu.
- [ ] Backup/restore, finalisasi, koreksi dan keluar aplikasi memiliki konfirmasi sesuai risiko.
- [ ] Status offline tidak disamakan dengan database gagal; SATUSEHAT dan update berbeda.
- [ ] Tidak ada nama/NIK/rekam medis dalam notifikasi OS, judul jendela atau error teknis.
- [ ] Semua tombol berfungsi pada implementasi; desain prototipe tidak dianggap aplikasi siap pakai.
- [ ] Screenshot setiap halaman dan state penting ditinjau pada Windows menggunakan data sintetis.
- [ ] Dokter menyetujui kenyamanan workflow dan representasi klinis sebelum penggunaan nyata.

## 15. Arahan bagi tim UI/UX dan AI coding agent

Baca `PRD.md` dan dokumen ini bersama-sama. PRD menentukan fungsi dan ruang lingkup; Design System menentukan visual dan perilaku antarmuka. Susun inventaris komponen dan rancangan layar sebelum coding penuh. Implementasikan token, shell dan komponen dasar yang reusable, kemudian halaman klinis. Gunakan shadcn/ui sebagai fondasi yang dikustomisasi. Jangan menyalin tampilan Linear, Raycast atau Sokudo secara identik dan jangan menambah modul karena tersedia di template.

Prioritas desain: (1) shell dan autentikasi, (2) dashboard dan pasien, (3) workspace enam bagian, (4) odontogram dan consent, (5) histori dan master, (6) pengaturan/backup/update/integrasi, (7) state kegagalan, aksesibilitas, resizing, dark mode dan UAT. Pengujian dilakukan sepanjang pengembangan, bukan hanya di akhir.

Keputusan visual yang ditetapkan di sini: palet Clean Medical White / Premium Charcoal dengan Dental Teal dan Soft Mint sebagai aksen, Inter sebagai default, layout sidebar 224/64 px, ukuran komponen compact, dialog update bergaya Sokudo, Light Mode default dengan Dark dan Ikuti Sistem. Angka ukuran adalah target desain yang dapat disesuaikan berdasarkan pengujian layar dan kebutuhan aksesibilitas. Logo final, simbol odontogram, field klinis wajib, format consent, perangkat aktual dan kebutuhan salinan masih memerlukan persetujuan/validasi sesuai PRD. Jangan menganggap ilustrasi atau wireframe sebagai data klinis, dan jangan menganggap checklist telah lulus sebelum diuji.
