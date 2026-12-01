# Material dan Pencahayaan

## Warna dan tema (dari `DESIGN_SYSTEM.md`)

| Token | Light | Dark | Pemakaian 3D |
|---|---|---|---|
| `primary` (Dental Teal) | `#087E80` | `#65D6CC` | indikator gigi terpilih, fokus |
| `surface-selected` (Soft/Deep Mint) | `#E2F1EF` | `#203B39` | latar panel/kartu di belakang kanvas, bukan warna gigi |
| Latar | Clean Medical White | Premium Charcoal | kanvas transparan (`alpha: true`) agar mengikuti latar halaman |

- Baca warna dari CSS variable saat runtime (`getComputedStyle(document.documentElement)`) dan perbarui saat tema berubah; jangan menulis hex di komponen.
- Warna kondisi klinis selalu dari `master_kondisi_gigi.warna`, bukan palet baru.
- Tidak ada gradient dekoratif, glow, bloom, atau partikel. Grafik tetap 2D (Recharts) sesuai DESIGN_SYSTEM.

## Material

| Bagian | Three.js | Parameter awal (sesuaikan secara visual, bukan klaim optik klinis) |
|---|---|---|
| Enamel | `MeshPhysicalMaterial` | warna putih gading hangat, `roughness` 0,3–0,45, `clearcoat` 0,2–0,4, `clearcoatRoughness` 0,3; tanpa transmission (mahal dan tidak perlu) |
| Gusi | `MeshStandardMaterial` | merah muda lembut tidak jenuh, `roughness` 0,6–0,7 |
| Gigi terpilih | material enamel + `emissive` teal rendah atau outline | jangan mengubah warna dasar sehingga kondisi tetap terbaca |
| Gigi hilang/tidak dipilih | `opacity` 0,15–0,3 dengan `transparent: true`, `depthWrite: false` | hanya bila memang dibutuhkan |

- `renderer.outputColorSpace = SRGBColorSpace`; warna hex dari CSS dikonversi lewat `Color.setStyle` (sudah dikelola ColorManagement).
- Tone mapping `NeutralToneMapping` atau `ACESFilmicToneMapping` dengan exposure ±1; pilih satu dan konsisten untuk Light/Dark.
- Bagikan instance material untuk status yang sama; buat material per kondisi sekali (cache by warna), jangan per frame.

## Pencahayaan studio tanpa aset eksternal

- Environment: `RoomEnvironment` + `PMREMGenerator` (dibundel di three/examples), dibuat sekali lalu dispose generator.
- Tambah satu `DirectionalLight` kunci dari kanan atas depan dan `HemisphereLight` lemah; tanpa bayangan real-time (gunakan contact shadow statis atau tanpa bayangan).
- Dark mode: turunkan exposure sedikit dan naikkan rim light tipis agar siluet terbaca pada charcoal.
- Uji kontras: nomor gigi dan simbol kondisi harus terbaca di kedua tema.

## Ilustrasi dashboard

- Satu model gigi/rahang sederhana, sudut tiga-perempat, tanpa animasi atau rotasi sangat pelan yang berhenti saat `prefers-reduced-motion`.
- Bisa dirender statis (gambar) dari Blender bila interaktivitas tidak dibutuhkan — lebih hemat GPU. Sediakan versi Light dan Dark.
- Tidak menggambarkan kondisi penyakit (karies, dsb.) agar tidak terbaca sebagai informasi klinis.
