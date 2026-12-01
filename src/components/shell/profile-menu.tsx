"use client";

import { Lock, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { aksiKeluar, aksiKunci } from "@/app/(app)/actions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { inisial } from "@/lib/format";

const item =
  "flex h-9 w-full items-center gap-2.5 rounded-[6px] px-2.5 text-body text-foreground hover:bg-surface-hover disabled:opacity-60 [&_svg]:size-4 [&_svg]:text-muted-foreground";

export function ProfileMenu({ nama, praktik, compact }: { nama: string; praktik: string; compact: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip label={nama} side="right" disabled={!compact || open}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Menu akun ${nama}`}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-full border glass-strong glass-edge py-1 pr-4 pl-1 text-left",
              compact && "justify-center",
            )}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-fill text-caption font-semibold text-primary-on">
              {inisial(nama)}
            </span>
            {!compact && (
              <span className="hidden max-w-[200px] min-w-0 md:block">
                <span className="block truncate text-table font-medium text-foreground">{nama}</span>
                <span className="block truncate text-caption text-muted-foreground">{praktik}</span>
              </span>
            )}
          </button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent side={compact ? "right" : "bottom"} align="end" sideOffset={8} className="w-56">
        <Link href="/pengaturan?bagian=profil" className={item} onClick={() => setOpen(false)}>
          <UserRound aria-hidden /> Profil dokter & praktik
        </Link>
        <button type="button" className={item} disabled={pending} onClick={() => start(() => aksiKunci("manual"))}>
          <Lock aria-hidden /> Kunci sesi
        </button>
        <div className="my-1 h-px bg-border" />
        <button type="button" className={item} disabled={pending} onClick={() => start(() => aksiKeluar())}>
          <LogOut aria-hidden /> Keluar
        </button>
      </PopoverContent>
    </Popover>
  );
}
