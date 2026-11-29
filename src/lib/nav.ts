import { Database, FileText, History, LayoutDashboard, Settings, Users, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; group: "aktivitas" | "konfigurasi" };

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, group: "aktivitas" },
  { href: "/pasien", label: "Data Pasien", icon: Users, group: "aktivitas" },
  { href: "/rekam-medis", label: "Rekam Medis", icon: FileText, group: "aktivitas" },
  { href: "/riwayat", label: "Riwayat Pemeriksaan", icon: History, group: "aktivitas" },
  { href: "/master", label: "Data Master", icon: Database, group: "konfigurasi" },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings, group: "konfigurasi" },
];
