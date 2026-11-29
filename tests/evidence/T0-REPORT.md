# T0 — Laporan Spike Packaging

Tanggal uji: 29 November 2026. Mesin: Windows 11 Home x64 (mesin development, bukan VM bersih).

## Komponen

| Komponen | Versi |
|---|---|
| Electron | 45.5.0 |
| Next.js | 16.4.6 (output standalone) |
| Prisma | 7.10.1 + `@prisma/adapter-pg` |
| PostgreSQL | 18.7-1 (EDB Windows x64 binaries, dipangkas) |
| electron-builder | 26.18.0, target NSIS per-user |

Checksum zip PostgreSQL tercatat di `scripts/postgres.lock.json`.

## Hasil definisi selesai

| Kriteria | Hasil | Bukti |
|---|---|---|
| Installer terpasang tanpa Node/PostgreSQL manual, jendela mandiri | Lulus di mesin development; **belum diuji di VM Windows 11 bersih** | `t0-installed-run1.png` |
| Data tetap ada setelah restart aplikasi | Lulus | `t0-installed-run2.png` (jumlah catatan 1) |
| Data tetap ada setelah restart Windows | **Belum diuji** | — |
| Data tetap ada setelah uninstall → install ulang | Lulus, `pgdata` tidak tersentuh uninstaller | `t0-after-reinstall.png` (jumlah catatan 2) |
| Pulih setelah aplikasi dimatikan paksa | Lulus: PostgreSQL yatim terdeteksi, dihentikan bersih, dijalankan ulang, data utuh | `t0-after-crash.png`, `main.log` |
| Port tidak terjangkau dari jaringan | Lulus: PostgreSQL dan server Next hanya `LISTENING` di `127.0.0.1` | `netstat` |
| Request tanpa launch token ditolak | Lulus: tanpa token 403, token salah 403, host `localhost` 403 | `curl` |
| Penutupan normal menghentikan semua proses | Lulus: server keluar kode 0, PostgreSQL berhenti, tidak ada `postmaster.pid` tersisa | `main.log` |

## Baseline

| Ukuran | Nilai |
|---|---|
| Installer `BrinaDental-Setup-0.0.1.exe` | 141 MB |
| Terpasang (`win-unpacked`) | 411 MB, termasuk PostgreSQL 73 MB dan server Next 29 MB |
| Start pertama setelah install (termasuk `initdb`) | ±20 detik |
| Start pertama setelah install ulang (cluster sudah ada) | ±12 detik |
| Start berikutnya | ±2,6–2,9 detik |
| RAM saat idle | Electron (5 proses) ±491 MB working set, PostgreSQL (13 proses) ±183 MB |

Start pertama lebih lama terutama pada start server Next (±10 detik). Dugaan: pemindaian Windows Defender terhadap file yang baru dipasang. Perlu dikonfirmasi di VM bersih.

## Temuan yang ditangani selama spike

- Paket EDB tidak menyertakan runtime Visual C++. `vcruntime140.dll`, `vcruntime140_1.dll`, dan `msvcp140.dll` kini disertakan app-local di `pgsql/bin`.
- electron-builder selalu membuang `node_modules` dari `extraResources`. Disalin lewat hook `scripts/after-pack.cjs`.
- `pg_ctl start` dijalankan dengan `stdio: "ignore"`. Jika tidak, Node menunggu handle yang diwarisi proses postgres dan tidak pernah selesai.
- Tanpa ikon aplikasi, installer memakai ikon default Electron (dikerjakan di T1).
- `signAndEditExecutable: false` sementara, karena belum ada sertifikat. Metadata exe belum diisi.

## Belum tercakup / tindak lanjut

- Uji di VM Windows 11 bersih (tanpa VC++ Redistributable dan tanpa PostgreSQL lain terpasang).
- Uji restart Windows.
- CSP ketat dijadwalkan ke T1/T12.
- RAM Electron cukup besar untuk target 4 GB. Ukur ulang setelah UI nyata (T1), lalu evaluasi.
