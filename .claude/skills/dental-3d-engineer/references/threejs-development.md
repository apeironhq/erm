# Pengembangan Three.js / React Three Fiber di BrinaDental

## Stack proyek

- Next.js 16 (App Router, `output: standalone`), React 19, TypeScript 5.9, Electron 45, Tailwind v4.
- Belum ada `three` di dependency. Menambahkannya memerlukan persetujuan. Pilihan yang cocok dengan React 19: `three` + `@react-three/fiber` v9 (+ `@react-three/drei` bila perlu helper). Kunci versi persis di `package.json` seperti dependency lain.
- Renderer hanya berjalan di proses renderer Electron (Chromium). Jangan mengimpor `three` di server component, route handler, atau proses utama.

## Pemuatan

- Komponen 3D diberi `"use client"` dan dimuat dengan `next/dynamic(() => import(...), { ssr: false, loading: () => <Fallback2D /> })` agar three.js tidak masuk bundle halaman lain dan tidak dievaluasi di server.
- Muat model dari `public/` (mis. `public/models/odontogram.glb`) agar disajikan oleh server Next lokal; jangan memuat dari URL eksternal. Decoder Draco/Meshopt juga dari aset lokal (`three/examples/jsm/libs/meshopt_decoder.module.js` dibundel, atau salin decoder Draco ke `public/`).
- Gunakan `useGLTF` (drei) atau `GLTFLoader` sekali per model; clone hanya bila butuh instance terpisah. Cache bersama untuk dashboard dan odontogram bila memakai aset yang sama.

## Lifecycle

- R3F: `<Canvas frameloop="demand" dpr={[1, 2]} gl={{ antialias: true, powerPreference: "default" }}>`; panggil `invalidate()` setelah perubahan state, kontrol kamera, atau animasi singkat.
- Three.js langsung: satu `WebGLRenderer` per kanvas, `renderer.setAnimationLoop(null)` saat diam, render hanya saat ada perubahan.
- Saat unmount: dispose geometri, material, tekstur, render target, `PMREMGenerator`, kontrol; lalu `renderer.dispose()`. R3F melakukan sebagian besar otomatis untuk objek yang dibuatnya, tetapi objek dari loader yang di-cache dan tekstur buatan sendiri harus diurus.
- Tangani `webglcontextlost`/`webglcontextrestored`: tampilkan fallback 2D, jangan crash halaman.

## Kamera dan kontrol

- Kamera perspektif dengan FOV sempit (±30–35°) agar distorsi kecil; `OrbitControls` dengan batas `minDistance`/`maxDistance` dan sudut polar agar tidak terbalik.
- Tampilan bernama: depan, kiri, kanan, oklusal atas, oklusal bawah, reset. Reset mengembalikan kamera dan target ke posisi awal tersimpan.
- Hormati `prefers-reduced-motion`: transisi kamera menjadi lompatan langsung.
- Jangan menangkap scroll halaman: zoom roda hanya saat kanvas fokus atau dengan modifier; sediakan tombol zoom.

## Picking

- `Raycaster` (atau event R3F `onPointerDown`) terhadap mesh gigi saja; abaikan gusi dan label. Gunakan `userData.fdi` / nama node sesuai `dental-asset-standards.md`, bukan indeks mesh.
- Bedakan klik dari drag (ambang 4–6 px) agar memutar kamera tidak memilih gigi.
- Permukaan: bila aset punya sub-mesh per permukaan, raycast mengenai sub-mesh tersebut; bila tidak, jangan menebak permukaan dari koordinat — tampilkan pemilih permukaan 2D di panel.
- Hover hanya visual; pilihan aktual selalu ditampilkan sebagai teks eksplisit di panel (`Gigi 26 — permukaan terpilih: …`) seperti odontogram 2D.

## Struktur kode yang disarankan

```
src/components/odontogram-3d/
  odontogram-3d.tsx        client, props: gigi, temuan, kamus, dentisi, terpilih, onPilih*
  scene.tsx                kanvas, kamera, kontrol, lampu
  model-gigi.tsx           memetakan node GLB → status/warna
  dukungan-webgl.ts        deteksi WebGL & fallback
src/lib/odontogram-3d.ts   fungsi murni: peta node ↔ FDI/permukaan, warna dari kamus
```

Logika murni di `src/lib` diuji dengan vitest tanpa WebGL. Komponen diuji di Playwright/Electron.
