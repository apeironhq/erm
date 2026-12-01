"use client";

import { Check, Copy, Printer } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { tampilkanKodePemulihan } from "@/lib/recovery-code";

export function KodePemulihanTampil({ kode }: { kode: string }) {
  const [tersalin, setTersalin] = React.useState(false);
  const tampil = tampilkanKodePemulihan(kode);
  return (
    <div className="flex h-12 items-center gap-1 rounded-field border border-field-line bg-surface-subtle pr-1.5 pl-4">
      <span
        data-print-only-target
        className="min-w-0 flex-1 truncate font-mono text-panel tracking-wide tabular select-all"
        aria-label="Kode pemulihan"
      >
        {tampil}
      </span>
      <Tooltip label={tersalin ? "Tersalin" : "Salin kode"}>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Salin"
          className="print:hidden"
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
          {tersalin ? <Check /> : <Copy />}
        </Button>
      </Tooltip>
      <Tooltip label="Cetak kode">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Cetak"
          className="print:hidden"
          onClick={async () => {
            const ok = await window.brinadental?.print();
            if (ok === false) toast.error("Pencetakan dibatalkan atau gagal.");
          }}
        >
          <Printer />
        </Button>
      </Tooltip>
    </div>
  );
}
