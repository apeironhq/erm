"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Menjaga popup berisi isian agar tidak tertutup tanpa sengaja (Escape, klik di luar, Batal)
 * ketika isian sudah berubah. Isian yang belum berubah tetap langsung tertutup.
 */
export function useJagaIsian(
  tutup: () => void,
  keterangan = "Isian pada popup ini akan hilang jika ditutup sekarang.",
) {
  const kotor = React.useRef(false);
  const [tanya, setTanya] = React.useState(false);
  const tandaiKotor = React.useCallback((d: boolean) => {
    kotor.current = d;
  }, []);
  const mintaTutup = () => {
    if (kotor.current) setTanya(true);
    else tutup();
  };
  const konfirmasi = (
    <Dialog open={tanya} onOpenChange={setTanya}>
      <DialogContent size="sm" data-konfirmasi-buang>
        <DialogHeader>
          <DialogTitle>Perubahan belum disimpan</DialogTitle>
          <DialogDescription>{keterangan}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Lanjutkan mengisi
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              kotor.current = false;
              setTanya(false);
              tutup();
            }}
          >
            Tutup tanpa menyimpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
  return { tandaiKotor, mintaTutup, konfirmasi };
}
