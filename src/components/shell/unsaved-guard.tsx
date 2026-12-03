"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Event untuk navigasi lewat kode (misalnya pintasan keyboard) agar tetap melewati penjaga perubahan. */
export const NAVIGASI_TERJAGA = "bd:navigasi";

/**
 * Berpindah halaman lewat kode. Bila ada perubahan yang belum disimpan, penjaga menahan perpindahan dan menanyakan
 * dokter lebih dulu, sama seperti klik tautan (APPLICATION_AUDIT.md B-06).
 */
export function navigasiTerjaga(tujuan: string, lanjut: (tujuan: string) => void) {
  const e = new CustomEvent<string>(NAVIGASI_TERJAGA, { detail: tujuan, cancelable: true });
  if (window.dispatchEvent(e)) lanjut(tujuan);
}

export function UnsavedGuard({ aktif }: { aktif: boolean }) {
  const router = useRouter();
  const [tujuan, setTujuan] = React.useState<string | null>(null);

  React.useEffect(() => {
    void window.brinadental?.setDirty(aktif);
    return () => {
      void window.brinadental?.setDirty(false);
    };
  }, [aktif]);

  React.useEffect(() => {
    if (!aktif) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.dataset.lewatiPenjaga !== undefined) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setTujuan(url.pathname + url.search + url.hash);
    };
    const onNavigasi = (e: Event) => {
      e.preventDefault();
      setTujuan((e as CustomEvent<string>).detail);
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener(NAVIGASI_TERJAGA, onNavigasi);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(NAVIGASI_TERJAGA, onNavigasi);
    };
  }, [aktif]);

  return (
    <Dialog open={tujuan !== null} onOpenChange={(o) => !o && setTujuan(null)}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Perubahan belum disimpan</DialogTitle>
          <DialogDescription>
            Jika meninggalkan halaman ini, perubahan pada formulir tidak akan tersimpan.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setTujuan(null)} autoFocus>
            Tetap di halaman
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              const t = tujuan;
              setTujuan(null);
              void window.brinadental?.setDirty(false);
              if (t) router.push(t);
            }}
          >
            Tinggalkan tanpa menyimpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
