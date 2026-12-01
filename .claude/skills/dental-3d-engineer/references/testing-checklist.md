# Checklist Pengujian 3D

Semua uji memakai data sintetis (NIK awalan 99, kondisi `SIN-*`, "(data uji)").

## Aset

- [ ] `validate-model.py` lulus (nama FDI sah, metadata sumber/lisensi ada, manifold, dalam anggaran).
- [ ] Ukuran GLB dan jumlah segitiga dicatat sebelum/sesudah `optimize-model.py`.
- [ ] GLB dapat dibaca `GLTFLoader` di Node (uji vitest/skrip) dengan decoder lokal; `extras` terbaca.

## Logika murni (vitest, tanpa WebGL)

- [ ] Pemetaan nama node ↔ `{ fdi, permukaan }` untuk semua gigi permanen dan sulung.
- [ ] Gigi yang tidak valid untuk dentisi disembunyikan; gigi valid yang tidak ada di aset terdeteksi.
- [ ] Warna dari kamus kondisi; temuan `UTUH` vs permukaan; `dariBaseline`.

## Renderer (Playwright + Electron, seperti `tests/e2e/run.mjs`)

- [ ] Muat tanpa permintaan jaringan non-lokal (cegat `session.webRequest`).
- [ ] Pilih gigi dengan klik, keyboard, dan daftar tombol `aria-pressed`; drag kamera tidak memilih.
- [ ] Pilihan 3D ↔ 2D sinkron (pilih di satu, tampil di yang lain dan di panel).
- [ ] Tambah/hapus temuan lewat panel tercermin di 3D tanpa reload.
- [ ] Versi FINAL hanya baca.
- [ ] Rotasi, zoom, reset kamera, tampilan bernama.
- [ ] `prefers-reduced-motion` menghentikan animasi.
- [ ] Light/Dark/kontras tinggi: tangkapan layar di `tests/evidence/`.
- [ ] Ukuran jendela 1366×768 pada skala 100/125/150% tanpa tumpang tindih.

## Kinerja dan ketahanan

- [ ] Frame tidak bertambah saat diam 2 detik.
- [ ] `renderer.info.memory` kembali 0 setelah unmount; heap tidak naik terus setelah 10× buka-tutup.
- [ ] Simulasi context loss (`WEBGL_lose_context`) → fallback 2D, data tetap.
- [ ] WebGL tidak tersedia (mis. `--disable-gpu` di uji) → 2D tanpa error.

## Regresi

- [ ] `npx prettier --check .`, `npx eslint .`, `npm run typecheck`, `npx vitest run`.
- [ ] `npm run test:e2e` (dua kali), `npm run dist` + `npm run test:pkg`.
- [ ] Tidak ada komentar di kode baru (aturan proyek).
