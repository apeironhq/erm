"use client";

import { UserRoundPen, UserRoundPlus } from "lucide-react";
import { useRouter } from "next/navigation";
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
import { FormPasien, type PropsFormPasien } from "./form-pasien";

export function DialogFormPasien({
  judul,
  deskripsi,
  tutupKe,
  onTutup,
  form,
}: {
  judul: string;
  deskripsi: string;
  /** Halaman tujuan setelah ditutup, bila dialog dibuka sebagai rute sendiri. */
  tutupKe?: string;
  /** Penutup untuk dialog yang dibuka dari state halaman; menggantikan tutupKe. */
  onTutup?: () => void;
  form: PropsFormPasien;
}) {
  const router = useRouter();
  const kotor = React.useRef(false);
  const [konfirmasi, setKonfirmasi] = React.useState(false);
  const onDirty = React.useCallback((d: boolean) => {
    kotor.current = d;
  }, []);
  const keluar = () => {
    if (onTutup) onTutup();
    else if (tutupKe) router.push(tutupKe);
  };
  const tutup = () => {
    if (kotor.current) setKonfirmasi(true);
    else keluar();
  };
  const Ikon = form.mode === "buat" ? UserRoundPlus : UserRoundPen;

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && tutup()}>
        <DialogContent className="w-[min(1040px,calc(100vw-48px))]" data-dialog-pasien>
          <DialogHeader className="flex-row items-center gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-fill text-primary-on">
              <Ikon aria-hidden className="size-6" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <DialogTitle className="text-section">{judul}</DialogTitle>
              <DialogDescription>{deskripsi}</DialogDescription>
            </div>
          </DialogHeader>
          <FormPasien {...form} onBatal={tutup} onDirty={onDirty} />
        </DialogContent>
      </Dialog>
      <Dialog open={konfirmasi} onOpenChange={setKonfirmasi}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Perubahan belum disimpan</DialogTitle>
            <DialogDescription>Isian pada formulir pasien akan hilang jika ditutup sekarang.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Tetap di halaman
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                kotor.current = false;
                setKonfirmasi(false);
                keluar();
              }}
            >
              Tinggalkan tanpa menyimpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
