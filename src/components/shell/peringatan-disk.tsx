"use client";

import { HardDrive } from "lucide-react";
import Link from "next/link";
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
import { AMBANG_RUANG_KRITIS, formatUkuran } from "@/lib/backup";

const KUNCI = "bd_peringatan_disk";

function bacaTanda() {
  try {
    return localStorage.getItem(KUNCI);
  } catch {
    return null;
  }
}

function tulisTanda(nilai: string) {
  try {
    localStorage.setItem(KUNCI, nilai);
  } catch {
    // Penyimpanan lokal tidak tersedia: peringatan tetap tampil.
  }
}

/**
 * Peringatan tegas saat ruang drive data di bawah 2 GB. Tampil paling banyak sekali sehari agar tidak mengganggu;
 * peringatan di status bar tetap terlihat sepanjang waktu.
 */
export function PeringatanDiskKritis({ drive, bebas }: { drive: string; bebas: number }) {
  const [buka, setBuka] = React.useState(false);

  React.useEffect(() => {
    const hariIni = new Date().toLocaleDateString("sv-SE");
    if (bacaTanda() === hariIni) return;
    // Ditunda sebentar agar halaman selesai tampil lebih dulu. Tanda "sudah tampil hari ini" baru ditulis saat
    // peringatan benar-benar tampil, sehingga efek yang dijalankan ulang tidak menelannya.
    const t = window.setTimeout(() => {
      tulisTanda(hariIni);
      setBuka(true);
    }, 800);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <Dialog open={buka} onOpenChange={setBuka}>
      <DialogContent size="sm" data-peringatan-disk>
        <DialogHeader className="flex-row items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-danger-bg text-danger">
            <HardDrive aria-hidden className="size-6" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <DialogTitle>Ruang drive {drive} hampir habis</DialogTitle>
            <DialogDescription>
              Tersisa {formatUkuran(bebas)}. Di bawah {formatUkuran(AMBANG_RUANG_KRITIS)}, backup, pembaruan, dan
              database dapat gagal. Hapus atau pindahkan berkas yang tidak diperlukan dari drive ini.
            </DialogDescription>
          </div>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Nanti saja
            </Button>
          </DialogClose>
          <Button asChild variant="primary">
            <Link href="/pengaturan?bagian=database" onClick={() => setBuka(false)}>
              Lihat ruang disk
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
