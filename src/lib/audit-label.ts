const LABEL: Record<string, string> = {
  "setup.selesai": "Setup awal selesai",
  "sesi.mulai": "Masuk",
  "sesi.akhir": "Keluar",
  "sesi.akhir_massal": "Sesi diakhiri saat aplikasi dimulai",
  "sesi.kunci": "Sesi dikunci",
  "sesi.buka": "Kunci sesi dibuka",
  "sesi.buka_gagal": "Gagal membuka kunci sesi",
  "login.gagal": "Gagal masuk",
  "pemulihan.berhasil": "Akses dipulihkan dengan kode pemulihan",
  "pemulihan.gagal": "Gagal memulihkan akses",
  "verifikasi.gagal": "Kata sandi salah saat verifikasi",
  "akun.ganti_password": "Kata sandi diganti",
  "akun.ganti_kode_pemulihan": "Kode pemulihan diganti",
  "keamanan.ubah_idle": "Durasi kunci otomatis diubah",
  "profil.ubah": "Profil diubah",
  "pasien.buat": "Pasien didaftarkan",
  "pasien.ubah": "Data pasien diubah",
  "pasien.lihat": "Detail pasien dibuka",
  "pemeriksaan.buat": "Pemeriksaan dibuat",
  "pemeriksaan.buka": "Pemeriksaan dibuka",
  "pemeriksaan.finalisasi": "Pemeriksaan difinalisasi",
  "pemeriksaan.koreksi_buat": "Koreksi dibuat",
  "pemeriksaan.koreksi_sahkan": "Koreksi disahkan",
  "pemeriksaan.koreksi_buang": "Koreksi dibuang",
  "pemeriksaan.batal": "Pemeriksaan dibatalkan",
  "odontogram.baseline": "Odontogram memakai titik awal",
  "consent.keputusan": "Keputusan consent dicatat",
  "consent.layar_pasien_mulai": "Layar pasien dibuka",
  "consent.layar_pasien_selesai": "Layar pasien ditutup",
  "consent.layar_pasien_gagal": "Kata sandi salah di layar pasien",
  "pembayaran.catat": "Pembayaran dicatat",
  "pembayaran.ubah": "Pembayaran diubah",
  "pembayaran.hapus": "Pembayaran dihapus",
  "master.tindakan_buat": "Master tindakan ditambah",
  "master.tindakan_ubah": "Master tindakan diubah",
  "master.kondisi_buat": "Kondisi gigi ditambah",
  "master.kondisi_ubah": "Kondisi gigi diubah",
  "master.jenis_pasien_buat": "Jenis pasien ditambah",
  "master.jenis_pasien_ubah": "Jenis pasien diubah",
  "icd10.impor": "Daftar diagnosis diimpor",
  "backup.berhasil": "Backup dibuat",
  "backup.gagal": "Backup gagal",
  "backup.pengaturan": "Pengaturan backup diubah",
  "restore.mulai": "Pemulihan dimulai",
  "restore.selesai": "Data dipulihkan dari backup",
  "restore.autentikasi_gagal": "Kata sandi salah saat pemulihan",
  "audit.verifikasi": "Integritas audit diverifikasi",
  "pembaruan.siap": "Pembaruan disiapkan (backup sebelum pembaruan)",
  "pembaruan.selesai": "Aplikasi diperbarui",
  "pembaruan.gagal": "Pembaruan belum berhasil",
  "migrasi.diterapkan": "Struktur data diperbarui",
  "satusehat.konfigurasi": "Konfigurasi SATUSEHAT diubah",
  "satusehat.tes": "Koneksi SATUSEHAT diuji",
  "satusehat.ihs_pasien": "IHS number pasien ditemukan",
  "satusehat.terkirim": "Pemeriksaan terkirim ke SATUSEHAT",
  "satusehat.bermasalah": "Pengiriman SATUSEHAT perlu perhatian",
  "satusehat.kirim_ulang": "Pengiriman SATUSEHAT diulang",
  "dokumen.pratinjau": "Dokumen dipratinjau",
  "dokumen.cetak": "Dokumen dicetak",
  "dokumen.pdf": "Dokumen disimpan sebagai PDF",
};

export function labelAudit(aksi: string) {
  return LABEL[aksi] ?? aksi;
}

export function ringkasAudit(r: Record<string, unknown>) {
  return Object.entries(r)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object")
    .slice(0, 4)
    .map(([k, v]) => `${k}: ${String(v).slice(0, 60)}`)
    .join(" · ");
}
