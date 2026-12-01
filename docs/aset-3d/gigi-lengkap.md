# Aset 3D: gigi-lengkap

| Butir | Isi |
|---|---|
| Berkas | `public/model/gigi-lengkap.glb` (±1,2 MB, kompresi Meshopt, ±120 rb segitiga) |
| Sumber | Dibuat prosedural oleh proyek BrinaDental ERM di Blender 5.2 dari `scripts/aset-3d/gigi-lengkap.py` |
| Lisensi | Milik proyek; tanpa model, tekstur, atau HDRI pihak ketiga |
| Isi | 32 gigi permanen bernama `gigi_<FDI>` (11–48) dan `gusi_atas`, `gusi_bawah`, dengan warna verteks enamel dan gusi |
| Gambar sudut | `public/ilustrasi/sudut-{depan,serong,samping,oklusal}.webp` dari `scripts/aset-3d/sudut-gigi.py` |
| Validasi | `validate-model.py --dentisi PERMANEN` lulus; satu peringatan: belum divalidasi dokter gigi |
| Penggunaan | Kartu "Model gigi 3D" di Dashboard dan tampilan 3D odontogram |
| Status klinis | Ilustrasi generik, bukan anatomi pasien, bukan dasar diagnosis |

## Versi 2 (30 November 2026)

- Mahkota dibangun parametrik per jenis gigi (insisif, kaninus, premolar, molar atas/bawah): leher gigi menyempit, permukaan labial cembung, tepi insisal tipis, tonjol dan fisura oklusal.
- Susunan rahang: lengkung atas lebih lebar (overjet), inklinasi labial gigi anterior, kurva Spee pada rahang bawah, titik kontak rapat tanpa celah tengah.
- Gusi berupa satu lapisan melengkung mengikuti garis leher gigi, tepi berbentuk scallop dengan papila membulat, tonjolan akar (juga), dan tekstur bintik halus.
- Warna verteks: enamel bergradasi kekuningan di leher, gading di tengah, sedikit translusen di insisal; gusi koral di tepi menuju merah muda tua di dasar.
- Normal permukaan gigi diperbaiki (matriks penempatan sebelumnya mencerminkan mesh sehingga gigi tampak kopong dari atas).
- Di aplikasi: material enamel dengan clearcoat dan IOR 1,62, gusi dengan sheen lembap, lampu studio (kunci hangat dari samping, isi dingin, isi depan, rim, hemisfer lembut), bayangan lunak di bawah model, dan jarak kamera disesuaikan dengan kartu.

Bukti: `tests/evidence/model-3d-sebelum-sesudah.png`, `tests/evidence/model-3d-dashboard.png`, `tests/evidence/model-3d-sudut.png`, `tests/evidence/model-3d-gelap.png`.

Membuat ulang:

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python scripts\aset-3d\gigi-lengkap.py -- "$PWD\gigi.glb" "$PWD\pratinjau.png"
```

Lalu jalankan `optimize-model.py --maks-segitiga 120000 --kompresi meshopt` dan `validate-model.py --dentisi PERMANEN` dari skill `dental-3d-engineer`, salin hasilnya ke `public/model/gigi-lengkap.glb`, dan buat ulang gambar sudut dengan `scripts\aset-3d\sudut-gigi.py`.
