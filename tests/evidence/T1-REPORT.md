# T1 — Laporan Fondasi Aplikasi

Tanggal uji: 29 November 2026. Mesin: Windows 11 Home x64, skala tampilan 125%, mesin development.

## Yang dibangun

| Area | Isi |
|---|---|
| Tooling | ESLint (config Next), Prettier, Vitest, skrip E2E Playwright-Electron, workflow GitHub Actions `windows-latest` |
| Token | `src/styles/tokens.css` dari DESIGN_SYSTEM §3, dipetakan ke Tailwind v4 (`@theme inline`) beserta skala tipografi, radius, dan easing |
| Tema | Terang (default), Gelap, Ikuti sistem lewat `nativeTheme.themeSource`. CSS memakai `prefers-color-scheme`, sehingga splash, halaman error, dan aplikasi berganti tema bersamaan tanpa kilatan dan tanpa cookie tema. Preferensi disimpan di `config/config.json`. |
| Font | Inter variable (OFL) disajikan lokal dari `public/fonts`, subset latin dan latin-ext; fallback Segoe UI |
| Window | Title bar kustom dengan tombol window native Windows (`titleBarOverlay`): drag, double-click maximize, snap. Warna overlay mengikuti tema. Ukuran dan posisi window diingat dan dikembalikan ke layar yang terlihat. |
| Shell | Sidebar 224/64 px dengan enam menu PRD dalam dua kelompok. Mode ringkas tersimpan dan diterapkan sejak render server (cookie). Otomatis ringkas di bawah 1024 px logis. Status bar menampilkan database (cek nyata `/api/health`), internet (cek nyata, terpisah dari database), dan versi. |
| Halaman | Enam halaman menu dengan empty state jujur ("belum tersedia, dibangun di tahap …"). Pengaturan berisi Tampilan dan Tentang aplikasi yang sudah berfungsi. |
| Komponen | Button (5 varian, 3 ukuran, pill, loading), Input, Textarea, Field (label, hint, error, required/optional), Select, Combobox (cmdk), DateInput (ketik dd/mm/yyyy + kalender), Table, Tabs, Badge, Dialog, Drawer, Toast, Tooltip, Popover, Progress (aktual/indeterminate), Skeleton, EmptyState, Alert, Separator, RadioCards |
| Katalog | `/dev/komponen`, hanya ada jika `BD_DEV_TOOLS=1` (build tidak terpasang); terbukti tidak muncul di aplikasi terpasang |
| Util | Waktu dan zona praktik (WIB/WITA/WIT), umur pada tanggal kunjungan, parsing tanggal, rupiah, inisial, error domain, skema Zod dasar |
| IPC | Semua handler memverifikasi pengirim: window utama dengan origin server lokal atau halaman splash |
| Database | Migrasi `remove_spike` menghapus tabel uji T0. Terbukti diterapkan otomatis saat install di atas versi T0. |

## Hasil uji

| Uji | Hasil |
|---|---|
| `npm run lint` | Lulus, 0 masalah |
| `npm run format:check` | Lulus |
| `npm run typecheck` (Next + Electron) | Lulus |
| `npm test` | 68 tes lulus: waktu/zona/umur, rupiah, validasi, serta kontras 25 pasangan token × 2 tema |
| `npm run test:e2e` | 14 skenario lulus (lihat bawah) |
| Install di atas versi T0 | Lulus: migrasi `remove_spike` diterapkan, aplikasi terbuka |
| Window native (dicek manual dengan screenshot layar) | Maximize, restore dengan double-click title bar, dan close berfungsi. Penutupan menghentikan server dan PostgreSQL. Posisi window tersimpan. |

Skenario E2E: boot ke dashboard; status database dan versi nyata; status internet; urutan dan navigasi enam menu; judul jendela generik; sidebar ringkas bertahan setelah reload; tema gelap/terang; fokus dialog masuk dan kembali ke pemicu; proxy menolak tanpa token; tata letak 1366×768 pada skala 100/125/150% dan 1920×1080 tanpa scroll horizontal global dan tanpa elemen utama terpotong; penutupan bersih.

Bukti visual: `t1-1366x768-100.png`, `t1-1366x768-125.png`, `t1-1366x768-150.png`, `t1-1920x1080-100.png`, `t1-katalog-dark.png`.

## Temuan dan perbaikan

- **Kontras `control-border` mode terang** (#829293) di atas `surface-subtle` hanya 2,92:1 (< 3:1). Diubah menjadi #7E8E8F (3,08:1). DESIGN_SYSTEM.md ikut diperbarui.
- **`:read-only` juga cocok dengan `<button>`**, sehingga pemicu Select dan Combobox tampil seperti field read-only. Gaya read-only kini hanya untuk input dan textarea.
- **Playwright mengemulasikan `prefers-color-scheme: light`** secara default. Emulasi dimatikan di E2E agar yang diuji adalah perilaku asli.
- **Skala 125% membulatkan ukuran konten** ±2 px. E2E memakai toleransi 2 px.
- **Garis bawah title bar tertutup overlay native.** Tinggi overlay diturunkan ke 39 px. Perubahan ini sudah lolos typecheck, tetapi belum dicek ulang secara visual di build terpasang.

## Belum tercakup / tindak lanjut

- **Generator data sintetis** (`scripts/seed`) dipindah ke T3, karena belum ada tabel domain untuk diisi.
- **Ikon aplikasi** masih ikon default Electron, karena logo final belum ditetapkan (DESIGN_SYSTEM §2). `LogoMark` di UI adalah penanda sementara.
- **Workflow CI** sudah ditulis tetapi belum pernah berjalan, karena repo belum punya remote GitHub.
- **Uji Narrator/NVDA dan `prefers-reduced-motion`** dijadwalkan ke T12. CSS reduced motion sudah ada.
- **Cek internet** mengirim `HEAD` ke `api.github.com` setiap 60 detik tanpa data apa pun. Host yang sama akan dipakai untuk update.
