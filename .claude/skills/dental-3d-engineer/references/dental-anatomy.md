# Anatomi dan Notasi Gigi — Batas yang Boleh Diklaim

## Notasi FDI (ISO 3950) — yang dipakai aplikasi

- Dua digit: digit pertama kuadran, digit kedua posisi dari garis tengah.
- Gigi permanen: kuadran 1 (kanan atas pasien), 2 (kiri atas), 3 (kiri bawah), 4 (kanan bawah); posisi 1–8. Total 32: 11–18, 21–28, 31–38, 41–48.
- Gigi sulung: kuadran 5–8 dengan urutan yang sama; posisi 1–5. Total 20: 51–55, 61–65, 71–75, 81–85.
- Kanan/kiri adalah sisi **pasien**. Pada tampilan depan, kuadran 1 dan 4 tampil di kiri layar.
- Sumber kebenaran di kode: `src/lib/odontogram.ts` (`isFdiValid`, `isSulung`, `kuadran`, `isRahangAtas`, `isKananPasien`, `isAnterior`, `daftarGigi(dentisi)`). Jangan menulis ulang aturan ini di kode 3D.

## Dentisi di aplikasi

`PERMANEN`, `SULUNG`, `CAMPURAN` (enum `Dentisi`). Odontogram 3D harus dapat menampilkan gigi yang valid untuk dentisi yang dipilih (`gigiValid(fdi, dentisi)`). Aset yang hanya memuat 32 gigi permanen tidak cukup untuk sulung/campuran; tampilkan fallback 2D untuk gigi yang tidak ada di aset dan sebutkan keterbatasannya.

## Permukaan di aplikasi

| Kode | Arti | Catatan |
|---|---|---|
| `M` | Mesial | menghadap garis tengah lengkung |
| `D` | Distal | menjauhi garis tengah |
| `O_I` | Oklusal / Insisal | oklusal untuk posterior, insisal untuk anterior |
| `B_L` | Bukal / Labial | sisi pipi/bibir |
| `L_P` | Lingual / Palatal | lingual di rahang bawah, palatal di rahang atas |
| `UTUH` | Seluruh gigi | temuan yang berlaku untuk gigi utuh |

Label tampilan memakai `labelPermukaan(fdi, kode)` dan `singkatanPermukaan` dari `src/lib/odontogram.ts` sehingga 2D dan 3D konsisten.

## Yang tidak boleh diklaim tanpa validasi dokter gigi

- Bentuk mahkota/akar, jumlah akar, ukuran, atau proporsi dari model generik sebagai representasi pasien.
- Batas permukaan pada mesh (di mana mesial berakhir dan oklusal dimulai) — harus divalidasi pada aset yang dipakai.
- Kode terminologi (SNOMED, kode kondisi SATUSEHAT) untuk kondisi gigi — lihat `docs/SATUSEHAT-KEBUTUHAN-DATA.md`.
- Warna kondisi klinis selain yang ditentukan `master_kondisi_gigi` (dokter yang menetapkan kamus).

Bila ragu, tulis "perlu validasi dokter gigi" alih-alih mengisi detail anatomi.
