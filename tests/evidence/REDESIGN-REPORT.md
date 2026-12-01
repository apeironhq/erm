# Laporan Redesign UI/UX

Tanggal: 30 November 2026. Dicek di aplikasi Electron nyata (mode development untuk iterasi dan build standalone/terpaket untuk regresi) dengan data sintetis, Light dan Dark, 1366×768 (skala 125%) dan 1920×1080.

## Arah visual dari referensi

| Referensi | Yang diambil | Yang tidak diambil |
|---|---|---|
| HealthPulse | Kanvas lembut dengan kartu besar berradius, chip ikon pada KPI, objek 3D sebagai fokus kartu | Warna ungu, nav pill horizontal, indikator persentase tanpa data pembanding |
| MintDen | Sapaan personal, kartu utama dengan render gigi 3D di atas permukaan lembut | Maskot kartun, foto pasien, kartu biru/pink |
| Kintsugi | Sidebar berlabel yang tenang di atas kanvas, whitespace lapang, garis rambut | Kartu folder bergradasi |
| Cloud Dock | Hierarki judul besar, status aktif yang tegas | Sidebar gelap berat, kartu promosi "Upgrade" |

## Perubahan

- **Token** (`src/styles/tokens.css`, `globals.css`): kanvas `#F2F5F5` / `#0B0E0F`, kartu `#FFFFFF` / `#151A1B`, Soft/Deep Mint `#E2F1EF` / `#1B3533`, garis rambut lebih halus; radius field 10, kartu 18, modal 20, chip 12; judul halaman 26/34 dengan tracking rapat; KPI 30 px. Dental Teal tetap.
- **Shell**: title bar, sidebar, dan status bar menyatu dengan kanvas tanpa garis; tile logo Dental Teal + wordmark; sidebar 240/72 px berlabel "Menu" dan "Sistem", item 40 px radius 12, aktif Soft Mint; kartu profil di bawah.
- **Komponen**: tombol 40/34 px, input/select/tanggal 40 px, tab menjadi segmented control (aktif Soft Mint), header tabel `surface-subtle` dengan baris 48 px.
- **Dashboard**: kartu sapaan Soft Mint (nama praktik, sapaan sesuai jam praktik, ringkasan nyata hari ini, akses cepat) dengan render 3D molar; empat KPI sebagai kartu dengan chip ikon; grafik, kontrol, dan tabel dengan padding lebih lapang.
- **Pengaturan dan formulir pasien**: setiap bagian menjadi kartu; sub-navigasi pengaturan bergaya item sidebar.
- **Ilustrasi 3D**: `public/ilustrasi/gigi-molar.webp` (±20 KB, transparan) — molar mandibula generik dari Blender (`scripts/aset-3d/gigi-molar.py`), lima tonjol dengan alur, servikal, dua akar dengan furkasi; enamel subsurface + coat, akar sementum matte, pencahayaan studio dengan rim mint. Dokumentasi sumber/lisensi: `docs/aset-3d/gigi-molar.md`. Tidak memakai `@oozkul/dental-3d`; odontogram tetap 2D.
- **DESIGN_SYSTEM.md**: arah visual baru, larangan visual diperbarui, palet, ukuran/radius, kanvas shell, Dashboard §8.2, dan §8.8 Ilustrasi 3D.

Arsitektur, database, migrasi, business logic, keamanan, dan perubahan T11 tidak diubah.

## Putaran 2 — mendekatkan layout ke referensi (masukan pemilik proyek)

Masukan: hasil putaran 1 masih jauh dari referensi dalam layout, warna, dan tampilan. Pemilik memilih navigasi sidebar kiri (MintDen/Kintsugi).

- **Bingkai aplikasi**: jendela berwarna `frame` teal-mint (#CDE8E3 / #070A0A); seluruh aplikasi berada di satu panel membulat 26 px, seperti HealthPulse/MintDen. Title bar overlay Windows, splash, dan layar error memakai warna bingkai yang sama.
- **Sidebar putih** dengan logo dan wordmark di atas, label "Menu utama"/"Sistem", item 44 px berbentuk pill, **aktif Dental Teal solid** dengan teks putih (HealthPulse/Cloud Dock).
- **Top bar**: kolom pencarian pill (membuka pencarian pasien, Ctrl K) dan chip profil dokter berinisial di kanan (MintDen/HealthPulse).
- **Dashboard dua kolom** (HealthPulse): judul 32 px dengan sapaan dan tanggal, akses cepat pill di kanan; kiri: tiga KPI dengan ikon bulat teal solid, kartu Jadwal kontrol dengan chip tujuh hari (hari ini disorot) dan kartu pasien kontrol, tabel Pemeriksaan terbaru dalam bingkai membulat; kanan: kartu Aktivitas klinis dengan render 3D molar di atas lingkaran solid, tiga statistik mini, dan grafik batang kapsul.
- **Konsistensi**: tombol pill di seluruh aplikasi, field radius 12, tab pill, judul halaman 32 px, sub-navigasi Pengaturan dalam kartu.
- Uji E2E: warna latar pada uji tema disesuaikan ke warna bingkai baru.

## Iterasi visual

1. Molar v1–v6: akar bergelombang → segmen lebih rapat dan batang akar; tonjol seperti bola → elipsoid lebih rata dengan alur negatif; batas enamel/akar salah posisi → koordinat objek diperbaiki; mahkota "jamur" → servikal dan batang akar diperlebar.
2. Dashboard v1 → v2: ilustrasi dan lingkaran terpotong tepi kartu → ukuran dan tinggi minimum disesuaikan; KPI terlalu tinggi → padding dan detail dirapikan; nama dokter tidak lagi diulang di subjudul.
3. Pengaturan dan formulir pasien: bagian masih berupa divider di kanvas → dijadikan kartu agar konsisten.

## Hasil uji

| Uji | Hasil |
|---|---|
| Prettier, ESLint, typecheck | Lulus |
| `npx vitest run` | 252/252 lulus |
| `npm run test:e2e` | Semua skenario lulus (putaran 2: dua kali + sekali setelah perbaikan akhir); konstanta visual di uji diperbarui: lebar sidebar 72/240, warna bingkai |
| `npm run dist` + `npm run test:pkg` | Lulus; ilustrasi ikut terpaket |
| Pemindaian komentar | Tidak ada komentar baru |

Tangkapan layar: `redesign-dashboard-light.png` (data sintetis E2E), `redesign-dashboard-dark.png`, `redesign-pasien-light.png`, `redesign-pasien-detail-dark.png`, `redesign-workspace-light.png`, `redesign-pengaturan-dark.png`, serta bukti E2E yang diperbarui (`t2-*`, `t5-odontogram.png`, `t8-dashboard.png`, dll.).

## Catatan

- Render 3D adalah ilustrasi generik; anatomi detail belum divalidasi dokter gigi dan tidak dipakai untuk pencatatan.
- Ikon/logo aplikasi masih sementara sampai logo final ditetapkan.
