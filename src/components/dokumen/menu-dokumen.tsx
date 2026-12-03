"use client";

import {
  CalendarClock,
  ChevronDown,
  FileCheck2,
  Files,
  FileSpreadsheet,
  FileSignature,
  FileText,
  History,
  IdCard,
  ListChecks,
  ReceiptText,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { LogoMark } from "@/components/brand/logo";
import { DialogEkspor } from "@/components/ekspor/dialog-ekspor";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { JENIS_DOKUMEN, jalurPratinjau, type JenisDokumen } from "@/lib/dokumen";
import { DATA_RIWAYAT } from "@/lib/ekspor";
import { cn } from "@/lib/cn";

function IkonGigi({ className }: { className?: string }) {
  return <LogoMark className={cn("text-current", className)} />;
}

/** Ikon tiap jenis dokumen, sama dengan ikon tab workspace bila jenisnya ada di sana. */
const IKON: Record<JenisDokumen, LucideIcon | typeof IkonGigi> = {
  identitas: IdCard,
  riwayat: History,
  salinan: Files,
  "rekam-medis": FileText,
  resume: FileCheck2,
  odontogram: IkonGigi,
  rencana: ListChecks,
  "tindak-lanjut": CalendarClock,
  tindakan: Stethoscope,
  pembayaran: ReceiptText,
  consent: FileSignature,
  laporan: FileSpreadsheet,
};

export type ItemDokumen = {
  jenis: JenisDokumen;
  id: string;
  versi?: number | null;
  label?: string;
  keterangan?: string;
  nonaktif?: string;
};

export function MenuDokumen({
  item,
  catatan,
  variant = "outline",
  label = "Dokumen",
  eksporPasien,
}: {
  item: ItemDokumen[];
  catatan?: string;
  variant?: "outline" | "primary" | "secondary";
  label?: string;
  /** Menambahkan "Ekspor riwayat" untuk satu pasien. */
  eksporPasien?: { id: string; nonaktif?: string };
}) {
  const [buka, setBuka] = React.useState(false);
  const [ekspor, setEkspor] = React.useState(false);
  const kelas = "flex items-start gap-2.5 rounded-[10px] px-3 py-2 text-left";
  return (
    <>
      <Popover open={buka} onOpenChange={setBuka}>
        <PopoverTrigger asChild>
          <Button variant={variant} aria-haspopup="menu">
            <FileText /> {label} <ChevronDown className="opacity-70" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80" aria-label="Pilih dokumen">
          {catatan && <p className="px-3 pt-2 pb-1.5 text-caption text-muted-foreground">{catatan}</p>}
          <ul className="-mr-1 flex max-h-[min(60vh,420px)] flex-col overflow-y-auto pr-1" role="menu">
            {item.map((it) => {
              const judul = it.label ?? JENIS_DOKUMEN[it.jenis].judul;
              const Ikon = IKON[it.jenis];
              const isi = (
                <>
                  <Ikon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-body font-medium">{judul}</span>
                    {(it.nonaktif ?? it.keterangan) && (
                      <span className="text-caption text-muted-foreground">{it.nonaktif ?? it.keterangan}</span>
                    )}
                  </span>
                </>
              );
              return (
                <li key={`${it.jenis}-${it.id}`} role="none">
                  {it.nonaktif ? (
                    <span role="menuitem" aria-disabled className={cn(kelas, "cursor-not-allowed opacity-60")}>
                      {isi}
                    </span>
                  ) : (
                    <Link
                      role="menuitem"
                      href={jalurPratinjau(it.jenis, it.id, it.versi)}
                      onClick={() => setBuka(false)}
                      className={cn(kelas, "transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover")}
                    >
                      {isi}
                    </Link>
                  )}
                </li>
              );
            })}
            {eksporPasien && (
              <li role="none" className="mt-1 border-t border-border pt-1">
                <button
                  type="button"
                  role="menuitem"
                  disabled={!!eksporPasien.nonaktif}
                  onClick={() => {
                    setBuka(false);
                    setEkspor(true);
                  }}
                  className={cn(
                    kelas,
                    "w-full transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent",
                  )}
                >
                  <FileSpreadsheet aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-body font-medium">Ekspor riwayat</span>
                    <span className="text-caption text-muted-foreground">
                      {eksporPasien.nonaktif ?? "Kunjungan, diagnosis, tindakan, atau pembayaran"}
                    </span>
                  </span>
                </button>
              </li>
            )}
          </ul>
        </PopoverContent>
      </Popover>
      {eksporPasien && (
        <DialogEkspor
          open={ekspor}
          onOpenChange={setEkspor}
          pilihanData={DATA_RIWAYAT}
          filter={{ pasienId: eksporPasien.id }}
          keterangan="Riwayat pasien ini, seluruh kunjungan final dan batal. Draf tidak ikut diekspor."
        />
      )}
    </>
  );
}
