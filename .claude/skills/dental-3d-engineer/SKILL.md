---
name: dental-3d-engineer
description: Panduan BrinaDental ERM untuk pekerjaan visual 3D gigi — aset GLB/glTF gigi dan rahang, ilustrasi gigi 3D di dashboard, odontogram 3D interaktif (FDI, permukaan, kondisi) yang disinkronkan dengan odontogram 2D, workflow Blender (termasuk lewat MCP), material enamel/gusi, pencahayaan, optimasi WebGL di Electron, dan validasi klinis aset. Gunakan saat diminta membuat, memeriksa, mengoptimasi, atau mengintegrasikan model gigi 3D, Three.js/React Three Fiber untuk odontogram, atau ilustrasi gigi 3D di aplikasi ini.
---

# Dental 3D Engineer — BrinaDental ERM

Skill ini mengatur cara membangun visual 3D gigi di BrinaDental ERM tanpa merusak arsitektur klinis yang sudah berjalan. Odontogram 2D dan data di PostgreSQL tetap sumber kebenaran; 3D hanya tampilan lain dari data yang sama.

## Aturan yang tidak boleh dilanggar

1. **Satu sumber data klinis.** Odontogram 3D membaca dan menulis lewat service yang sudah ada di `src/server/pemeriksaan/odontogram.ts` (`ambilOdontogram`, `aturStatusGigi`, `tambahTemuan`, `ubahCatatanTemuan`, `hapusTemuan`). Jangan membuat tabel, store, atau cache klinis baru untuk 3D.
2. **Renderer terpisah dari logika bisnis.** Komponen 3D hanya menerima props (gigi, temuan, kamus kondisi, pilihan) dan memancarkan event (`onPilihGigi`, `onPilihPermukaan`). Validasi FDI, dentisi, dan permukaan tetap memakai `src/lib/odontogram.ts`.
3. **Fallback 2D wajib.** Bila WebGL tidak tersedia, konteks hilang, atau pengguna memilih, odontogram 2D (`src/components/odontogram/`) tetap dipakai tanpa kehilangan fungsi. 3D tidak boleh menjadi satu-satunya jalan untuk mencatat temuan.
4. **Offline dan lokal.** Semua aset (GLB, tekstur, environment, decoder Draco/Meshopt) dibundel lokal. Tidak ada CDN, HDRI unduhan, atau telemetri.
5. **Keselamatan klinis.** Jangan mengarang anatomi atau standar klinis. Model generik bukan hasil pemindaian pasien dan harus diberi label begitu. Jangan membuat diagnosis otomatis dari geometri atau warna. Setiap aset wajib punya sumber dan lisensi tercatat. Tandai kebutuhan yang perlu validasi dokter gigi.
6. **Tidak mengganggu kerja klinis.** Render sesuai kebutuhan (on-demand), hentikan saat tidak terlihat, bebaskan GPU saat unmount, dan jangan memblokir input formulir.
7. **Persetujuan sebelum integrasi.** Integrasi ke aplikasi utama, dependency baru (`three`, `@react-three/fiber`, `@react-three/drei`), dan perubahan desain memerlukan persetujuan pemilik proyek. `DESIGN_SYSTEM.md` melarang grafik 3D dan ilustrasi besar di login; ilustrasi dashboard harus disetujui dulu.

## Alur kerja

1. **Pahami permintaan.** Ilustrasi dashboard, odontogram 3D, atau pekerjaan aset? Baca referensi yang relevan di bawah, bukan semuanya.
2. **Aset.** Cari atau buat model → catat sumber dan lisensi → normalisasi di Blender (skala, orientasi, penamaan) → `scripts/validate-model.py` → `scripts/optimize-model.py` bila melewati anggaran → validasi ulang.
3. **Renderer.** Bangun di sandbox atau halaman uji terlebih dahulu dengan data sintetis. Pastikan frameloop on-demand, dispose, dan fallback 2D bekerja.
4. **Integrasi.** Hanya setelah disetujui: komponen client-only, dimuat lazy, memakai kontrak data yang sama dengan 2D.
5. **Uji.** Ikuti `references/testing-checklist.md`; laporkan apa yang tidak dapat diverifikasi (mis. GPU tertentu).

## Referensi

| Berkas | Isi |
|---|---|
| `references/threejs-development.md` | Arsitektur renderer, R3F di Next.js 16 + Electron, lifecycle, picking, kamera |
| `references/dental-anatomy.md` | Notasi FDI, dentisi, permukaan, dan batas klaim anatomi |
| `references/dental-asset-standards.md` | Konvensi nama node, skala, anggaran poligon/tekstur, metadata sumber & lisensi |
| `references/odontogram-integration.md` | Pemetaan data 2D ↔ 3D, event, sinkronisasi, fallback |
| `references/blender-workflow.md` | Workflow Blender 5.2 dan MCP (resmi 9876, komunitas 9877), ekspor GLB |
| `references/materials-and-lighting.md` | Material enamel/gusi, pencahayaan studio lokal, token warna Light/Dark |
| `references/desktop-performance.md` | WebGL di Electron/Windows, memori GPU, on-demand rendering, context loss |
| `references/clinical-validation.md` | Daftar validasi dokter gigi dan larangan klinis |
| `references/testing-checklist.md` | Uji fungsional, visual, aksesibilitas, kinerja, regresi |

## Skrip

Skrip dijalankan dengan Python bawaan Blender (tidak perlu paket tambahan):

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python .claude\skills\dental-3d-engineer\scripts\validate-model.py -- model.glb --dentisi PERMANEN --laporan hasil.json
```

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python .claude\skills\dental-3d-engineer\scripts\optimize-model.py -- model.glb model.opt.glb --maks-segitiga 120000 --kompresi meshopt
```

`validate-model.py` keluar dengan kode 1 bila ada kesalahan (nama FDI tidak sah, metadata lisensi tidak ada, geometri tidak manifold, melewati anggaran). `optimize-model.py` melaporkan jumlah segitiga dan ukuran sebelum/sesudah.

## Skill terkait

Gunakan skill Three.js yang terpasang di proyek untuk detail API: `threejs-r3f`, `threejs-scene`, `threejs-assets`, `threejs-interaction`, `threejs-materials`, `threejs-lighting`, `threejs-performance`, `threejs-testing`, `threejs-debugging`, `threejs-accessibility`. Skill ini menambahkan aturan domain gigi dan arsitektur BrinaDental di atasnya.
