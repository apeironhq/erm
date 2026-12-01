# Aset 3D: gigi-molar

| Butir | Isi |
|---|---|
| Berkas | `public/ilustrasi/gigi-molar.webp` (960 × 960, WebP dengan alpha, ±20 KB) |
| Sumber | Dibuat oleh proyek BrinaDental ERM di Blender 5.2.1 dari kode `scripts/aset-3d/gigi-molar.py` (metaball → remesh voxel → corrective smooth → decimate → subdivision), dirender Cycles 192 sampel dengan denoise |
| Lisensi | Milik proyek; tidak memakai model, tekstur, atau HDRI pihak ketiga |
| Bentuk | Ilustrasi generik molar pertama mandibula: lima tonjol (tiga bukal, dua lingual) dengan alur sentral dan bukal/lingual, penyempitan servikal, batang akar, dua akar (mesial dan distal) dengan furkasi |
| Material | Enamel gading (subsurface halus, coat tipis), akar sementum hangat dan matte, bump noise halus |
| Pencahayaan | Area light kunci, isi, tepi bernuansa mint, dan bawah; latar transparan |
| Penggunaan | Kartu sapaan Dashboard saja, dekoratif (`alt=""`) |
| Status klinis | Generik, bukan anatomi pasien, tidak dipakai untuk pencatatan; `divalidasi_dokter: false` |

Membuat ulang:

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python scripts\aset-3d\gigi-molar.py -- "$PWD\molar.png" 1200 192
```

Lalu potong margin transparan, beri ruang 10%, ubah ke 960 × 960 WebP kualitas 90.
