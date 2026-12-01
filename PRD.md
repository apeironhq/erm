# BrinaDental ERM — Product Requirements Document

> Dental Records, Simplified.

| Informasi | Keterangan |
|---|---|
| Nama produk / aplikasi | BrinaDental ERM |
| Merek | BrinaDental |
| Deskripsi | Aplikasi ERM untuk praktik dokter gigi (pencatatan rekam medis secara digital) |
| Tanggal | 29 November 2026 |
| Klien pertama | drg. Sabrina Talitha Aisyah |
| Target pengguna | Dokter gigi praktik mandiri |
| Platform | Aplikasi desktop Windows, local-first |
| Target rilis | v1.0.0 |
| Bahasa | Bahasa Indonesia |
| Status | Dokumen kebutuhan produk untuk analisis dan pengembangan |

**Identitas aplikasi:** Gunakan nama BrinaDental ERM secara konsisten pada login, dashboard, title bar, pengaturan, dialog pembaruan, shortcut, dan installer. Identitas teknis untuk nama berkas dan repository menggunakan `BrinaDental` / `brinadental`.

### Penanda kebutuhan

- **[K] Kebutuhan klien:** bersumber langsung dari daftar isi ERM yang diberikan klien.
- **[P] Kebutuhan produk:** keputusan atau usulan produk berdasarkan pembahasan pengembangan, bukan tambahan permintaan eksplisit dari dokter.
- **[G] Gate produksi:** persyaratan yang harus diselesaikan dan diverifikasi sebelum aplikasi digunakan untuk data pasien nyata.
- **[O] Opsional:** bukan komitmen rilis awal; hanya ditambahkan setelah disetujui.

## 1. Gambaran umum produk

BrinaDental ERM adalah aplikasi desktop yang membantu dokter gigi mencatat, mengelola, dan melihat kembali rekam medis pasien secara digital. Aplikasi berfokus pada pekerjaan dokter ketika melakukan pemeriksaan, bukan pada pengelolaan seluruh kegiatan bisnis klinik.

Dokter dapat mendaftarkan pasien, membuat pemeriksaan, mencatat hasil anamnesis, menentukan diagnosis ICD-10, mengisi odontogram, mendokumentasikan informed consent, mencatat tindakan dan pembayaran, serta menentukan tindak lanjut. Semua catatan terhubung ke pasien dan kunjungan yang tepat.

Produk beroperasi secara lokal pada komputer dokter sehingga fungsi pemeriksaan tetap tersedia ketika internet tidak terhubung. Koneksi internet digunakan untuk pembaruan aplikasi dan integrasi eksternal yang sah. BrinaDental ERM dibangun sebagai produk yang dapat dipasang pada praktik dokter gigi lainnya tanpa perubahan source code untuk setiap dokter. Identitas dokter dan praktik dikonfigurasi pada instalasi masing-masing, bukan ditanam permanen dalam aplikasi.

### 1.1 Visi produk

Menjadi ruang kerja rekam medis gigi yang sederhana, modern, aman, dan nyaman dipakai setiap hari, dengan kualitas visual aplikasi web premium dan pengalaman penggunaan software desktop profesional.

### 1.2 Prinsip produk

1. **Doctor-first:** mengutamakan kebutuhan dokter saat memeriksa pasien.
2. **Desktop-first:** dioptimalkan untuk keyboard, mouse, dan layar komputer Windows.
3. **Local-first:** data utama tersimpan pada komputer praktik; fungsi inti tidak bergantung internet.
4. **Single source of truth:** satu identitas pasien, banyak pemeriksaan, tanpa pengisian ulang data yang tidak perlu.
5. **Clinical control:** dokter tetap menentukan diagnosis, kondisi gigi, tindakan, dan keputusan klinis.
6. **Privacy by design:** akses data terbatas, histori terjaga, dan tidak ada transfer data medis tanpa tujuan serta dasar yang sah.
7. **Maintainable product:** aplikasi dapat diperbarui tanpa menghapus rekam medis.

## 2. Latar belakang dan tujuan

### 2.1 Latar belakang

Klien memberikan daftar isi rekam medis yang perlu didigitalisasi. Kebutuhan yang diketahui adalah identitas pasien, anamnesis, odontogram, informed consent, tindak lanjut, serta tindakan dan pembayaran. Belum ada permintaan sistem antrean, inventaris, manajemen pegawai, portal pasien, atau akuntansi.

BrinaDental ERM dirancang untuk mengurangi pengisian identitas berulang, mempermudah pencarian catatan terdahulu, menyatukan hasil pemeriksaan dalam satu ruang kerja, dan memudahkan pemeliharaan aplikasi. Pernyataan ini adalah tujuan desain, bukan klaim hasil observasi lapangan atau klaim bahwa praktik klien saat ini masih menggunakan kertas.

### 2.2 Tujuan dan indikator keberhasilan

| Tujuan | Indikator keberhasilan |
|---|---|
| Digitalisasi rekam medis | Seluruh bagian dan field asli klien tersedia dan dapat disimpan serta dibaca kembali. |
| Efisiensi dokter | Pasien lama ditemukan kembali tanpa registrasi ulang; identitas terisi otomatis saat pemeriksaan. |
| Histori yang terstruktur | Setiap kunjungan dapat dibuka tanpa menimpa catatan kunjungan terdahulu. |
| Kenyamanan kerja | Pemeriksaan dapat diselesaikan dalam satu workspace dengan navigasi yang jelas. |
| Kemandirian sistem | Login lokal, pencatatan, pencarian, histori, dan pembayaran bekerja tanpa internet setelah setup. |
| Pemeliharaan | Pembaruan online muncul dalam aplikasi; update yang berhasil mempertahankan data lama. |
| Keamanan | Akses terautentikasi, koreksi tercatat, backup dan pemulihan teruji. |
| Produk reusable | Instalasi untuk dokter lain tidak memerlukan perubahan kode atau akses ke data dokter sebelumnya. |

Target penerimaan adalah semua skenario kritis pada bagian 17 lulus, tidak ada bug kritis/tinggi terbuka, dan dokter menyetujui alur serta representasi klinis.

## 3. Target pengguna dan model penggunaan

### 3.1 Pengguna utama

Dokter gigi praktik mandiri. Klien pertama adalah drg. Sabrina Talitha Aisyah. Rilis awal menetapkan model **Single Doctor, Single Installation**: satu dokter, satu akun aplikasi dengan satu role Dokter Gigi, satu instalasi, dan satu komputer Windows per praktik. Spesifikasi perangkat dan SOP klien tetap perlu dikonfirmasi.

### 3.2 Hak akses

| Pihak | Kewenangan |
|---|---|
| Dokter | Login, mengelola pasien, mencatat dan mengesahkan pemeriksaan, melakukan koreksi, mencatat pembayaran, mengatur profil dan backup, serta menerima update. |
| Pasien/wali | Berpartisipasi dalam persetujuan tindakan pada perangkat dokter; tidak mempunyai akun aplikasi. |
| Developer | Menyediakan rilis, perbaikan, dan bantuan pemeliharaan; tidak mempunyai akun rahasia atau akses otomatis ke data medis. |
| Administrator Windows | Menangani izin instalasi dan pemeliharaan perangkat; bukan role klinis tambahan. |

Tidak diperlukan akun resepsionis, kasir, apoteker, pasien, atau super admin dalam rilis pertama. Produk dapat didistribusikan ke banyak dokter sebagai instalasi mandiri, bukan satu platform SaaS dengan database pasien bersama.

**Aturan akses:** hanya ada satu akun dokter aktif per instalasi. Dokter memiliki seluruh kewenangan operasional aplikasi sesuai aturan finalisasi, koreksi, audit, dan keamanan. Tidak ada pendaftaran akun tambahan atau pengelolaan multi-role. Pemulihan akses tidak boleh membuat akun tersembunyi atau menghapus data. Setiap instalasi memiliki identitas, kredensial, dan database lokal independen. Penggunaan paket update yang sama tidak menyatukan database antardokter.

### 3.3 Konfigurasi profil dokter

Pada setup pertama, dokter mengisi nama lengkap, nomor STR dan SIP, nama dan alamat tempat praktik, nomor telepon praktik, username dan password, serta logo praktik (opsional). Kewajiban pengisian dan format identitas perizinan disesuaikan dengan kebutuhan praktik dan ketentuan yang berlaku. Nama dokter pelaksana diambil dari profil lokal. Nama drg. Sabrina Talitha Aisyah adalah identitas klien pertama, bukan identitas bawaan yang dipaksakan pada instalasi dokter lain. Perubahan profil tidak mengubah identitas pelaksana pada catatan historis yang telah disahkan.

## 4. Ruang lingkup produk

### 4.1 Kebutuhan asli klien [K]

Daftar di bawah dipertahankan agar tidak ada isian yang hilang:

```text
ISI ERM

Identitas Pasien
Dokter Pelaksana : drg. Sabrina Talitha Aisyah
Nama :
TTL/Umur :
Alamat :
NIK :
Agama :
Pekerjaan :
Status :
Nomor RM :
Jenis : Umum
Riwayat Penyakit :
Riwayat alergi :

Anamnesis
Subjektif :
Objektif :
Diagnosis (ICD 10) :
Rencana Perawatan :

Odontogram

Informed Consent

Tindak lanjut

Tindakan :
Nama tindakan
Jumlah tindakan (1,2,3 dst)
Nominal pembayaran
```

Enam bagian ini merupakan kebutuhan inti rekam medis, bukan enam menu sidebar yang harus berdiri sendiri. Detail mekanisme pengisian di bagian 6 adalah kebutuhan produk yang diusulkan agar keenam bagian dapat digunakan secara konsisten.

### 4.2 Kebutuhan pendukung [P]

Login dan setup awal, dashboard, manajemen pasien, daftar rekam medis, riwayat pemeriksaan, data master ICD-10 dan tindakan, profil praktik, backup/restore, audit, distribusi installer, serta online auto update. Tarif satuan dan kalkulasi tagihan hanya digunakan bila klien memang menghendakinya; nominal pembayaran manual tetap menjadi kebutuhan dasar.

### 4.3 Persyaratan penggunaan nyata [G]

Validasi data klinis dan standar odontogram, SOP informed consent, pengesahan/koreksi rekam medis, perlindungan data, retensi, backup terpisah, mekanisme salinan rekam medis, dan integrasi SATUSEHAT sesuai ketentuan yang berlaku. Kebutuhan minimum tambahan hasil validasi harus disepakati, bukan diam-diam dihilangkan atau direka.

### 4.4 Di luar ruang lingkup rilis awal [O]

Inventaris, farmasi, manajemen pegawai, reservasi/antrean online, WhatsApp, portal pasien, pembayaran online, akuntansi, klaim asuransi/BPJS, AI klinis, mobile app, akses jarak jauh, sinkronisasi antarperangkat, multi-dokter dalam satu instalasi, dan multi-cabang. Periodontogram lengkap, ortodonti khusus, laporan lanjutan, lampiran foto/rontgen umum, serta cetak PDF terformat merupakan pengembangan terpisah, kecuali diperlukan untuk memenuhi SOP atau kewajiban penggunaan nyata.

## 5. Struktur navigasi dan halaman

| Menu | Tujuan | Isi utama |
|---|---|---|
| Dashboard | Memulai aktivitas dan melihat ringkasan | Statistik, akses cepat, pemeriksaan terbaru, draf |
| Data Pasien | Mengelola identitas pasien | Daftar, pencarian, registrasi, profil, riwayat kesehatan |
| Rekam Medis | Mengelola pemeriksaan | Daftar pemeriksaan, buat baru, lanjutkan draf, workspace enam bagian |
| Riwayat Pemeriksaan | Menemukan hasil pemeriksaan terdahulu | Histori global dan akses detail per pasien |
| Data Master | Menyediakan referensi pengisian | ICD-10, tindakan, tarif jika digunakan |
| Pengaturan | Mengatur dan menjaga aplikasi | Profil, keamanan, backup/restore, SATUSEHAT, audit, tema, versi dan pembaruan |

Login dan setup awal berada di luar sidebar. Detail pasien menautkan histori pasien ke sumber data yang sama dengan menu Riwayat Pemeriksaan. Tidak boleh ada salinan data pemeriksaan terpisah untuk masing-masing halaman. SATUSEHAT dan pembaruan tersedia dari Pengaturan; status penting boleh terlihat di area status aplikasi.

## 6. Enam fitur inti rekam medis

### 6.1 Identitas pasien dan riwayat kesehatan [K]

**Tujuan:** menyimpan identitas yang dapat digunakan kembali dan menyediakan informasi kesehatan penting sebelum pemeriksaan.

| Isian asli | Perilaku yang diharapkan |
|---|---|
| Dokter pelaksana | Diambil dari profil dokter yang melakukan pemeriksaan; nama lama tetap tercatat pada histori. |
| Nama | Dicatat saat registrasi dan dapat diperbarui dengan riwayat perubahan. |
| TTL/Umur | Tempat dan tanggal lahir; umur dihitung otomatis sesuai tanggal kunjungan. |
| Alamat | Alamat pasien. |
| NIK | Identitas pasien; validasi format bila tersedia, tanpa mengarang NIK jika tidak diketahui. |
| Agama | Isian sesuai data pasien dan kebutuhan yang sah. |
| Pekerjaan | Isian pekerjaan pasien. |
| Status | Dipertahankan; sementara diasumsikan status pernikahan, menunggu konfirmasi. |
| Nomor RM | Identitas rekam medis unik dalam satu praktik, dibuat otomatis atau mengikuti format yang disetujui. |
| Jenis | Umum sebagai nilai awal; makna dan pilihan lain dikonfirmasi. |
| Riwayat penyakit | Informasi penyakit terdahulu, ditinjau kembali saat kunjungan. |
| Riwayat alergi | Informasi alergi, dengan penanda yang terlihat sebelum tindakan. |

**Cara kerja:** dokter mencari nama, nomor RM, atau NIK. Jika pasien belum terdaftar, dokter membuat identitas baru. Sistem memeriksa kemungkinan duplikat dan tidak menggabungkan data otomatis. Pada pemeriksaan baru, identitas dan riwayat terbaru tampil secara otomatis. Dokter mengonfirmasi riwayat yang relevan untuk kunjungan tersebut.

**Hubungan:** Data Pasien menjadi titik awal Rekam Medis; setiap pasien dapat memiliki banyak pemeriksaan. Identitas dan riwayat yang digunakan saat pemeriksaan final dipertahankan sebagai konteks historis. Pembaruan profil tidak boleh mengubah makna catatan lama.

**Kebutuhan pendukung:** jenis kelamin, tanggal/jam kunjungan dan identitas praktik sesuai persyaratan rekam medis elektronik; kontak pasien jika diperlukan. Bedakan alergi tidak diketahui, tidak ada yang dilaporkan, dan ada alergi. Field wajib dan pengecualian ditetapkan bersama dokter.

**Penerimaan:** pasien baru terdaftar dengan nomor RM unik, pasien lama dapat ditemukan, usia dihitung benar, peringatan alergi terlihat, dan perubahan identitas tidak merusak histori.

### 6.2 Anamnesis, diagnosis dan rencana perawatan [K]

**Tujuan:** menyediakan ruang pencatatan hasil pemeriksaan dengan struktur S/O/A/P.

- Subjektif (S): keluhan dan informasi yang disampaikan pasien.
- Objektif (O): temuan pemeriksaan yang dicatat dokter.
- Diagnosis (A): kode dan nama diagnosis ICD-10 yang dipilih dokter.
- Rencana perawatan (P): rencana penanganan dan catatan yang relevan.

**Cara kerja:** dokter mengisi S dan O, dapat berpindah ke odontogram dan kembali tanpa kehilangan isian, mencari diagnosis berdasarkan kode/nama, lalu mencatat rencana perawatan. Sistem mendukung lebih dari satu diagnosis bila diperlukan, tetapi tidak memilih diagnosis secara otomatis. Referensi ICD-10 harus berasal dari sumber resmi/berizin, memiliki versi, dan tersedia offline.

**Hubungan:** temuan odontogram membantu dokter menentukan diagnosis; diagnosis dan rencana perawatan menjadi konteks informed consent, tindakan, dan tindak lanjut. Sistem tidak menyamakan rencana dengan tindakan yang telah dilakukan.

**Penerimaan:** seluruh komponen SOAP dapat disimpan dan dibaca kembali; pencarian ICD-10 berjalan offline; diagnosis dipilih dokter; perubahan master tidak menimpa catatan lama.

### 6.3 Odontogram interaktif [K]

**Tujuan:** memungkinkan dokter mencatat kondisi gigi secara visual, terstruktur, dan dapat dibandingkan antar-kunjungan.

**Cara kerja:** dokter membuka diagram gigi, memilih nomor gigi, memilih kondisi dan permukaan yang relevan, kemudian melihat perubahan simbol pada diagram. Dokter dapat menambah, mengoreksi, atau menghapus temuan pada draf. Pemeriksaan final mempertahankan kondisi yang tercatat saat kunjungan tersebut.

**Kebutuhan produk:**

- Penomoran FDI, dengan orientasi kanan/kiri pasien yang jelas.
- Target dukungan gigi permanen, sulung, dan campuran sesuai hasil validasi layanan dokter.
- Pemilihan permukaan gigi sesuai anatomi, bukan hanya menandai satu gigi dengan satu warna.
- Kemampuan mencatat beberapa temuan yang relevan pada satu gigi; contoh kategori seperti karies, tambalan, dan gigi hilang adalah ilustrasi, bukan kamus klinis final.
- Bedakan belum diperiksa, normal, dan kondisi abnormal; jangan menganggap gigi normal secara otomatis.
- Legenda simbol, catatan temuan, highlight gigi terpilih, dan navigasi yang mudah digunakan.
- Tampilan riwayat odontogram per kunjungan; penggunaan kondisi sebelumnya sebagai baseline harus dikonfirmasi dokter, tidak otomatis dianggap pemeriksaan baru.

**Hubungan:** odontogram adalah bagian dari kunjungan yang sama dengan SOAP, diagnosis, dan tindakan. Jika tindakan berkaitan dengan gigi tertentu, dokter dapat menautkannya. Odontogram lama tidak berubah ketika pemeriksaan baru dibuat.

**Penerimaan:** pemilihan gigi dan permukaan tepat, beberapa temuan dapat dicatat, perubahan satu gigi tidak mengubah gigi lain, simbol konsisten, dan hasil historis dapat dibuka kembali. Dokter harus memvalidasi diagram, simbol, terminologi, orientasi, serta kebutuhan data pemeriksaan rongga mulut sebelum produksi. Tidak ada penghitungan indeks klinis yang diklaim benar tanpa aturan tervalidasi.

### 6.4 Informed consent [K]

**Tujuan:** mendokumentasikan penjelasan serta keputusan persetujuan atau penolakan pasien terhadap tindakan medis.

**Cara kerja:** dokter memilih tindakan terkait, mencatat penjelasan yang diperlukan, menunjukkan informasi kepada pasien/wali, lalu mencatat keputusan dan bukti sesuai SOP. Tanda tangan pada layar merupakan opsi pengambilan bukti, bukan otomatis tanda tangan elektronik tersertifikasi.

**Kebutuhan produk:** nama tindakan, penjelasan indikasi/tujuan, manfaat, risiko dan alternatif sesuai SOP, identitas pemberi persetujuan, hubungan wali, waktu, dokter pemberi penjelasan, status keputusan, dan bukti yang dipersyaratkan. Mendukung penolakan, penarikan persetujuan, atau catatan tidak diperlukan jika sah menurut SOP. Tidak membuat persetujuan atau tanda tangan otomatis.

**Hubungan:** terhubung dengan pasien, kunjungan, dan tindakan yang dijelaskan. Tindakan yang memerlukan consent tidak boleh dianggap telah disetujui sebelum bukti sah dicatat. Keputusan lama tidak ditimpa ketika ada keputusan baru.

**Penerimaan:** isi persetujuan dapat ditampilkan sebelum konfirmasi, bukti dapat ditemukan kembali, penolakan tidak diperlakukan sebagai persetujuan, dan format/metode bukti diterima dokter sesuai ketentuan yang berlaku.

### 6.5 Tindak lanjut [K]

**Tujuan:** mencatat instruksi setelah pemeriksaan dan rencana pelayanan berikutnya.

**Cara kerja:** dokter mencatat rekomendasi, instruksi, dan tanggal kontrol jika diperlukan. Dokter dapat menyatakan tidak ada tindak lanjut bila sesuai kondisi. Jika kunjungan selanjutnya dibuat, catatan tindak lanjut sebelumnya dapat dilihat tanpa ditimpa.

**Hubungan:** berasal dari hasil pemeriksaan, rencana perawatan dan tindakan; terlihat pada detail pasien dan histori. Ringkasan kontrol dapat muncul pada dashboard bila tanggal tersedia. Tidak secara otomatis membuat reservasi, mengirim WhatsApp, atau menjadwalkan perawatan tanpa dokter.

**Penerimaan:** catatan dan tanggal tersimpan pada kunjungan yang tepat dan dapat ditemukan kembali saat pasien datang.

### 6.6 Tindakan dan nominal pembayaran [K]

**Tujuan:** mencatat tindakan yang benar-benar dilakukan serta nominal pembayaran pasien, bukan membangun sistem kasir atau akuntansi lengkap.

**Cara kerja:** dokter menambah satu atau beberapa tindakan, menentukan jumlah tindakan berupa bilangan bulat positif (1, 2, 3, dan seterusnya), serta mencatat nominal pembayaran dalam rupiah. Bila diperlukan, dokter memilih tindakan dari master atau memasukkan nama tindakan sesuai aturan praktik. Data tindakan terkait gigi dapat dicatat bila relevan.

**Mode dasar:** nominal pembayaran diisi manual sesuai kebutuhan asli klien. Sistem tidak mengarang tarif, total tagihan, atau status lunas jika data tagihan tidak ada. Nilai belum diisi dibedakan dari pembayaran nol.

**Mode tarif [O]:** jika disetujui, master tindakan memiliki tarif satuan. Sistem menghitung subtotal = jumlah × tarif satuan; total = jumlah subtotal. Tarif yang telah digunakan tidak berubah saat master diperbarui. Sisa/kelebihan dan status pembayaran hanya dihitung jika tagihan diketahui. Cicilan, pengembalian dana dan kuitansi terformat perlu persetujuan tambahan.

**Hubungan:** tindakan terhubung dengan pemeriksaan, diagnosis, odontogram jika relevan, dan consent. Pembayaran tercatat pada kunjungan dan tampil dalam ringkasan dashboard berdasarkan tanggal pembayaran. Pembayaran boleh dicatat terpisah dari pengesahan medis; pasien belum membayar tidak menghalangi penyimpanan catatan klinis.

**Penerimaan:** beberapa tindakan dapat dicatat tanpa data tertukar; jumlah dan nominal tervalidasi; pembayaran tidak tergandakan oleh klik berulang; perubahan dan pembatalan tercatat dengan alasan; histori medis tidak diubah hanya karena pembayaran dikoreksi.

## 7. Fitur pendukung produk

| Fitur | Perilaku dan hasil yang diharapkan |
|---|---|
| Setup awal dan login | Instalasi baru membuat profil praktik dan akun dokter; dokter menetapkan kredensial sendiri. Login/logout, penguncian sesi saat idle, pemulihan akun yang aman; login tidak memerlukan internet. |
| Dashboard | Total pasien, pemeriksaan hari ini, draf, nominal pembayaran hari ini, daftar pemeriksaan terbaru, akses cepat pasien/pemeriksaan baru. Grafik tren sederhana berdasarkan data nyata jika tersedia. |
| Data pasien | Pencarian cepat, daftar pasien, tambah/edit, detail, histori, informasi alergi. Deteksi kemungkinan duplikat; nonaktifkan bila perlu, tanpa menghapus riwayat yang wajib disimpan. |
| Rekam medis | Daftar pemeriksaan, buat pemeriksaan baru, lanjutkan draf, penyimpanan yang jelas, navigasi enam bagian, validasi dan finalisasi. |
| Riwayat pemeriksaan | Daftar global dan timeline per pasien, filter tanggal/status, detail setiap kunjungan, akses versi koreksi yang sah. |
| Data master | ICD-10 offline yang sah, referensi nama tindakan, tarif bila disetujui. Perubahan master tidak menulis ulang histori. |
| Pengaturan | Profil dokter dan praktik, keamanan, tema, backup/restore, audit, status database, integrasi SATUSEHAT, informasi versi, pembaruan aplikasi. |

Dashboard tidak menampilkan angka demo pada instalasi produksi. Hari dan tanggal menggunakan zona waktu praktik. Nominal pembayaran bukan laba atau pendapatan akuntansi. Data kosong menampilkan empty state yang informatif dan angka nol jika memang nol.

### 7.1 Workspace pemeriksaan

Halaman rekam medis adalah ruang kerja utama, bukan enam halaman yang tidak saling berhubungan. Bagian atas menampilkan identitas ringkas pasien, nomor RM, tanggal kunjungan, status draf/final, dan peringatan alergi jika relevan. Enam bagian dapat diakses melalui tab atau navigasi internal; dokter dapat bolak-balik sesuai alur klinis. Sediakan tombol simpan draf dan finalisasi yang jelas; perpindahan tab tidak menghilangkan input. Tampilkan indikator data tersimpan, belum tersimpan, atau gagal disimpan secara jujur.

## 8. Alur pengguna (user flow)

### 8.1 Penggunaan pertama

1. Dokter menjalankan installer Windows.
2. Aplikasi memasang dan menginisialisasi komponen lokal yang diperlukan.
3. Dokter membuat akun, mengonfirmasi identitas praktik, dan mengatur backup.
4. Dokter login dan masuk ke dashboard kosong yang siap digunakan.

### 8.2 Pemeriksaan rutin

```mermaid
flowchart TD
    A[Login dokter] --> B[Cari pasien]
    B --> C{Pasien ditemukan?}
    C -->|Tidak| D[Registrasi dan nomor RM]
    C -->|Ya| E[Buka profil dan histori]
    D --> E
    E --> F[Buat pemeriksaan baru]
    F --> G[Konfirmasi identitas dan riwayat kesehatan]
    G --> H[SOAP dan odontogram]
    H --> I[Diagnosis dan rencana perawatan]
    I --> J{Consent diperlukan?}
    J -->|Ya| K[Catat penjelasan dan keputusan]
    J -->|Tidak| L[Catat alasan sesuai SOP]
    K --> M{Disetujui?}
    M -->|Ya| N[Catat tindakan yang dilakukan]
    M -->|Tidak| O[Catat penolakan dan tindak lanjut]
    L --> N
    N --> O
    O --> P[Validasi dan finalisasi rekam medis]
    P --> Q[Catat pembayaran jika ada]
    P --> R[Antrean sinkronisasi jika berlaku]
    Q --> S[Histori dan dashboard]
```

Urutan klinis tidak memaksa dokter mengikuti wizard kaku. SOAP dan odontogram dapat diisi bergantian. Persetujuan yang diwajibkan tetap harus mendahului tindakan terkait. Pembayaran dapat dicatat sebelum atau setelah finalisasi sesuai keadaan. Pengecualian klinis yang sah hanya ditangani sesuai SOP yang terdokumentasi.

### 8.3 Pasien kembali berobat

Cari pasien → buka histori → tinjau alergi dan tindak lanjut sebelumnya → buat pemeriksaan baru → isi hasil pemeriksaan terbaru → simpan/finalisasi. Tidak membuat nomor RM baru untuk pasien yang sama.

### 8.4 Kondisi khusus

Jika pemeriksaan belum selesai, simpan draf dan lanjutkan nanti. Jika kunjungan dibatalkan, simpan alasan dan status; jangan membuang catatan tanpa jejak. Jika pemeriksaan final perlu diperbaiki, dokter membuat koreksi dengan alasan dan waktu. Jika internet mati, seluruh fitur internal tetap berjalan dan sinkronisasi menunggu koneksi.

## 9. Hubungan antarfitur

```mermaid
flowchart LR
    A[Profil dokter] --> C[Rekam medis per kunjungan]
    B[Identitas dan riwayat pasien] --> C
    D[Master ICD-10] --> E[SOAP dan diagnosis]
    F[Master tindakan] --> G[Tindakan dan pembayaran]
    C --> E
    C --> H[Odontogram]
    E --> I[Informed consent]
    H --> I
    I --> G
    E --> J[Tindak lanjut]
    G --> J
    C --> K[Riwayat pemeriksaan]
    C --> L[Dashboard]
    G --> L
    C --> M[Sinkronisasi SATUSEHAT sesuai kebutuhan]
```

Diagram adalah hubungan fungsi produk, bukan ERD atau representasi tabel. Tidak semua tindakan memerlukan consent tersendiri; kewajibannya mengikuti SOP.

| Hubungan | Aturan produk |
|---|---|
| Pasien → Pemeriksaan | Satu identitas dapat memiliki banyak kunjungan yang berbeda. |
| Pemeriksaan → SOAP, odontogram, consent, tindak lanjut, tindakan | Seluruh bagian terikat pada episode pelayanan yang tepat. |
| Data master → Pemeriksaan | Menyediakan pilihan, bukan mengganti keputusan dokter; perubahan referensi tidak mengubah fakta historis. |
| Odontogram → Diagnosis/tindakan | Temuan gigi tersedia sebagai konteks dokter; tidak membuat diagnosis/tindakan otomatis. |
| Consent → Tindakan | Persetujuan/penolakan dicatat dan diperiksa sesuai kebutuhan tindakan. |
| Tindakan/pembayaran → Dashboard | Ringkasan berasal dari catatan yang sah, tanpa duplikasi. |
| Pemeriksaan → Histori | Draf, final, batal, dan koreksi dapat dibedakan. |
| Pengaturan profil → Pemeriksaan | Profil digunakan untuk kunjungan baru tanpa mengganti identitas historis. |
| Backup/update → Seluruh data | Melindungi ketersediaan data; bukan menambah catatan medis atau mengirimnya ke GitHub. |

## 10. Aturan bisnis dan integritas data

1. Nomor RM unik per instalasi/praktik; identitas pasien tidak digandakan untuk setiap kunjungan.
2. Catatan harus memiliki dokter pelaksana dan waktu pelayanan yang dapat ditelusuri.
3. Draf dapat disunting; finalisasi memeriksa kelengkapan sesuai SOP dan menampilkan konfirmasi dokter.
4. Catatan final tidak boleh ditimpa atau dihapus diam-diam. Koreksi mempertahankan isi sebelumnya, siapa yang mengoreksi, waktu dan alasan. Versi koreksi yang belum disahkan tidak mengganti versi yang berlaku.
5. Status medis berbeda dari status pembayaran dan status sinkronisasi. Tidak boleh menyebut pemeriksaan selesai hanya karena pembayaran tercatat.
6. Catatan klinis adalah keputusan dokter, bukan hasil tebakan sistem. Nilai belum diketahui tidak boleh otomatis berubah menjadi normal atau tidak ada.
7. Dokter dapat mencatat penolakan consent atau tidak dilakukannya tindakan tanpa memalsukan catatan.
8. Perubahan master dan profil dokter tidak mengubah riwayat pemeriksaan final.
9. Data pasien yang dinonaktifkan tetap dapat ditemukan sesuai kewenangan dan ketentuan retensi.
10. Validasi mencegah input tidak masuk akal, transaksi ganda, pencatatan ke pasien yang keliru, dan kehilangan data saat navigasi atau restart.
11. Data contoh hanya digunakan di lingkungan pengujian, tidak ditanam pada instalasi produksi.
12. Tidak ada transfer otomatis data klinis selain integrasi yang disetujui dan sah.

## 11. Kebutuhan UI/UX

### 11.1 Arah desain

**Premium Modern Dental Desktop Application**, dengan inspirasi visual Sokudo, Linear, dan Raycast. Referensi tersebut digunakan sebagai arah estetika, bukan menyalin identitas atau aset mereka. Tampilan harus terasa seperti aplikasi desktop modern, bukan halaman browser atau template admin generik.

| Elemen | Ekspektasi |
|---|---|
| Layout | Desktop-first, sidebar ringkas/collapsible, area kerja utama luas, hierarki visual jelas |
| Window | Jendela mandiri tanpa address bar; title bar yang konsisten dengan Windows, minimize/maximize/close dan resizing |
| Warna | Clean Medical White (Light) dan Premium Charcoal (Dark), Dental Teal dan Soft Mint/Deep Mint sebagai aksen; permukaan netral, solid tanpa gradasi |
| Identitas visual | Logo gigi minimalis, aksen dental pada pilihan aktif dan aksi utama; odontogram sebagai identitas klinis. Tidak mendominasi sidebar atau panel dengan teal. |
| Tema | Light Mode default untuk keterbacaan klinis, Dark Mode dan Ikuti Sistem (tema Windows); seluruh halaman, login dan dialog update mendukung tema yang sama, preferensi tersimpan lokal |
| Tipografi | Inter atau Geist, ukuran nyaman dan kontras cukup |
| Ikon | Lucide, konsisten dan bermakna, dengan label/tooltip jika diperlukan |
| Komponen | Flat, minimalis, compact tetapi tidak sesak; border tipis seperlunya, tanpa shadow berlebihan |
| Interaksi | Transisi pendek, feedback penyimpanan, dialog konfirmasi tindakan penting, keyboard navigation |
| Aksesibilitas | Fokus keyboard terlihat, label formulir jelas, kondisi klinis tidak hanya dibedakan melalui warna |
| Bahasa | Indonesia yang profesional dan konsisten; istilah medis yang lazim tetap digunakan |

### 11.2 Ekspektasi visual halaman

| Halaman | Ekspektasi |
|---|---|
| Login/setup | Panel terpusat bergaya Sokudo, logo gigi dan branding BrinaDental ERM, tombol utama Dental Teal; ringkas, tanpa ilustrasi besar atau tampilan landing page. |
| Dashboard | Statistik sederhana, ruang kosong proporsional, akses cepat, tabel pemeriksaan terbaru. Hindari card berlebihan. |
| Data Pasien | Tabel compact yang mudah dipindai; pencarian cepat; formulir identitas terstruktur. |
| Rekam Medis | Workspace luas dengan identitas pasien, indikator draf, navigasi enam bagian, simpan/finalisasi yang mudah dijangkau. |
| Odontogram | Diagram menjadi pusat perhatian, legenda dan panel detail gigi, pemilihan permukaan mudah dan akurat. |
| Informed Consent | Dokumen dan keputusan mudah dibaca oleh pasien/wali; bukti persetujuan tampil sesuai SOP. |
| Riwayat | Timeline atau tabel yang jelas, filter dan detail kunjungan tanpa membuat catatan ganda. |
| Pengaturan | Navigasi kategori yang sederhana; bagian versi, backup, keamanan, dan pembaruan mudah ditemukan. |
| Dialog update | Terinspirasi dialog Sokudo: panel netral sesuai tema aktif, aksen Dental Teal, minimal, terpusat, versi dan perubahan jelas, tombol tunda dan perbarui, progress dan kesalahan informatif. |

### 11.3 Interaksi desktop

Mendukung shortcut yang aman untuk pencarian/penyimpanan, dialog pemilihan lokasi backup, dan peringatan ketika menutup aplikasi dengan perubahan belum tersimpan. Status database lokal dan status koneksi internet dibedakan. Aplikasi mengingat preferensi tema dan ukuran jendela bila memungkinkan. Jangan menampilkan tombol yang tidak bekerja atau status sukses palsu. Detail token warna, spacing, ukuran komponen, dan rancangan layar ditetapkan di DESIGN_SYSTEM.md terpisah.

## 12. Preferensi teknologi dan distribusi

Teknologi berikut adalah keputusan/preferensi pengembangan yang sudah dibahas, bukan rancangan implementasi terperinci.

| Aspek | Preferensi |
|---|---|
| Desktop shell | Electron |
| Framework aplikasi | Next.js + React |
| Bahasa | TypeScript |
| UI | Tailwind CSS, shadcn/ui, Lucide |
| Database utama | PostgreSQL lokal |
| Akses database | Prisma ORM |
| Form/validasi | React Hook Form dan Zod sebagai preferensi |
| Odontogram | SVG interaktif yang dapat merepresentasikan standar klinis |
| Bukti tanda tangan | Signature Pad/canvas sebagai opsi yang perlu validasi SOP |
| Installer | Electron Builder + NSIS, Windows .exe |
| Update | Electron Updater, GitHub Releases |
| Version control | Git dan GitHub; GitHub Actions untuk otomasi rilis bila diperlukan |

AI coding agent dapat memilih library pendukung yang sesuai dan mengusulkan alternatif jika diperlukan, tetapi perubahan platform, database, mode offline, dan distribusi harus disetujui terlebih dahulu. Tidak perlu API AI, hosting aplikasi, domain, atau cloud database untuk fungsi inti. Pemilihan versi komponen yang didukung dan pengujian kompatibilitas ditetapkan dalam technical design.

## 13. Persyaratan offline dan installer Windows

- Aplikasi berjalan sebagai jendela desktop mandiri, bukan membuka Chrome/Edge atau menampilkan localhost kepada dokter.
- Installer pertama berupa `BrinaDental-Setup-1.0.0.exe` (nama target), mengemas runtime dan komponen PostgreSQL yang kompatibel serta konfigurasi awal. Dokter tidak perlu memasang Node.js, PostgreSQL, Git, Docker, XAMPP, atau tools developer secara manual.
- Instalasi baru dapat dilakukan tanpa internet dengan paket lengkap; integrasi eksternal memerlukan koneksi dan kredensial sah. Hak administrator Windows mungkin diperlukan pada instalasi/pemeliharaan.
- Aplikasi, database, dan dokumen medis ditempatkan dengan pemisahan yang aman; data pengguna tidak berada di lokasi yang ditimpa installer.
- Setup tidak mereset database yang sudah ada. Uninstall tidak otomatis menghapus rekam medis. Penghapusan data hanya melalui proses yang sah dan disetujui.
- Dokter cukup mengeklik ikon BrinaDental ERM. Layanan lokal berjalan otomatis sesuai rancangan; tidak perlu membuka terminal.
- Jika database tidak tersedia, tampilkan pesan yang jelas dan opsi pemulihan, bukan membuat database kosong atau berpindah ke mock data diam-diam.
- Fungsi inti tetap berjalan offline setelah setup: login, pencarian, registrasi, pemeriksaan, pencatatan pembayaran, histori dan backup lokal.

## 14. Online Auto Update melalui GitHub Releases

**[P] Persyaratan rilis awal, bukan fitur opsional.** Data medis tetap lokal; paket aplikasi yang diperbarui didistribusikan secara online. BrinaDental ERM tidak memerlukan hosting aplikasi hanya untuk menyediakan update.

### 14.1 Pengalaman pengguna

1. Aplikasi mengecek versi terbaru saat dibuka dan secara berkala ketika internet tersedia; tersedia pula pemeriksaan manual dari Pengaturan.
2. Jika ada rilis stable yang kompatibel, tampilkan notifikasi dalam aplikasi, versi saat ini, versi terbaru, changelog, dan ukuran unduhan jika diketahui.
3. Dokter memilih unduh/perbarui atau nanti saja. Jangan memaksa restart di tengah pemeriksaan.
4. Tampilkan progress unduhan dan kondisi gagal/jaringan terputus. Pengguna dapat mencoba kembali.
5. Sebelum instalasi: pastikan tidak ada input yang belum disimpan, verifikasi paket, periksa ruang penyimpanan dan kompatibilitas, serta buat backup yang dapat dipulihkan.
6. Instal setelah konfirmasi pengguna dan izin Windows jika diperlukan. Jalankan pembaruan data secara aman jika ada perubahan struktur penyimpanan.
7. Setelah restart, tampilkan versi baru hanya jika proses benar-benar berhasil dan data dapat dibuka. Jika gagal, jangan menyatakan berhasil; gunakan proses pemulihan yang teruji.

Tidak ada instalasi otomatis diam-diam ketika dokter sedang bekerja. Jika tidak ada internet, aplikasi tetap normal dan status update menunjukkan offline/tidak dapat memeriksa, bukan selalu "terbaru". Pemeriksaan versi tidak memerlukan pengiriman identitas pasien.

### 14.2 Distribusi rilis

| Repository yang diusulkan | Fungsi |
|---|---|
| `brinadental` (private) | Source code dan pekerjaan development |
| `brinadental-releases` (public sebagai usulan awal) | Paket installer, metadata update, changelog dan aset distribusi |

Gunakan GitHub Releases sebagai tempat distribusi paket stable. Penomoran versi mengikuti pola major.minor.patch. Paket dapat berisi installer NSIS, metadata updater (misalnya `latest.yml`), dan blockmap jika diperlukan oleh versi tooling. Rilis publik dapat diunduh siapa saja; privasi repo source tidak membuat kode dalam installer kebal pemeriksaan. Jangan memasukkan credential, token GitHub, database pasien, atau data backup ke dalam rilis. Jika distribusi harus dibatasi, rancang autentikasi distribusi yang aman secara terpisah tanpa token rahasia tertanam di klien.

### 14.3 Keselamatan update

- Paket produksi harus memiliki mekanisme verifikasi keaslian penerbit dan integritas; gunakan code signing yang sesuai. Paket yang gagal diverifikasi tidak boleh dipasang.
- Backup sebelum update/migrasi harus berhasil; jika gagal, tunda instalasi dan beri instruksi.
- Pembaruan tidak boleh menghapus, mengganti, mengunggah, atau mereset database pasien.
- Pengembalian versi aplikasi dan pemulihan database harus kompatibel; jangan sekadar downgrade executable terhadap data yang sudah dimigrasikan. Prosedur recovery/rollback diuji sebelum rilis.
- Jika auto update tidak tersedia, installer manual yang sah tetap merupakan jalur pemulihan.

Kriteria: upgrade versi uji melalui GitHub Releases terdeteksi, dapat ditunda, diunduh, dipasang dengan aman, dan mempertahankan pasien, histori, consent, tindakan, pembayaran, serta konfigurasi. Pengujian mencakup offline, paket rusak, ruang disk kurang, backup gagal, migrasi gagal, dan update dengan draf aktif.

## 15. Keamanan, privasi, backup dan kepatuhan

Data rekam medis adalah data sensitif. Penggunaan database lokal tidak dengan sendirinya menjamin keamanan atau kepatuhan. Seluruh persyaratan berikut berlaku sebelum data pasien nyata digunakan.

| Area | Kebutuhan produk |
|---|---|
| Autentikasi | Akun lokal dengan kata sandi yang ditetapkan dokter, penyimpanan kredensial yang aman, proteksi percobaan login, penguncian sesi, dan pemulihan akun tanpa backdoor. |
| Akses | Seluruh data dan fungsi medis terlindungi oleh autentikasi dan pembatasan kewenangan; server/database lokal tidak terekspos ke jaringan tanpa kebutuhan. |
| Perlindungan data | Perlindungan akses file, enkripsi penyimpanan dan cadangan sesuai rancangan yang disetujui, koneksi eksternal aman; tidak menampilkan rahasia dalam log atau UI. |
| Audit | Catat akses dan perubahan yang relevan, finalisasi, koreksi, perubahan pembayaran, ekspor, backup/restore, dan pemeliharaan. Catatan audit terlindungi dari modifikasi sembarangan. |
| Integritas | Catatan final, bukti consent, versi historis, dan hubungan data tidak boleh rusak atau hilang ketika dilakukan koreksi, update, atau pemulihan. |
| Backup | Pencadangan berkala otomatis dan manual, status terakhir, informasi gagal, serta salinan terenkripsi di lokasi/media berbeda. Backup sebelum update merupakan persyaratan tambahan. |
| Restore | Dokter dapat memulihkan cadangan yang sah melalui alur terkontrol; verifikasi integritas, autentikasi ulang, konfirmasi dampak, dan pengujian hasil pemulihan. |
| Retensi | Ikuti masa simpan rekam medis elektronik yang berlaku; jangan menyediakan tombol hapus permanen catatan medis untuk penggunaan sehari-hari. |
| Salinan rekam medis | Sediakan proses akses/salinan yang sesuai kewenangan dan SOP. Format cetak/PDF umum ditetapkan setelah kebutuhan klien dan kewajiban salinan diperjelas. |
| Pemeliharaan | Akses developer hanya dengan izin, untuk tujuan yang jelas, tercatat, dan tanpa menyalin data pasien secara tidak sah. |
| Distribusi | Source code dan paket update tidak memuat data pasien, backup, kata sandi, private key, atau kredensial produksi. |

Usulan operasional backup: cadangan harian saat perangkat tersedia, pemberitahuan jika jadwal terlewat, serta backup sebelum update/restore yang berisiko. Frekuensi, lokasi terpisah, retensi cadangan, pengamanan kunci, dan prosedur pemulihan disetujui bersama dokter. Backup pada disk yang sama saja tidak cukup untuk mengatasi kehilangan atau kerusakan perangkat.

### 15.1 SATUSEHAT [G]

BrinaDental ERM dirancang agar rekam medis lokal tetap dapat digunakan ketika internet tidak tersedia. Namun, mode offline bukan pengecualian dari kewajiban integrasi yang berlaku untuk praktik mandiri dokter gigi. Permenkes No. 24 Tahun 2022 dan panduan SATUSEHAT menjadi acuan validasi. Peraturan tersebut juga mengatur retensi rekam medis elektronik sekurang-kurangnya 25 tahun sejak kunjungan terakhir pasien; periksa ketentuan terbaru dan penerapannya bersama pihak yang berwenang.

Persyaratan produk integrasi:

- Konfigurasi identitas praktik, dokter, dan kredensial SATUSEHAT melalui mekanisme resmi.
- Data kunjungan dan pelayanan gigi yang relevan dapat dipetakan sesuai playbook resmi; kebutuhan data minimum tambahan harus direview bersama dokter.
- Pengiriman menggunakan koneksi aman saat internet tersedia, tanpa menghambat pencatatan lokal jika layanan eksternal gagal.
- Tampilkan status belum dikonfigurasi, menunggu, berhasil, gagal, atau membutuhkan peninjauan sesuai keadaan nyata; sediakan mekanisme pengiriman ulang yang tidak menggandakan data.
- Kredensial tidak dibagikan lewat GitHub, log, installer publik, atau chat dukungan.
- Validasi registrasi, kelengkapan klinis, sandbox, akses produksi, dan pengiriman data yang berhasil merupakan gate penggunaan nyata. Jangan menyatakan sudah terintegrasi sebelum diverifikasi.

Fitur ini boleh dikerjakan setelah fondasi klinis dalam tahap development dengan data sintetis, tetapi tidak boleh dianggap selesai atau opsional untuk penggunaan resmi apabila diwajibkan. Pembaruan aplikasi melalui GitHub tidak sama dengan sinkronisasi SATUSEHAT; GitHub bukan penyimpanan rekam medis.

## 16. Persyaratan sistem dan kualitas

### 16.1 Target kompatibilitas

| Komponen | Target minimum awal | Rekomendasi |
|---|---|---|
| OS | Windows 11 x64 yang masih mendapat pembaruan keamanan | Windows 11 Home/Pro x64 yang didukung dan mutakhir |
| CPU | Intel Core i3/AMD setara yang kompatibel | Core i5/AMD setara |
| RAM | 4 GB (kandidat, harus diuji) | 8 GB atau lebih |
| Ruang kosong | 10 GB (kandidat, belum termasuk pertumbuhan data) | 30 GB atau lebih, sesuai volume data |
| Disk | HDD/SSD | SSD |
| Resolusi | 1366 × 768 | 1920 × 1080 atau lebih |
| Internet | Tidak diperlukan untuk fungsi inti | Tersedia untuk update dan integrasi |

Windows 7/8/8.1, Windows 32-bit, macOS, Linux, serta ARM64 tidak menjadi target rilis awal. Windows 10 tidak direkomendasikan untuk produksi; kompatibilitas khusus membutuhkan persetujuan dan pengujian, termasuk status dukungan keamanan perangkat. Spesifikasi ini merupakan target pengembangan, bukan hasil benchmark. RAM 4 GB tidak boleh dijanjikan sebagai minimum resmi sebelum uji pada perangkat sekelas target. Penyimpanan harus mencukupi untuk data, log, cadangan dan ruang sementara saat update.

### 16.2 Kualitas pengalaman pengguna

- Target awal pada komputer rekomendasi: dashboard/pencarian normal memberikan respons dalam sekitar dua detik pada dataset uji yang disepakati; operasi berat menampilkan progress dan tidak membekukan antarmuka. Ini target pengujian, bukan jaminan performa.
- Formulir, tabel, dialog, dan odontogram tetap dapat digunakan pada resolusi target dan pengaturan skala Windows yang umum; tidak ada tombol penting terpotong.
- Data yang telah berhasil disimpan dapat dibaca setelah restart normal dan setelah skenario pemulihan yang diuji.
- Kegagalan database, disk penuh, jaringan putus, dan update gagal memberikan pesan yang dapat ditindaklanjuti; tidak membuat data fiktif untuk menutupi error.
- Aplikasi dapat digunakan tanpa membuka terminal atau browser eksternal untuk aktivitas rutin.
- Tidak ada dependency runtime yang diam-diam mengharuskan internet untuk fitur offline, termasuk aset visual dan referensi ICD-10.

## 17. Acceptance criteria (kriteria penerimaan produk)

Semua pengujian development menggunakan data sintetis. Hasil harus dicatat sebagai lulus/gagal dengan bukti, bukan sekadar checklist yang dicentang tanpa pengujian.

| ID | Skenario | Hasil yang wajib diperoleh |
|---|---|---|
| AC-01 | Instalasi pada Windows bersih yang didukung | Installer memasang kebutuhan lokal, membuka jendela aplikasi, dan memungkinkan setup tanpa instalasi manual tools developer. |
| AC-02 | Setup untuk dua dokter berbeda pada dua instalasi | Masing-masing dapat mengatur profil sendiri; satu akun dokter per instalasi; tidak ada data/kredensial dokter sebelumnya yang terbawa dan tidak tersedia pendaftaran akun tambahan. |
| AC-03 | Login benar dan salah, logout, sesi terkunci | Hanya akun sah yang dapat mengakses data medis. |
| AC-04 | Registrasi pasien | Semua field asli tersedia, nomor RM unik, usia sesuai tanggal, kemungkinan duplikat ditangani. |
| AC-05 | Pasien lama berkunjung lagi | Identitas tampil otomatis; kunjungan baru dibuat tanpa menimpa kunjungan lama. |
| AC-06 | Isi SOAP, pindah tab, simpan dan buka kembali | S/O/A/P tetap utuh; kode ICD-10 bersumber sah dan dapat dicari offline. |
| AC-07 | Pilih gigi dan permukaan serta beberapa temuan | Diagram dan data benar sesuai validasi dokter; temuan tidak tertukar atau hilang. |
| AC-08 | Buka odontogram lama dan buat odontogram baru | Riwayat tetap sama; baseline sebelumnya hanya menjadi data baru setelah konfirmasi dokter. |
| AC-09 | Consent disetujui dan ditolak | Bukti/keputusan dapat ditelusuri; penolakan tidak dianggap persetujuan. |
| AC-10 | Catat tindak lanjut | Catatan dan tanggal, bila ada, tampil pada histori yang tepat. |
| AC-11 | Beberapa tindakan dan nominal pembayaran | Nama, jumlah, nominal tercatat benar; tidak mengarang tarif atau status lunas. |
| AC-12 | Perubahan pembayaran setelah finalisasi | Dicatat dan diaudit tanpa mengubah isi medis final. |
| AC-13 | Simpan draf, keluar dan lanjutkan | Draf tersimpan dan dapat dilanjutkan; status tidak keliru. |
| AC-14 | Finalisasi dan koreksi rekam medis | Catatan asli dipertahankan, koreksi dapat ditelusuri, versi aktif berubah hanya setelah pengesahan. |
| AC-15 | Histori pasien, filter, pencarian | Data pasien yang benar tampil; tidak ada kunjungan ganda atau tertukar. |
| AC-16 | Dashboard setelah perubahan data | Statistik dan pembayaran berasal dari catatan nyata; data kosong ditampilkan dengan tepat. |
| AC-17 | Internet diputus | Seluruh fungsi klinis inti tetap berjalan; status integrasi/update mencerminkan offline. |
| AC-18 | Restart komputer dan gangguan layanan database | Data tersimpan tetap tersedia; kegagalan layanan tampil jelas, tidak ada reset otomatis. |
| AC-19 | Backup dan restore | Data klinis, consent, pembayaran, konfigurasi dan histori pulih; proses diuji dengan cadangan terpisah. |
| AC-20 | Rilis versi baru di GitHub Releases | Notifikasi muncul dalam aplikasi, changelog terlihat, dan pengguna bisa menunda. |
| AC-21 | Update dari versi lama dengan data uji | Backup, verifikasi paket, migrasi dan restart berhasil; jumlah dan isi data sebelum/sesudah konsisten. |
| AC-22 | Update dengan pemeriksaan aktif, paket rusak atau backup gagal | Tidak ada restart paksa atau instalasi tidak aman; aplikasi menampilkan penanganan kegagalan. |
| AC-23 | Kegagalan migrasi/upgrade | Prosedur recovery yang diuji dapat memulihkan versi aplikasi dan data yang kompatibel. |
| AC-24 | Uninstall dan instal ulang dalam skenario pemeliharaan | Data medis tidak otomatis dihapus/ditimpa; pemulihan mengikuti prosedur aman. |
| AC-25 | Tema, resizing, resolusi dan keyboard | Antarmuka modern konsisten, seluruh formulir dapat diakses dan dibaca tanpa terpotong. |
| AC-26 | Audit, privasi dan distribusi | Aktivitas kritis dapat ditelusuri; paket publik bebas data pasien/rahasia; akses tanpa izin ditolak. |
| AC-27 | Validasi integrasi nasional | Kebutuhan resmi, akses, data klinis dan pengiriman yang diwajibkan telah diverifikasi untuk penggunaan nyata. |
| AC-28 | UAT bersama dokter | Alur pemeriksaan, formulir, odontogram, consent, hasil histori dan pengalaman desktop disetujui. |

Kriteria tambahan untuk mode tarif/cicilan, cetak, atau fitur opsional disusun jika fitur tersebut disetujui. Kelulusan prototipe UI tidak menggantikan kelulusan pengujian aplikasi yang menggunakan penyimpanan nyata.

## 18. Keputusan yang masih perlu dikonfirmasi

| Topik | Status / asumsi sementara |
|---|---|
| Identitas produk | BrinaDental ERM dipilih; tagline "Dental Records, Simplified." merupakan usulan branding; ketersediaan merek belum diverifikasi. |
| Perangkat klien | Satu komputer Windows 11 x64; spesifikasi aktual belum diperoleh. |
| Pengguna | Keputusan produk: satu role Dokter Gigi dan satu akun dokter per instalasi; produk dapat dipakai dokter lain melalui instalasi, profil, dan database lokal masing-masing. |
| Status / Jenis | Status diasumsikan status pernikahan; Jenis bernilai awal Umum. Makna dan pilihan harus dikonfirmasi. |
| Data minimum pasien | Field asli dipertahankan; tambahan seperti jenis kelamin, waktu kunjungan, kontak, serta kewajiban klinis dipastikan sesuai SOP. |
| Nomor RM | Format unik dan kebutuhan migrasi nomor/data lama belum ditetapkan. |
| Odontogram | Standar simbol/kondisi, kebutuhan dentisi anak/campuran, dan data klinis pendukung perlu persetujuan dokter. |
| Informed consent | Template, pihak yang menyetujui, metode bukti, kapan wajib, dan validitas hukum perlu konfirmasi. |
| Pembayaran | Mode tarif, tagihan, pengurangan, metode, dan cetak struk/kuitansi diminta dan diaktifkan 1 Desember 2026 (KEPUTUSAN #1–2). Cicilan tetap tidak digunakan. |
| Tindak lanjut | Catatan dan tanggal kontrol bila diperlukan; tidak ada sistem reservasi terpisah. |
| Cetak/ekspor | Format salinan medis dan kebutuhan cetak rutin perlu disepakati; mekanisme salinan yang diwajibkan harus dipenuhi. |
| Backup dan recovery | Media/lokasi terpisah, pemegang kunci, jadwal, serta SOP pemulihan belum disepakati. |
| SATUSEHAT | Status registrasi, akses, dan persyaratan integrasi praktik belum terverifikasi. |
| Distribusi update | GitHub Releases; repo publik merupakan usulan, akses terbatas dan lisensi produk dapat dibahas terpisah. |
| Maintenance | Biaya pemeliharaan, SLA, dukungan perangkat, dan tanggung jawab operasional diatur melalui kesepakatan terpisah. |

Pertanyaan ini tidak menghalangi pengembangan fondasi menggunakan data sintetis. Namun, jangan mengubah asumsi menjadi fakta klinis atau menyatakan sistem siap digunakan sebelum gate produksi selesai.

## 19. Batas dokumen dan instruksi bagi tim pengembang

PRD ini adalah sumber utama kebutuhan produk BrinaDental ERM. Dokumen lanjutan yang terpisah:

- `DESIGN_SYSTEM.md`: standar visual detail dan rancangan komponen/halaman.
- `TECHNICAL_DESIGN.md`: arsitektur, model data, relasi, API, keamanan, packaging, integrasi, dan strategi pemulihan.
- `IMPLEMENTATION_PLAN.md`: urutan pengerjaan, dependensi, pengujian, dan definisi selesai.

AI coding agent harus membaca PRD, mengidentifikasi kebutuhan yang belum terkonfirmasi, lalu menyusun technical design dan implementation plan untuk ditinjau sebelum coding. Jangan mengarang kode diagnosis, standar odontogram, daftar tarif, persetujuan pasien, atau data klinis. Jangan menambah modul di luar scope tanpa persetujuan. Jangan menggunakan mock data, penyimpanan browser, atau sekadar UI sebagai pengganti penyimpanan PostgreSQL nyata dalam implementasi produk. Buktikan hasil melalui pengujian.

Arah pengembangan secara umum: fondasi produk dan UI → fungsi pasien dan rekam medis → odontogram dan consent → histori dan pembayaran → keamanan dan backup → integrasi → installer/update → pengujian dan UAT. Ini urutan tingkat produk, bukan daftar task coding yang mengunci implementasi. Packaging akhir dilakukan setelah fungsi aplikasi berjalan, tetapi kebutuhan distribusi, keamanan, dan update harus diperhitungkan sejak awal.

## 20. Referensi resmi dan acuan

Sumber berikut digunakan untuk memeriksa kesesuaian arah produk, bukan untuk menyatakan bahwa aplikasi sudah patuh atau terintegrasi. Diakses 29 November 2026.

1. Kementerian Kesehatan RI. Permenkes Nomor 24 Tahun 2022 tentang Rekam Medis. https://peraturan.bpk.go.id/Details/245544/permenkes-no-24-tahun-2022
2. SATUSEHAT Platform. Pihak yang harus terintegrasi dengan SATUSEHAT. https://satusehat.kemkes.go.id/faq/platform/50c0fb80-1c3b-4bd2-bff1-119b51b96afe/siapa-yang-harus-terintegrasi-dengan-satusehat-platform
3. SATUSEHAT Platform. Playbook pelayanan gigi. https://satusehat.kemkes.go.id/platform/docs/id/interoperability/rawat-jalan-gigi/
4. SATUSEHAT Platform. Playbook resume medis rawat jalan. https://satusehat.kemkes.go.id/platform/docs/id/interoperability/rme-rawat-jalan/
5. electron-builder. Auto Update. https://www.electron.build/docs/features/auto-update/
6. electron-builder. NSIS. https://www.electron.build/docs/nsis/

---

**Ringkasan keputusan produk:** BrinaDental ERM adalah aplikasi ERM dokter gigi desktop modern, menggunakan database PostgreSQL lokal, dapat digunakan offline untuk pekerjaan inti, didistribusikan melalui installer Windows, dan menerima pembaruan online melalui GitHub Releases. Enam kebutuhan asli klien adalah pusat produk; seluruh fitur tambahan dibatasi pada kebutuhan pendukung, keamanan, pemeliharaan, dan persyaratan penggunaan nyata.
