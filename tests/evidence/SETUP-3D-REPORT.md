# Laporan Setup Lingkungan Pengembangan 3D

Tanggal: 30 November 2026. Mesin: Windows 11 Home x64. Seluruh uji memakai aset dan data sintetis. Tidak ada perubahan pada kode aplikasi, database, migrasi, atau dokumen PRD/DESIGN_SYSTEM/TECHNICAL_DESIGN/IMPLEMENTATION_PLAN. Belum ada commit.

## Versi

| Komponen | Versi |
|---|---|
| Node.js / npm | 24.11.1 / 11.19.0 |
| Next.js / React / TypeScript / Electron | 16.4.6 / 19.3.1 / 5.9.3 / 45.5.0 |
| Git | 2.50.1 |
| Python (sistem) | 3.13.14 |
| uv / uvx | 0.12.19 |
| Blender | 5.2.1 LTS (`C:\Program Files\Blender Foundation\Blender 5.2`, tidak di PATH) |
| Claude Code | 2.1.219 |
| skills CLI | 1.9.1 (vercel-labs/skills, MIT) |
| Three.js Skills | cesartevisual/threejs-skills commit `84f9bcb` (MIT) |
| MCP for Blender | `mcp-for-blender` 2.4.0 (ahujasid, GPL-3.0, komunitas) |
| Ekstensi MCP resmi Blender Lab | `mcp` 1.0.3 (GPL-3.0-or-later), sudah terpasang sebelumnya |
| `@oozkul/dental-3d` (sandbox saja) | 0.1.0 (MIT) dengan `three` 0.181.0 |

## Skill terpasang

| Skill | Lokasi | Status |
|---|---|---|
| threejs-web, threejs-scene, threejs-r3f, threejs-geometry, threejs-materials, threejs-lighting, threejs-assets, threejs-interaction, threejs-animation, threejs-performance, threejs-testing, threejs-debugging, threejs-accessibility | `.claude/skills/threejs-*/` (level proyek), terkunci di `skills-lock.json` | Terdeteksi Claude Code; isi identik dengan sumber |
| dental-3d-engineer (custom) | `.claude/skills/dental-3d-engineer/` | Terdeteksi Claude Code; skrip diuji |

Skill yang tidak dipasang (tidak relevan sekarang): webgpu, shaders, postprocessing, physics, particles, html, deployment, xr, audio, spatial-data, product-viewer. Isi skill diperiksa sebelum dipasang: hanya Markdown, tanpa skrip, tautan hanya ke dokumentasi resmi.

## Blender dan MCP

| MCP | Port | Status | Catatan |
|---|---|---|---|
| Ekstensi resmi Blender Lab | `127.0.0.1:9876` | Terhubung lewat tool `mcp__Blender__*` di Claude desktop; auto-start | Tidak diubah |
| MCP for Blender (komunitas) | `127.0.0.1:9877` | `claude mcp get blender`: Connected; uji klien MCP berhasil | Scope local proyek di `~/.claude.json`; versi dikunci `mcp-for-blender@2.4.0`; `DISABLE_TELEMETRY=true`; addon `blender_mcp` aktif dengan port 9877 dan auto-start mati; telemetry consent mati; remote connections mati; seluruh integrasi aset eksternal/AI (Poly Haven, Sketchfab, Hyper3D, Hunyuan, Tripo, Meshy, World Labs, Poly Pizza, gambar/video) mati |

Port komunitas dipindah ke 9877 karena kedua addon memakai 9876 dan auto-start (keputusan pemilik proyek).

## Hasil pengujian

| # | Uji | Hasil |
|---|---|---|
| 1 | Three.js Skills dapat dipakai | Lulus — 13 skill muncul di daftar skill Claude Code |
| 2 | Custom Dental 3D Engineer dapat dipakai | Lulus — muncul di daftar skill; `validate-model.py` dan `optimize-model.py` lulus uji positif/negatif |
| 3 | Status koneksi Blender MCP | Lulus — kedua server listen hanya di 127.0.0.1 |
| 4 | Komunikasi Claude Code ↔ Blender | Lulus — resmi: baca scene, jalankan Python; komunitas (klien MCP): 12 tool, `get_scene_info`, `execute_blender_code` |
| 5 | Smoke test objek 3D | Lulus — 2 objek sintetis, material enamel uji, area light, kamera; inspeksi manifold; decimate 1.152 → 790 face |
| 6 | Ekspor dan pembacaan GLB | Lulus — GLB 252 KB dari Blender dibaca `GLTFLoader` di Node; `extras` terbaca; GLB Meshopt hasil `optimize-model.py` juga terbaca |
| 7 | Pemilihan objek 3D | Lulus — raycast mengenai `gigi_uji_11`/`gigi_uji_21`; dental-3d: pilih via API, keyboard (`aria-pressed`), dan pointer (`pick`) |
| 8 | Library Dental-3D | Lulus di sandbox Electron 45 (lihat evaluasi) |
| 9 | Rendering offline | Lulus — semua permintaan non-lokal diblokir dan tercatat: 0 permintaan; 0 error konsol |
| 10 | Regresi proyek utama | Lulus — prettier, eslint, typecheck, 252/252 tes vitest; `package.json`/lock tidak berubah; installer hanya memuat `dist-electron/**` + `package.json` |

Uji skrip skill: aset dengan nama salah dan tanpa lisensi ditolak (exit 1); aset konvensi `gigi_<FDI>`, `gigi_36__O_I`, `gusi_atas` dengan lisensi MIT lolos; melewati anggaran segitiga ditolak; optimasi 28.236 → 19.992 segitiga dan 1.999 KB → 508 KB (Meshopt) lalu lolos validasi ulang.

## Evaluasi `@oozkul/dental-3d`

| Kriteria | Temuan |
|---|---|
| Penomoran FDI | Ya, 32 gigi permanen 11–48; helper FDI/Universal/Palmer |
| Gigi sulung | **Tidak** (tipe `Fdi` hanya 11–48; `isFdi("51")` = false) |
| Pemilihan gigi | Ya — pointer, keyboard, daftar tombol tersembunyi `aria-pressed` |
| Pemilihan permukaan | **Tidak** — hanya per gigi |
| Visualisasi kondisi | 10 status tetap (crown, filling, missing, …) + tint/badge bebas; tidak memetakan kamus `master_kondisi_gigi` dan permukaan |
| Rotasi/zoom/reset | Ya — OrbitControls, tampilan bernama, rahang atas/bawah, buka/tutup mulut |
| Offline | Ya — model ter-embed di bundle, tanpa permintaan jaringan |
| React/Next/Electron/TS | Framework-free + tipe TS; butuh pembungkus React client-only (`ssr: false`); berjalan di Electron 45 |
| Integrasi 2D | Parsial — FDI per gigi bisa disinkronkan, permukaan dan sulung tidak |
| Memori/GPU | ±69 rb segitiga, 36 geometri/35 tekstur, JS heap ±15 MB, render on-demand, berhenti saat off-screen, tangani context loss, `dispose()` bersih |
| Lisensi | MIT untuk kode dan model (model prosedural buatan repo) |
| Kematangan | v0.1.0, satu maintainer, 0 bintang, rilis September 2026 — risiko pemeliharaan |

Kesimpulan: **tidak direkomendasikan sebagai odontogram 3D produksi** karena tidak mendukung permukaan dan gigi sulung yang sudah dipakai odontogram 2D. Model dan pola arsitekturnya (render on-demand, daftar tombol aksesibel, tema CSS variable) berguna sebagai referensi.

## Perubahan file dan konfigurasi

- Proyek (belum di-commit): `.claude/skills/threejs-*` (13), `.claude/skills/dental-3d-engineer/**` (SKILL.md, 9 referensi, 2 skrip), `skills-lock.json`, laporan ini.
- `~/.claude.json`: server MCP `blender` scope local untuk proyek ini.
- Blender: `scripts/addons/blender_mcp.py` (addon komunitas); `config/userpref.blend` (addon aktif) dengan cadangan `userpref.blend.bak-sebelum-mcp`; `config/startup.blend` baru (scene default dengan port 9877, auto-start mati).
- Sandbox di luar proyek (scratchpad sesi): `sandbox-dental3d/`, `uji3d/` — dapat dihapus.

## Kendala

- Kedua addon MCP Blender memakai port 9876 dan auto-start → diatasi dengan port 9877 untuk addon komunitas.
- `uvx mcp-for-blender install-addon` crash saat mencetak karakter Unicode di konsol Windows (cp1252) setelah berkas tersalin; berhasil dengan `PYTHONIOENCODING=utf-8`.
- `claude mcp add ... -- uvx ...` dari PowerShell gagal karena `--` diproses PowerShell; berhasil dari Bash.
- Tool MCP `blender` (komunitas) baru tersedia di sesi Claude Code berikutnya; diuji lewat klien MCP terpisah.
- `get_object_info` tidak ada di mcp-for-blender 2.4.0 (diganti `get_scene_info`).

## Langkah manual yang masih diperlukan

1. **Opsional — hentikan cek pembaruan addon komunitas.** Addon mengambil `addon.py` dari GitHub setiap Blender GUI dibuka (hanya GET, tidak mengirim data scene). Untuk mematikannya, set variabel lingkungan pengguna lalu buka ulang Blender:
   `[Environment]::SetEnvironmentVariable("BLENDERMCP_NO_UPDATE_CHECK", "1", "User")`
2. **Menyambungkan MCP komunitas saat dibutuhkan:** buka Blender → tekan `N` di viewport → tab **BlenderMCP** → pastikan Port 9877 → **Connect to Claude**. Ekstensi resmi tersambung otomatis di 9876.
3. Jangan mencentang **Allow Telemetry** atau **Allow Remote Connections** di Preferences → Add-ons → MCP for Blender, dan biarkan integrasi aset eksternal mati.
4. Mulai sesi Claude Code baru agar tool MCP `blender` muncul.

## Rekomendasi odontogram 3D

1. Bangun sendiri dengan **React Three Fiber + Three.js** dan **GLB lokal** mengikuti konvensi `gigi_<FDI>` / `gigi_<FDI>__<KODE>` / `gusi_*` (lihat skill `dental-3d-engineer`).
2. Aset: dibuat di Blender (atau diturunkan dari model MIT dental-3d sebagai titik awal dengan atribusi), satu GLB permanen dan satu sulung, sub-mesh permukaan, divalidasi dokter gigi.
3. Arsitektur: komponen client-only, dimuat lazy, props sama dengan `DiagramOdontogram`, mutasi lewat service odontogram yang ada, fallback 2D, default tetap 2D sampai divalidasi.
4. Dependency yang perlu disetujui sebelum integrasi: `three`, `@react-three/fiber` v9 (React 19), opsional `@react-three/drei`.
5. Ilustrasi dashboard: pertimbangkan render statis dari Blender (Light/Dark) sebelum memakai WebGL; perlu persetujuan desain.

Integrasi ke aplikasi utama menunggu persetujuan.
