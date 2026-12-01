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
  buat: (jalur: string, nama: string) => Promise<{ id: string; pdf: Uint8Array; halaman: number }>;
  cetak: (id: string) => Promise<{ ok: boolean; alasan: string | null }>;
  simpan: (id: string) => Promise<string | null>;
  tutup: (id: string) => Promise<void>;
  bukaFolder: (berkas: string) => Promise<boolean>;
};

export type BrinaDentalBridge = {
  retry: () => Promise<void>;
  openLogs: () => Promise<string>;
  info: () => Promise<AppInfo>;
  setTheme: (pref: ThemePref) => Promise<"light" | "dark">;
  setSidebarCollapsed: (collapsed: boolean) => Promise<boolean>;
  recheckInternet: () => Promise<void>;
  onInternet: (cb: (state: InternetState) => void) => () => void;
  onSessionLocked: (cb: () => void) => () => void;
  print: () => Promise<boolean>;
  dokumen: JembatanDokumen;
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
