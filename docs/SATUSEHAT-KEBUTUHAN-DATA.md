# SATUSEHAT — Kebutuhan Data dan Verifikasi

Dokumen ini mencatat apa yang sudah dikirim BrinaDental ERM ke SATUSEHAT, apa yang belum, dan apa yang perlu dikonfirmasi dokter atau diverifikasi di sandbox sebelum integrasi dinyatakan memenuhi kewajiban (AC-27).

Acuan: playbook Rawat Jalan Gigi (v1.5), playbook Resume Medis Rawat Jalan (v7.0), katalog API Autentikasi, Patient, dan Encounter di satusehat.kemkes.go.id. Contoh payload lengkap hanya tersedia di koleksi Postman resmi dan belum dibandingkan.

## Prasyarat yang dimasukkan dokter di aplikasi

| Data | Sumber | Catatan |
|---|---|---|
| Client ID dan client secret sandbox | Portal SATUSEHAT praktik | Dimasukkan sendiri oleh dokter di Pengaturan → Integrasi SATUSEHAT. Jangan dikirim lewat chat, GitHub, atau dukungan. Secret disimpan terenkripsi DPAPI. |
| Organization ID | Registrasi praktik | |
| Location ID | Data lokasi ruang praktik di SATUSEHAT | |
| IHS number dokter | Pencarian Practitioner | |
| Kamus ICD-10 resmi | Diimpor di Data Master | Diagnosis dari kamus data uji tidak pernah dikirim. |
| Kode ICD-9-CM di Master Tindakan | Diisi dokter | Tindakan tanpa kode tidak dikirim dan ditandai perlu tinjauan. |

## Sudah dipetakan

| Resource | Isi | Kapan |
|---|---|---|
| Patient (pencarian) | IHS number dicari dari NIK (`https://fhir.kemkes.go.id/id/nik`) lalu disimpan di data pasien. Tanpa NIK, tidak ditemukan, atau cocok lebih dari satu → perlu tinjauan. | Saat pertama kali dikirim |
| Encounter | Identifier `http://sys-ids.kemkes.go.id/encounter/{organization}` = ID pemeriksaan, kelas `AMB`, pasien, dokter (`ATND`), lokasi, organisasi, periode, riwayat status `arrived` → `in-progress` → `finished`. Dikirim dengan POST saat status `in-progress`, lalu PUT dengan `finished` dan `diagnosis` setelah Condition terkirim. | Setelah pemeriksaan disahkan |
| Condition | Satu per diagnosis, ICD-10 `http://hl7.org/fhir/sid/icd-10`, kategori `encounter-diagnosis`, status klinis `active`, merujuk Encounter. Diagnosis utama diberi peringkat 1. | Setelah Encounter dibuat |
| Procedure | Satu per tindakan, ICD-9-CM `http://hl7.org/fhir/sid/icd-9-cm`, `completed`, pelaksana dokter, periode kunjungan. | Setelah Encounter dibuat |
| Koreksi | Koreksi yang disahkan mengirim ulang resource yang sama dengan PUT. Diagnosis/tindakan yang dihapus setelah terkirim ditandai perlu tinjauan; yang belum terkirim tidak dikirim. | Setelah koreksi disahkan |

## Perlu konfirmasi dokter (data belum ada di formulir)

1. **Odontogram.** Playbook mengirim setiap gigi sebagai Observation `OC000061` dengan `bodySite` kode SNOMED per nomor FDI, dan komponen permukaan (LOINC `32889-8`), kondisi gigi (SNOMED `278544002`), bahan tambalan, restorasi, dan protesa dengan daftar nilai di lampiran terminologi. Kamus kondisi gigi aplikasi saat ini adalah kamus praktik; setiap kondisi perlu dipetakan dokter ke kode Lampiran 5 resmi sebelum odontogram dapat dikirim.
2. **Anamnesis gigi.** Golongan darah, rhesus, dan status kehamilan (Observation survey) belum ada di formulir.
3. **Pemeriksaan gigi lain.** OHIS (indeks debris dan kalkulus pada 6 gigi indeks), oklusi, torus palatinus/mandibularis, palatum, diastema, anomali gigi, dan jumlah D/M/F belum ada di formulir.
4. **Keluhan utama.** Saat ini teks bebas di Subjektif; playbook memakai Condition kategori `chief-complaint` dengan kode terminologi.
5. **Cara keluar dan kondisi saat pulang.** `Encounter.hospitalization.dischargeDisposition` ditandai wajib di halaman Encounter; belum ada isian.
6. **Edukasi, prognosis, rencana dan instruksi tindak lanjut.** Tindak lanjut tersimpan sebagai teks; pemetaan ke Procedure edukasi, ClinicalImpression, dan ServiceRequest belum dibuat.
7. **Resume medis (Composition).** Belum dibuat.

## Perlu verifikasi di sandbox

1. Kode `Encounter.diagnosis.use` untuk diagnosis utama/sekunder. Dokumentasi yang terbaca hanya memuat `AD` dan `CC`; aplikasi memakai `DD` dari `http://terminology.hl7.org/CodeSystem/diagnosis-role` dengan `rank`.
2. Apakah Encounter boleh dibuat setelah kunjungan selesai dengan riwayat status lengkap.
3. Sistem identifier Procedure (`http://sys-ids.kemkes.go.id/procedure/{organization}` diasumsikan mengikuti pola Encounter/Condition).
4. Pembaruan Condition dan Procedure dengan PUT, serta penanganan diagnosis yang dihapus setelah terkirim.
5. Pencarian resource berdasarkan identifier (dipakai untuk mencegah data ganda bila respons hilang setelah tersimpan).
6. Ekstensi Encounter v7.0 (`EncounterToFacility`, `EncounterToSpecialty`, `EncounterToEpisode`) dan atribut wajib lain yang muncul dalam validasi sandbox.

Langkah verifikasi setelah kredensial sandbox tersedia: jalankan uji sandbox otomatis (di bawah), lalu ulangi sekali lewat aplikasi: isi konfigurasi, Tes koneksi, buat pemeriksaan dengan pasien uji sandbox, sahkan, Kirim sekarang. Catat setiap penolakan sebagai temuan.

## Uji sandbox otomatis

`npm run uji:satusehat-sandbox` menjalankan skenario berikut terhadap sandbox resmi (`api-satusehat-stg.dto.kemkes.go.id`), memakai database uji terpisah di komputer pengembang:

1. Tes koneksi dengan kredensial sandbox.
2. Pasien uji sandbox dicari dari NIK, lalu satu kunjungan dengan dua diagnosis ICD-10 dan satu tindakan ICD-9-CM disahkan. Encounter, Condition, dan Procedure harus diterima, lalu Encounter dibaca ulang dari sandbox (status `finished`, diagnosis lengkap). Butir 1–3 dan 6 di atas terjawab di sini: penolakan sandbox tercatat beserta pesannya.
3. Kirim ulang tidak membuat resource ganda (butir 5).
4. Koreksi mengganti diagnosis sekunder: resource yang sama diperbarui dengan PUT, dan diagnosis yang dihapus ditandai perlu tinjauan (butir 4).

Hasilnya, termasuk pesan penolakan dari sandbox, ditulis ke `.devdata/satusehat-sandbox/laporan-<waktu>.md`. Laporan tidak memuat client secret.

Variabel lingkungan yang diisi sendiri oleh pemegang kredensial di terminalnya (jangan disimpan di repo, chat, atau dukungan):

| Variabel | Isi |
|---|---|
| `SS_SANDBOX_CLIENT_ID`, `SS_SANDBOX_CLIENT_SECRET` | Kredensial sandbox praktik |
| `SS_SANDBOX_ORGANIZATION_ID`, `SS_SANDBOX_LOCATION_ID` | ID organisasi dan lokasi sandbox |
| `SS_SANDBOX_PRACTITIONER_IHS` | IHS number dokter uji sandbox |
| `SS_SANDBOX_NIK_PASIEN` | NIK salah satu pasien uji dari daftar resmi sandbox |
| `SS_SANDBOX_ICD10`, `SS_SANDBOX_ICD9CM` (opsional) | Kode pengganti, format `K02.1:Caries of dentine,K04.0:Pulpitis` dan `23.2:Restoration of tooth by filling` |

Contoh di PowerShell (nilai diketik sendiri, client secret tidak tampil di layar, terminal ditutup setelah selesai):

```powershell
$env:SS_SANDBOX_CLIENT_ID = Read-Host "Client ID"
$env:SS_SANDBOX_CLIENT_SECRET = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host "Client secret" -AsSecureString)))
$env:SS_SANDBOX_ORGANIZATION_ID = Read-Host "Organization ID"
$env:SS_SANDBOX_LOCATION_ID = Read-Host "Location ID"
$env:SS_SANDBOX_PRACTITIONER_IHS = Read-Host "IHS dokter"
$env:SS_SANDBOX_NIK_PASIEN = Read-Host "NIK pasien uji sandbox"
npm run uji:satusehat-sandbox
```

Tanpa variabel itu, uji dilewati dengan pesan yang menyebut variabel yang kurang. CI menjalankan skenario yang sama terhadap server tiruan (`SS_SANDBOX_TIRUAN=1`) agar alat ini tetap berfungsi; itu bukan bukti kesesuaian dengan sandbox resmi.

## Gate produksi

Aplikasi hanya mengizinkan lingkungan sandbox. Akses produksi baru dibuka setelah registrasi praktik, kelengkapan data klinis di atas, dan pengiriman sandbox diverifikasi bersama pihak berwenang.
