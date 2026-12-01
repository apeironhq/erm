# T11 — Laporan Integrasi SATUSEHAT (Sandbox)

Tanggal uji: 30 November 2026. Mesin: Windows 11 Home x64, mesin development.

**Status: dibangun dan diuji terhadap server FHIR tiruan lokal.** Kredensial sandbox SATUSEHAT dan data registrasi praktik masih **[menunggu]**, jadi pengiriman ke sandbox resmi belum dilakukan. AC-27 belum dapat dinyatakan.

## Yang dibangun

| Area | Isi |
|---|---|
| Konfigurasi | Pengaturan → Integrasi SATUSEHAT: Organization ID, Location ID, IHS number dokter, client ID, client secret. Secret dienkripsi DPAPI, tidak pernah dikirim balik ke halaman, tidak masuk audit atau log. Lingkungan dikunci ke sandbox; produksi menunggu verifikasi. |
| Tes koneksi | Meminta token OAuth2 (`client_credentials`) lalu membaca Organization, Practitioner, dan Location yang dikonfigurasi. Hasil nyata (berhasil atau alasan gagal) ditampilkan dan dicatat. |
| Pasien | IHS number dicari dari NIK saat pertama dikirim dan disimpan di data pasien. Tanpa NIK, NIK tidak ditemukan, atau hasil ganda → perlu tinjauan. |
| Pemetaan FHIR | Encounter (POST saat `in-progress`, lalu PUT `finished` dengan riwayat status dan diagnosis), Condition per diagnosis (ICD-10), Procedure per tindakan (ICD-9-CM). Sistem kode dan identifier mengikuti playbook resmi. |
| Outbox | Antrean dibuat dalam transaksi finalisasi dan pengesahan koreksi. Worker berjalan tiap 60 detik saat online (dan lewat tombol "Kirim sekarang"), dengan jeda bertingkat 30 detik sampai 6 jam, batas 8 percobaan untuk gangguan sementara. |
| Idempotensi | Setiap resource menyimpan ID dari SATUSEHAT; pengiriman berikutnya memakai PUT. Bila respons hilang setelah server menyimpan, percobaan berikutnya mencari berdasarkan identifier lokal sebelum membuat yang baru. |
| Koreksi | Koreksi yang disahkan memperbarui resource yang sama. Diagnosis/tindakan yang dihapus setelah terkirim ditandai perlu tinjauan; yang belum terkirim tidak dikirim. |
| Penjaga data | Diagnosis dari kamus ICD-10 data uji dan tindakan tanpa kode ICD-9-CM tidak dikirim dan ditandai perlu tinjauan; sisa pemeriksaan tetap dikirim. |
| Status | Per pemeriksaan di detail Riwayat: belum dikonfigurasi, menunggu, berhasil, gagal, perlu tinjauan — terpisah dari status medis dan pembayaran — dengan alasan dan tombol Kirim ulang. Ringkasan antrean dan daftar pemeriksaan bermasalah di Pengaturan. |
| Audit | `satusehat.konfigurasi`, `satusehat.tes`, `satusehat.ihs_pasien`, `satusehat.terkirim`, `satusehat.bermasalah`, `satusehat.kirim_ulang`; kategori baru "SATUSEHAT" di halaman Audit. |
| Kebutuhan data | `docs/SATUSEHAT-KEBUTUHAN-DATA.md`: yang sudah dipetakan, data playbook yang belum ada di formulir (odontogram berkode, anamnesis gigi, OHIS, keluhan utama berkode, cara keluar, edukasi/prognosis, resume medis), dan hal yang harus diverifikasi di sandbox. |

## Hasil uji

| Uji | Hasil |
|---|---|
| Lint, format, typecheck | Lulus |
| `npx vitest run` | 252 tes lulus (17 baru: 5 unit pemetaan/status, 12 integrasi dengan server FHIR tiruan) |
| `npm run test:e2e` | 71 skenario lulus, dua kali berturut-turut (1 baru untuk T11) |
| `npm run dist` + `npm run test:pkg` | Installer terbangun dengan migrasi baru; smoke test build terpasang lulus |
| Migrasi vs skema Prisma | `prisma migrate diff` pada database hasil migrasi: kosong (tidak ada selisih) |
| Pemindaian komentar | Tidak ada komentar di berkas T11 |

Integrasi (server FHIR tiruan lokal yang memeriksa token, referensi Encounter, dan id pada PUT):
- Sebelum dikonfigurasi: finalisasi tetap berhasil, antrean menunggu, tidak ada permintaan keluar.
- Secret wajib saat pertama, tersimpan terenkripsi, tidak masuk audit; tes koneksi melaporkan kredensial ditolak lalu berhasil setelah diperbaiki.
- Pengiriman lengkap: Encounter selesai dengan tiga status, Condition ICD-10 dan Procedure ICD-9-CM merujuk Encounter, diagnosis utama berperingkat 1, IHS pasien tersimpan.
- **Kirim ulang tidak menggandakan resource**: menjalankan ulang dan kirim ulang tanpa POST baru; respons hilang setelah tersimpan tetap menghasilkan satu Encounter.
- Gangguan 503 ditunda dengan jeda lalu berhasil; data ditolak (400) menjadi gagal, kirim ulang berhasil, audit berurutan.
- Pasien tanpa NIK, kode ICD-10 data uji, dan tindakan tanpa ICD-9-CM → perlu tinjauan tanpa menghambat sisanya.
- Koreksi memperbarui Encounter yang sama (PUT), diagnosis yang dihapus ditandai perlu tinjauan.
- **Layanan tidak terjangkau tidak menghambat pencatatan lokal**: pemeriksaan tetap final, antrean menunggu dengan pesan jelas.

E2E (aplikasi nyata): status "belum dikonfigurasi" di detail riwayat → isi konfigurasi → tes koneksi berhasil → Kirim sekarang → Encounter selesai dengan IHS pasien yang benar → status per pemeriksaan tampil (perlu tinjauan karena kamus ICD-10 data uji) → Kirim ulang tidak membuat Encounter baru → secret tidak ada di audit, database (polos), log, atau konfigurasi.

Perbaikan selama T11: dua tes lama (backup dan migrasi) mengasumsikan migrasi terbaru bernama `_backup`; kini tidak bergantung pada nama migrasi terakhir.

## Belum diverifikasi / menunggu

- Pengiriman ke **sandbox SATUSEHAT resmi** (butuh kredensial sandbox, Organization ID, Location ID, IHS dokter — dimasukkan dokter sendiri di aplikasi).
- Butir "perlu verifikasi di sandbox" di `docs/SATUSEHAT-KEBUTUHAN-DATA.md`, antara lain kode `Encounter.diagnosis.use`, `dischargeDisposition` yang wajib, sistem identifier Procedure, dan PUT untuk Condition/Procedure.
- Data playbook yang belum ada di formulir memerlukan keputusan dokter sebelum ditambahkan.
- AC-27 penuh menunggu akses produksi dan verifikasi bersama pihak berwenang.

Bukti tangkapan layar: `t11-pengaturan.png`, `t11-status.png`.
