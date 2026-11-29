"use client";

import * as React from "react";
import type { StatusPembaruan } from "@/types/brinadental";

export function usePembaruan() {
  const [status, setStatus] = React.useState<StatusPembaruan | null>(null);
  React.useEffect(() => {
    const p = window.brinadental?.pembaruan;
    if (!p) return;
    void p.status().then((s) => s && setStatus(s));
    return p.pantau(setStatus);
  }, []);
  const aksi = React.useMemo(() => {
    const p = typeof window === "undefined" ? undefined : window.brinadental?.pembaruan;
    const jalankan = (fn?: () => Promise<StatusPembaruan | null>) => async () => {
      const s = await fn?.();
      if (s) setStatus(s);
    };
    return {
      periksa: jalankan(p?.periksa),
      unduh: jalankan(p?.unduh),
      siapkan: jalankan(p?.siapkan),
      pasang: jalankan(p?.pasang),
      nanti: jalankan(p?.nanti),
    };
  }, []);
  return { status, ...aksi, tersedia: !!status };
}

export function formatMb(byte: number) {
  return `${(byte / 1024 / 1024).toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`;
}
