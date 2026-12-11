"use client";

import { CircleAlert, Database, DatabaseBackup, HardDrive, Loader2, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatUkuran, ruangDiskKritis } from "@/lib/backup";
import { cn } from "@/lib/cn";
import type { InternetState } from "@/types/brinadental";

type DbState = "checking" | "ok" | "error";

const POLL_MS = 15_000;
// Setelah gagal, cek ulang cepat; status merah baru tampil bila gagal beruntun, bukan karena satu kali tersendat.
const POLL_GAGAL_MS = 3_000;
const BATAS_GAGAL = 2;

export function StatusBar({
  version,
  backupTerlambat = false,
  diskRendah = null,
}: {
  version: string;
  backupTerlambat?: boolean;
  diskRendah?: { drive: string; bebas: number } | null;
}) {
  const [db, setDb] = useState<DbState>("checking");
  const [internet, setInternet] = useState<InternetState>("checking");

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let gagal = 0;
    let berjalan = false;
    const check = async () => {
      if (berjalan) return;
      berjalan = true;
      clearTimeout(timer);
      let ok = false;
      try {
        ok = (await fetch("/api/health", { cache: "no-store" })).ok;
      } catch {}
      berjalan = false;
      if (!alive) return;
      gagal = ok ? 0 : gagal + 1;
      if (ok) setDb("ok");
      else if (gagal >= BATAS_GAGAL) setDb("error");
      timer = setTimeout(check, ok ? POLL_MS : POLL_GAGAL_MS);
    };
    const saatKembali = () => {
      if (document.visibilityState === "visible") void check();
    };
    void check();
    document.addEventListener("visibilitychange", saatKembali);
    window.addEventListener("online", saatKembali);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", saatKembali);
      window.removeEventListener("online", saatKembali);
    };
  }, []);

  useEffect(() => {
    const bridge = window.brinadental;
    if (!bridge) return;
    void bridge.info().then((i) => setInternet(i.internet));
    return bridge.onInternet(setInternet);
  }, []);

  return (
    <footer
      role="status"
      aria-live="polite"
      className="glass flex h-8 shrink-0 items-center gap-5 border-t px-5 text-caption text-muted-foreground lg:px-8"
    >
      <span className={cn("flex items-center gap-1.5", db === "error" && "font-medium text-danger")}>
        {db === "checking" && <Loader2 aria-hidden className="size-3.5 animate-spin" />}
        {db === "ok" && <Database aria-hidden className="size-3.5" />}
        {db === "error" && <CircleAlert aria-hidden className="size-3.5" />}
        {db === "checking"
          ? "Memeriksa database…"
          : db === "ok"
            ? "Database terhubung"
            : "Database lokal tidak terhubung"}
      </span>
      {backupTerlambat && (
        <Link
          href="/pengaturan?bagian=backup"
          className="flex items-center gap-1.5 font-medium text-warning hover:underline"
          data-backup-terlambat
        >
          <DatabaseBackup aria-hidden className="size-3.5" /> Backup harian terlewat
        </Link>
      )}
      {diskRendah && (
        <Link
          href="/pengaturan?bagian=database"
          className={cn(
            "flex items-center gap-1.5 font-medium hover:underline",
            ruangDiskKritis(diskRendah.bebas) ? "text-danger" : "text-warning",
          )}
          title="Backup, pembaruan, dan database memerlukan ruang kosong. Kosongkan ruang di drive ini."
          data-disk-rendah={diskRendah.bebas}
        >
          <HardDrive aria-hidden className="size-3.5" /> Ruang {diskRendah.drive} tinggal{" "}
          {formatUkuran(diskRendah.bebas)}
        </Link>
      )}
      <span className="flex items-center gap-1.5">
        {internet === "offline" ? (
          <WifiOff aria-hidden className="size-3.5" />
        ) : (
          <Wifi aria-hidden className="size-3.5" />
        )}
        {internet === "checking"
          ? "Internet: memeriksa…"
          : internet === "online"
            ? "Internet: Online"
            : "Internet: Offline"}
      </span>
      <span className="ml-auto font-mono tabular">v{version}</span>
    </footer>
  );
}
