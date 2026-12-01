# Laporan Instalasi Skill UI/UX

Tanggal: 30 November 2026. Tidak ada perubahan UI, arsitektur, database, atau fungsionalitas aplikasi pada tahap ini.

## Ringkasan kesiapan

| Skill | Sumber dan versi | Lisensi | Lokasi | Status |
|---|---|---|---|---|
| impeccable | pbakaus/impeccable, skill 4.12.0 (build `.claude/` resmi, commit `89dd7ea`), engine 0.1.32 | Apache-2.0 | `.claude/skills/impeccable/`; engine `%USERPROFILE%\.impeccable\bin\0.1.32\` | Terdeteksi Claude Code; engine terunduh dan terverifikasi; `detect` berjalan |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill, commit `968fb31` | MIT | `.claude/skills/ui-ux-pro-max/`, tercatat di `skills-lock.json` | Terdeteksi Claude Code; pencarian lokal berjalan |
| frontend-design | Plugin resmi Anthropic (claude.com/plugins/frontend-design) | — | Sudah aktif di sesi Claude desktop sebagai `frontend-design:frontend-design` | Tidak dipasang ulang (menghindari duplikasi) |
| Playwright | `playwright` 1.65.1 di `devDependencies` proyek, API `_electron` | Apache-2.0 | `node_modules/playwright`; cache Chromium di `%LOCALAPPDATA%\ms-playwright` | Sudah tersedia dan dipakai uji E2E/harness; tidak dipasang ulang |

Skill sebelumnya tetap ada dan tidak berubah: 13 Three.js Skills, `dental-3d-engineer`, Blender MCP (resmi di 9876, komunitas di 9877).

## Pemeriksaan keamanan

- **impeccable**: isi skill berupa Markdown dan launcher. Engine biner `impeccable-windows-x64.exe` (24,9 MB) diunduh dari GitHub Releases `engine-v0.1.32` oleh launcher resmi setelah persetujuan pemilik proyek; SHA-256 `97f56fc5…ce0cb` cocok dengan `engine-checksums.txt` di skill dan digest GitHub (launcher gagal tertutup bila tidak cocok). Tidak ada telemetri di skill. Agen pendamping (subagent) hanya ada di jalur plugin dan tidak dipasang.
- **ui-ux-pro-max**: skrip runtime Python (`search.py`, `core.py`, `design_system.py`, `preview.py`) tidak melakukan panggilan jaringan; data berupa CSV/JSON lokal (3,9 MB). Hanya skill `ui-ux-pro-max` yang dipasang dari tujuh skill di repo (banner, slides, brand, dll. tidak diperlukan).
- Instalasi pertama impeccable lewat `skills` CLI mengambil build generik (`.agents`, berisi agen format Codex); diganti dengan build Claude Code resmi lewat metode salin manual yang didokumentasikan dan dikeluarkan dari `skills-lock.json` agar tidak dipulihkan ke build yang salah.

## Keputusan pemilik proyek

- Engine impeccable: **diunduh dan diuji**.
- Design hook impeccable (PostToolUse Edit/Write dan Stop): **tidak diaktifkan**. Skill tetap terpicu otomatis dari konteks pekerjaan UI; pemeriksaan engine dijalankan manual saat audit.

## Verifikasi

| Uji | Hasil |
|---|---|
| Skill muncul di daftar skill Claude Code | `impeccable`, `ui-ux-pro-max` muncul; `frontend-design:frontend-design` sudah ada |
| `impeccable.cmd --version` | 4.12.0, engine 0.1.32 |
| `impeccable detect src` (hanya baca) | 212 berkas dipindai; 4 temuan `overused-font` (Plus Jakarta Sans dan Inter di `globals.css`) dicatat untuk redesign, tidak diubah sekarang |
| `search.py "dental clinic dashboard" --domain product` | 3 hasil; rekomendasi Dental Practice: Soft UI Evolution + Minimalism, Patient Analytics |
| Prettier dan ESLint proyek | Lulus setelah `.claude/skills` dikecualikan (berkas vendor skill tidak diformat ulang agar tetap identik dengan sumber yang diaudit) |
| Konten installer | Tidak terpengaruh: installer hanya memuat `dist-electron/**` dan `package.json` |

## Perubahan berkas

- Baru: `.claude/skills/impeccable/`, `.claude/skills/ui-ux-pro-max/`, laporan ini.
- Diubah: `skills-lock.json` (entri ui-ux-pro-max), `.prettierignore` dan `eslint.config.mjs` (mengecualikan `.claude/skills`).
- Di luar proyek: `%USERPROFILE%\.impeccable\bin\0.1.32\impeccable.exe` (engine terverifikasi).

## Cara kerja bersama

| Kebutuhan | Skill utama |
|---|---|
| Arah estetika dan keberanian visual | `frontend-design` |
| Kritik, audit, polish, bolder/quieter, deteksi pola generik | `impeccable` (`detect` untuk berkas atau URL halaman yang sedang berjalan) |
| Data palet, pasangan font, pedoman UX, gaya per jenis produk | `ui-ux-pro-max` (`search.py --domain …`, `--design-system`) |
| Aturan domain gigi, aset 3D, ilustrasi | `dental-3d-engineer` + Three.js Skills + Blender MCP |
| Inspeksi visual Electron | Playwright `_electron` (harness tangkapan layar dan `tests/e2e`) |

Sebelum redesign global: jalankan `impeccable` `init` agar skill mengenal konteks produk (akan membuat berkas konteks desain di repo), dan pertimbangkan temuan `overused-font`.
