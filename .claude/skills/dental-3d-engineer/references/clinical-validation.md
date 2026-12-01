# Validasi Klinis Visual 3D

## Larangan

- Tidak ada diagnosis otomatis: 3D tidak menyimpulkan kondisi dari bentuk, warna, atau foto.
- Tidak menyatakan model generik sebagai anatomi pasien. Tampilkan keterangan "Model ilustrasi, bukan hasil pemindaian pasien" di dekat kanvas odontogram 3D.
- Tidak menambah kondisi, warna, atau simbol klinis di luar `master_kondisi_gigi`.
- Tidak menampilkan data versi lain seolah versi aktif; versi DIGANTIKAN diberi tanda seperti di 2D.
- Tidak menyembunyikan temuan yang tidak bisa digambar di 3D: daftar temuan di panel tetap lengkap.

## Perlu divalidasi dokter gigi sebelum 3D dipakai untuk pencatatan

| Butir | Bukti yang diminta |
|---|---|
| Kesesuaian nomor FDI dengan posisi gigi pada model (kanan/kiri pasien) | Tangkapan layar tampilan depan dan oklusal dengan label |
| Batas permukaan M, D, O/I, B/L, L/P pada setiap jenis gigi (bila sub-mesh permukaan dipakai) | Tangkapan layar per jenis gigi |
| Model sulung dan campuran (bila ada) | Tangkapan layar dentisi sulung dan campuran |
| Keterbacaan warna/simbol kondisi di Light, Dark, kontras tinggi | Tangkapan layar ketiga mode |
| Pernyataan bahwa 3D hanya tampilan dan 2D tetap acuan | Persetujuan tertulis |
| Ilustrasi dashboard tidak memberi kesan informasi klinis | Persetujuan desain |

Catat hasil validasi di laporan tahap (`tests/evidence/`) dan perbarui `divalidasi_dokter` pada metadata aset hanya setelah disetujui.

## Aset

- Setiap aset: sumber, pembuat, lisensi, atribusi, tanggal, dan apakah generik — di `extras` GLB dan `docs/aset-3d/`.
- Lisensi non-komersial, tanpa lisensi, atau "editorial use only" tidak boleh dipakai.
- Data pasien (foto, scan intraoral) tidak pernah dijadikan aset aplikasi atau dikirim ke layanan pembuat model.
