import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { inisial } from "@/lib/format";
import { cn } from "@/lib/cn";

const NADA = [
  "bg-tile-teal text-tile-teal-text",
  "bg-tile-aqua text-tile-aqua-text",
  "bg-tile-mint text-tile-mint-text",
  "bg-tile-amber text-tile-amber-text",
  "bg-tile-rose text-tile-rose-text",
] as const;

export type Nada = "teal" | "aqua" | "mint" | "amber" | "rose";

export const KELAS_NADA: Record<Nada, string> = {
  teal: NADA[0],
  aqua: NADA[1],
  mint: NADA[2],
  amber: NADA[3],
  rose: NADA[4],
};

function nadaDari(kunci: string) {
  let h = 0;
  for (let i = 0; i < kunci.length; i++) h = (h * 31 + kunci.charCodeAt(i)) >>> 0;
  return NADA[h % NADA.length];
}

export function AvatarPasien({ nama, kunci, className }: { nama: string; kunci: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full text-caption font-semibold tracking-[0.02em]",
        nadaDari(kunci),
        className,
      )}
    >
      {inisial(nama)}
    </span>
  );
}

export function SelPasien({
  id,
  nama,
  nomorRm,
  keterangan,
  href,
  akhiran,
}: {
  id: string;
  nama: string;
  nomorRm: string;
  keterangan?: React.ReactNode;
  href?: string;
  akhiran?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <AvatarPasien nama={nama} kunci={id} />
      <div className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          {href ? (
            <Link href={href} className="truncate font-medium text-foreground hover:text-primary-text hover:underline">
              {nama}
            </Link>
          ) : (
            <span className="truncate font-medium">{nama}</span>
          )}
          {akhiran}
        </span>
        <span className="truncate text-caption text-muted-foreground">
          <span className="font-mono">{nomorRm}</span>
          {keterangan && <> · {keterangan}</>}
        </span>
      </div>
    </div>
  );
}

export function SelTanggal({ tanggal, jam }: { tanggal: string; jam: string }) {
  return (
    <div className="flex flex-col tabular">
      <span className="font-medium whitespace-nowrap">{tanggal}</span>
      <span className="text-caption text-muted-foreground">{jam}</span>
    </div>
  );
}

export function KepalaTabel({
  ikon: Ikon,
  judul,
  jumlah,
  nada = "teal",
  aksi,
}: {
  ikon: LucideIcon;
  judul: string;
  jumlah?: React.ReactNode;
  nada?: Nada;
  aksi?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-5 pt-5 pb-4">
      <span className={cn("flex size-9 items-center justify-center rounded-[10px]", KELAS_NADA[nada])}>
        <Ikon aria-hidden className="size-[18px]" strokeWidth={1.8} />
      </span>
      <h2 className="text-panel font-semibold">{judul}</h2>
      {jumlah !== undefined && <span className="text-body text-muted-foreground tabular">{jumlah}</span>}
      {aksi && <div className="ml-auto">{aksi}</div>}
    </div>
  );
}
