"use client";

import { CircleAlert, Database, DatabaseBackup, HardDrive, Loader2, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatUkuran } from "@/lib/backup";
import { cn } from "@/lib/cn";
import type { InternetState } from "@/types/brinadental";

type DbState = "checking" | "ok" | "error";

const POLL_MS = 15_000;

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
    const check = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        if (alive) setDb(res.ok ? "ok" : "error");
      } catch {
        if (alive) setDb("error");
      }
      if (alive) timer = setTimeout(check, POLL_MS);
    };
    void check();
    return () => {
      alive = false;
      clearTimeout(timer);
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
          className="flex items-center gap-1.5 font-medium text-warning hover:underline"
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
