import { Search } from "lucide-react";
import Link from "next/link";
import { ProfileMenu } from "./profile-menu";

export function TopBar({ dokter, praktik }: { dokter: string; praktik: string }) {
  return (
    <header
      className="drag-region glass relative z-20 flex h-16 shrink-0 items-center gap-4 border-b pl-5 lg:pl-8"
      style={{ paddingRight: "calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 32px)" }}
    >
      <Link
        href="/pasien?cari=1"
        aria-label="Buka pencarian pasien (Ctrl+K)"
        className="no-drag group flex h-11 w-full max-w-[440px] min-w-0 items-center gap-3 rounded-full border glass-strong glass-edge px-4 text-body text-muted-foreground transition-colors"
      >
        <Search aria-hidden className="size-[18px] shrink-0 group-hover:text-primary-text" strokeWidth={1.9} />
        <span className="truncate">Cari pasien, nomor RM, atau NIK</span>
        <kbd className="ml-auto hidden shrink-0 rounded-[7px] border border-border bg-surface-subtle px-1.5 py-px font-sans text-[11px] font-medium text-muted-foreground sm:block">
          Ctrl K
        </kbd>
      </Link>
      <div className="no-drag ml-auto shrink-0">
        <ProfileMenu nama={dokter} praktik={praktik} compact={false} />
      </div>
    </header>
  );
}
