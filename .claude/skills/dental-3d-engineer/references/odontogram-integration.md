# Integrasi Odontogram 3D dengan Odontogram 2D

## Kontrak yang sudah ada (jangan diubah tanpa persetujuan)

- Data: `DataOdontogram` dari `ambilOdontogram(versiId)` di `src/server/pemeriksaan/odontogram.ts`
  - `dentisi: Dentisi | null`
  - `gigi: { fdi, status: StatusGigi }[]` — `BELUM_DIPERIKSA | NORMAL | ADA_TEMUAN`
  - `temuan: TemuanGigi[]` — `{ id, fdi, permukaan: M|D|O_I|B_L|L_P|UTUH, kondisiId, kondisiKode, kondisiNama, catatan, dariBaseline }`
- Kamus: `KondisiGigi[]` dari `kamusKondisi()` — `{ id, kode, nama, cakupan: GIGI|PERMUKAAN, simbol, warna, singkatan, aktif, sintetis }`. Warna dan simbol ditetapkan dokter di Data Master.
- Mutasi (hanya untuk versi DRAF, lewat server action yang sudah ada): `pilihDentisi`, `aturStatusGigi`, `tambahTemuan`, `ubahCatatanTemuan`, `hapusTemuan`, `salinBaseline`.
- Komponen 2D: `DiagramOdontogram` di `src/components/odontogram/diagram.tsx` dengan props `dentisi`, `status`, `temuan`, `kondisi`, `terpilih: { fdi, permukaan } | null`, `onPilih(fdi, permukaan)`, `kontrasTinggi`, `zoom`, `label`.

## Prinsip

1. Odontogram 3D menerima **props yang sama** dengan `DiagramOdontogram` (atau bentuk turunan murni darinya) dan memanggil `onPilih` yang sama. State `terpilih` dimiliki induk, sehingga 2D dan 3D selalu menunjuk gigi/permukaan yang sama.
2. Panel detail, tambah/ubah/hapus temuan, dan validasi tetap di panel yang sudah ada (`panel-gigi.tsx`). 3D tidak punya form sendiri.
3. Data versi FINAL dan DIGANTIKAN hanya dibaca; 3D tidak boleh menyediakan jalur mutasi untuk versi terkunci.
4. Tidak ada salinan data: tidak ada `localStorage`, IndexedDB, atau tabel baru untuk odontogram 3D. Preferensi tampilan (2D/3D, sudut kamera) boleh disimpan sebagai preferensi UI lokal, bukan data klinis.

## Pemetaan tampilan

| Data | Tampilan 3D |
|---|---|
| `status = BELUM_DIPERIKSA` | material netral, tanpa penekanan |
| `status = NORMAL` | material enamel standar |
| `status = ADA_TEMUAN` | tampilkan temuan; tanpa temuan cakupan GIGI, gunakan penanda netral |
| Temuan `UTUH` / kondisi cakupan GIGI | warna `kondisi.warna` pada seluruh mesh gigi + simbol/singkatan di label |
| Temuan permukaan | warna pada sub-mesh `gigi_<FDI>__<KODE>` bila aset mendukung; bila tidak, penanda di gigi + daftar permukaan di panel |
| `dariBaseline` | gaya yang sama dengan 2D (mis. lebih redup) agar konsisten |
| Gigi tidak valid untuk dentisi | disembunyikan |
| Gigi valid tetapi tidak ada di aset | tidak dapat dipilih di 3D; tombol 2D tetap tersedia |

Warna tidak boleh menjadi satu-satunya pembeda (`DESIGN_SYSTEM.md`): sediakan label nomor, simbol/singkatan kondisi, dan legenda yang sama dengan 2D. Mode kontras tinggi 2D (`kontrasTinggi`) harus punya padanan di 3D.

## Pilihan dan aksesibilitas

- Pilihan gigi: klik (bukan drag), tombol keyboard, dan daftar tombol tersembunyi per gigi dengan `aria-pressed`, sama seperti 2D.
- Setelah memilih, tampilkan teks eksplisit dari panel yang sudah ada.
- Indikator pilihan memakai outline/emissive Dental Teal yang berbeda dari warna kondisi.

## Fallback

- Deteksi WebGL sebelum memuat bundle 3D; gagal → tetap 2D dengan pesan singkat.
- Context loss saat berjalan → kembali ke 2D tanpa kehilangan pilihan.
- Toggle "Tampilan 2D / 3D" di header odontogram; default tetap 2D sampai 3D divalidasi.

## Ilustrasi dashboard

Ilustrasi 3D di dashboard tidak membaca data pasien dan bukan odontogram. Statis/semi-statis (rotasi pelan opsional yang berhenti dengan `prefers-reduced-motion`), dimuat lazy setelah konten utama, dan dapat dimatikan. Perlu persetujuan desain terlebih dahulu.
