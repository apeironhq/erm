"use client";

import { ChevronDown, FileText } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { JENIS_DOKUMEN, jalurPratinjau, type JenisDokumen } from "@/lib/dokumen";
import { cn } from "@/lib/cn";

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
}: {
  item: ItemDokumen[];
  catatan?: string;
  variant?: "outline" | "primary" | "secondary";
  label?: string;
}) {
  const [buka, setBuka] = React.useState(false);
  return (
    <Popover open={buka} onOpenChange={setBuka}>
      <PopoverTrigger asChild>
        <Button variant={variant} aria-haspopup="menu">
          <FileText /> {label} <ChevronDown className="opacity-70" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80" aria-label="Pilih dokumen">
        {catatan && <p className="px-3 pt-2 pb-1.5 text-caption text-muted-foreground">{catatan}</p>}
        <ul className="flex flex-col" role="menu">
          {item.map((it) => {
            const judul = it.label ?? JENIS_DOKUMEN[it.jenis].judul;
            const isi = (
              <>
                <span className="text-body font-medium">{judul}</span>
                {(it.nonaktif ?? it.keterangan) && (
                  <span className="text-caption text-muted-foreground">{it.nonaktif ?? it.keterangan}</span>
                )}
              </>
            );
            const kelas = "flex flex-col gap-0.5 rounded-[10px] px-3 py-2 text-left";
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
        </ul>
      </PopoverContent>
    </Popover>
  );
}
