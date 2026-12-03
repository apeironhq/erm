import type { PengaturanPrinter, UkuranKertas } from "@/lib/kuitansi";

export type ThemePref = "light" | "dark" | "system";
export type InternetState = "checking" | "online" | "offline";

export type AppInfo = {
  version: string;
  theme: ThemePref;
  resolvedTheme: "light" | "dark";
  sidebarCollapsed: boolean;
  internet: InternetState;
};

export type StatusPembaruan =
  | { jenis: "idle"; terkonfigurasi: boolean; terakhirDiperiksa: string | null }
  | { jenis: "memeriksa" }
  | { jenis: "terbaru"; terakhirDiperiksa: string }
  | { jenis: "offline" }
  | { jenis: "periksa-gagal"; pesan: string }
  | { jenis: "tersedia"; versi: string; catatan: string; ukuran: number | null; ditunda: boolean }
  | { jenis: "mengunduh"; versi: string; persen: number; diterima: number; total: number; kecepatan: number }
  | { jenis: "unduh-gagal"; versi: string; pesan: string }
  | { jenis: "siap"; versi: string; catatan: string; ditunda: boolean }
  | { jenis: "draf-aktif"; versi: string }
  | { jenis: "verifikasi"; versi: string }
  | { jenis: "backup"; versi: string }
  | { jenis: "siap-pasang"; versi: string; backup: string }
  | { jenis: "memasang"; versi: string }
  | { jenis: "berhasil"; versi: string; catatan: string }
  | { jenis: "gagal"; pesan: string; versi: string | null };

export type JembatanPembaruan = {
  status: () => Promise<StatusPembaruan | null>;
  periksa: () => Promise<StatusPembaruan | null>;
  unduh: () => Promise<StatusPembaruan | null>;
  siapkan: () => Promise<StatusPembaruan | null>;
  pasang: () => Promise<StatusPembaruan | null>;
  nanti: () => Promise<StatusPembaruan | null>;
  pantau: (cb: (s: StatusPembaruan) => void) => () => void;
};

export type JembatanDokumen = {
  buat: (
    jalur: string,
    nama: string,
  ) => Promise<{
    id: string;
    pdf: Uint8Array;
    halaman: number;
    kertas: { lebarMm: number; tinggiMm: number; thermal: boolean; ukuran: UkuranKertas | null };
  }>;
  cetak: (
    id: string,
    opsi?: { pakaiPengaturan?: boolean; perangkat?: string | null; salinan?: number; langsung?: boolean },
  ) => Promise<{ ok: boolean; alasan: string | null; perangkat?: string | null }>;
  cetakLangsung: (
    jalur: string,
    nama: string,
  ) => Promise<{ ok: boolean; alasan: string | null; perangkat: string | null }>;
  simpan: (id: string) => Promise<string | null>;
  tutup: (id: string) => Promise<void>;
  bukaFolder: (berkas: string) => Promise<boolean>;
};

export type JembatanEkspor = {
  simpan: (token: string, nama: string) => Promise<{ berkas: string; ukuran: number; sha256: string } | null>;
  bukaFolder: (berkas: string) => Promise<boolean>;
};

export type PrinterTersedia = { nama: string; label: string; bawaan: boolean };

export type JembatanPrinter = {
  daftar: () => Promise<PrinterTersedia[]>;
  pengaturan: () => Promise<PengaturanPrinter>;
  simpan: (nilai: PengaturanPrinter) => Promise<PengaturanPrinter>;
  tes: (nilai: PengaturanPrinter) => Promise<{ ok: boolean; alasan: string | null }>;
};

export type BrinaDentalBridge = {
  retry: () => Promise<void>;
  perbaruiVersi: () => Promise<void>;
  openLogs: () => Promise<string>;
  info: () => Promise<AppInfo>;
  setTheme: (pref: ThemePref) => Promise<"light" | "dark">;
  setSidebarCollapsed: (collapsed: boolean) => Promise<boolean>;
  recheckInternet: () => Promise<void>;
  onInternet: (cb: (state: InternetState) => void) => () => void;
  onSessionLocked: (cb: () => void) => () => void;
  print: () => Promise<boolean>;
  dokumen: JembatanDokumen;
  ekspor: JembatanEkspor;
  printer: JembatanPrinter;
  setDirty: (dirty: boolean) => Promise<void>;
  pilihFolderBackup: () => Promise<string | null>;
  pilihBerkasBackup: () => Promise<string | null>;
  pembaruan: JembatanPembaruan;
};

declare global {
  interface Window {
    brinadental?: BrinaDentalBridge;
  }
}
