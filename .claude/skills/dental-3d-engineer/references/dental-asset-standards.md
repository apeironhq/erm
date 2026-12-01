# Standar Aset 3D Gigi

## Format

- glTF 2.0 biner (`.glb`), satu berkas per kegunaan (mis. `odontogram-permanen.glb`, `odontogram-sulung.glb`, `ilustrasi-gigi.glb`).
- Satuan meter, sumbu Y ke atas (default ekspor glTF dari Blender), +Z menghadap kamera tampilan depan.
- Transform di-apply (skala 1, rotasi 0) sebelum ekspor; origin tiap gigi di pusat mahkota agar fokus kamera dan label tepat.

## Konvensi nama node

| Node | Pola | Contoh |
|---|---|---|
| Gigi | `gigi_<FDI>` | `gigi_11`, `gigi_85` |
| Permukaan (opsional) | `gigi_<FDI>__<KODE>` dengan KODE ∈ `M D O_I B_L L_P` | `gigi_36__O_I` |
| Gusi | `gusi_atas`, `gusi_bawah` | |
| Lain-lain | awali `hias_` (tidak dapat dipilih) | `hias_lidah` |

- FDI harus lolos aturan `src/lib/odontogram.ts`. Gigi yang tidak ada di aset dianggap tidak didukung, bukan "hilang".
- Bila memakai model `@oozkul/dental-3d` (node bernama `11`…`48`, `gums_upper`, `gums_lower`), buat lapisan pemetaan nama, jangan mengganti konvensi aplikasi.

## Metadata wajib (glTF `extras` pada scene atau node root)

```json
{
  "sumber": "nama pembuat / URL halaman aset",
  "lisensi": "SPDX, mis. CC-BY-4.0, MIT, CC0-1.0",
  "atribusi": "teks atribusi bila lisensi mewajibkan",
  "dibuat": "2026-11-30",
  "generik": true,
  "divalidasi_dokter": false
}
```

Simpan juga salinan informasi ini di `docs/aset-3d/<nama>.md` bersama bukti lisensi. Aset tanpa lisensi yang jelas atau berlisensi non-komersial (mis. CC-BY-NC) tidak boleh dipakai di aplikasi komersial.

## Anggaran (desktop Windows, iGPU kelas menengah)

| Kegunaan | Segitiga | Tekstur | Ukuran GLB |
|---|---|---|---|
| Ilustrasi dashboard | ≤ 60.000 | ≤ 2 × 1024² | ≤ 1,5 MB |
| Odontogram 32 gigi + gusi | ≤ 120.000 | tanpa tekstur atau ≤ 2048² atlas | ≤ 3 MB |
| Odontogram 52 gigi (permanen + sulung) | ≤ 180.000 | idem | ≤ 4 MB |

- Material sebaiknya faktor (warna/roughness) tanpa tekstur; kondisi klinis dipetakan ke warna material runtime, bukan dipanggang ke tekstur.
- Kompresi: Meshopt (decoder kecil, cepat) disarankan; Draco hanya bila ukuran sangat penting. Decoder dibundel lokal.
- Mesh gigi manifold, tanpa face ganda/terbalik; normal halus pada enamel.

## Sumber aset

- Utamakan aset buatan sendiri (Blender) atau prosedural berlisensi jelas (mis. model `@oozkul/dental-3d`, MIT).
- Repositori model pihak ketiga (Sketchfab, dsb.) hanya setelah lisensi diperiksa manual oleh manusia; integrasi aset eksternal di Blender MCP komunitas dimatikan secara default dan tetap dimatikan.
- Jangan memakai hasil pemindaian intraoral pasien sebagai aset aplikasi.
