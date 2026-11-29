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
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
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
