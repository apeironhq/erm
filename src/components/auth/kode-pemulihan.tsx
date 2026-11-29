"use client";

import { Check, Copy, Printer } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { tampilkanKodePemulihan } from "@/lib/recovery-code";

export function KodePemulihanTampil({ kode }: { kode: string }) {
  const [tersalin, setTersalin] = React.useState(false);
  const tampil = tampilkanKodePemulihan(kode);
  return (
    <div className="flex flex-col gap-3">
      <div
        data-print-only-target
        className="rounded-panel border border-border bg-surface-subtle px-4 py-5 text-center font-mono text-section tracking-wider tabular select-all"
        aria-label="Kode pemulihan"
      >
        {tampil}
      </div>
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(tampil);
              setTersalin(true);
              toast.success("Kode pemulihan disalin");
            } catch {
              toast.error("Kode belum dapat disalin. Catat secara manual.");
            }
          }}
        >
          {tersalin ? <Check /> : <Copy />} Salin
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={async () => {
            const ok = await window.brinadental?.print();
            if (ok === false) toast.error("Pencetakan dibatalkan atau gagal.");
          }}
        >
          <Printer /> Cetak
        </Button>
      </div>
    </div>
  );
}
