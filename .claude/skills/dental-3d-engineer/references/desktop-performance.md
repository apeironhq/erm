# Kinerja WebGL di Electron (Windows)

## Target

- Tidak ada render saat diam: jumlah frame tidak bertambah dalam 2 detik tanpa interaksi.
- Interaksi kamera ≥ 50 fps di iGPU kelas menengah; input formulir di halaman yang sama tidak tertunda.
- Memori: JS heap tambahan < 50 MB, geometri dan tekstur kembali ke nol setelah komponen di-unmount.
- Waktu muat 3D < 1,5 detik setelah halaman siap (aset lokal, terkompresi).

## Praktik

- `frameloop="demand"` (R3F) atau render manual; animasi kamera singkat memakai loop sementara lalu berhenti.
- `IntersectionObserver` dan `document.visibilityState`: hentikan render saat kanvas tidak terlihat atau jendela diminimalkan.
- `dpr` dibatasi `[1, 2]`; pada layar 125–150% (umum di Windows) jangan melebihi 2.
- Satu kanvas per halaman. Jangan membuat renderer baru setiap navigasi; dispose penuh saat keluar halaman.
- Instancing bila banyak objek identik; gabungkan geometri gusi; hindari bayangan real-time dan post-processing.
- Material dan geometri di-cache per model; tekstur `KTX2` hanya bila memang ada tekstur besar (decoder lokal).
- Hitung bounding sphere sekali; raycast hanya terhadap daftar mesh gigi, bukan seluruh scene.

## Electron

- Jangan mematikan sandbox/contextIsolation untuk 3D; three.js berjalan di renderer biasa.
- Periksa dukungan: buat konteks WebGL2 uji di klien; `app.getGPUFeatureStatus()` di main hanya untuk diagnosis log, bukan untuk mengirim data.
- GPU blocklist/driver lama: bila `webgl2` gagal, gunakan fallback 2D. Jangan memaksa `ignore-gpu-blocklist`.
- `webglcontextlost`: `event.preventDefault()`, tampilkan 2D; `webglcontextrestored`: buat ulang sumber daya bila komponen masih aktif.

## Mengukur

- `renderer.info.memory` (geometries, textures) dan `renderer.info.render` (calls, triangles).
- `performance.memory.usedJSHeapSize` di Chromium.
- Hitung frame via callback render untuk membuktikan on-demand.
- Profil dengan DevTools Performance (aktif hanya di build development; `BD_DEV_TOOLS`).

Hasil sandbox `@oozkul/dental-3d` (Electron 45, 30 Nov 2026): 32 gigi, ±69 rb segitiga, 36 geometri/35 tekstur, JS heap ±15 MB, frame tidak terus bertambah saat diam, `dispose()` menghapus kanvas — angka pembanding untuk implementasi sendiri.
