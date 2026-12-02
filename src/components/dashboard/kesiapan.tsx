import { ChevronRight, CircleCheck, CircleDashed, CircleHelp, ClipboardCheck } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import type { ItemKesiapan } from "@/server/kesiapan";

/** Checklist persiapan instalasi; hilang sendiri setelah semua butir selesai. */
export function KartuKesiapan({ item }: { item: ItemKesiapan[] }) {
  const selesai = item.filter((i) => i.selesai === true).length;
  if (selesai === item.length) return null;
  return (
    <section
      aria-labelledby="judul-kesiapan"
      className="mb-5 flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
      data-kesiapan
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-tile-aqua text-tile-aqua-text">
          <ClipboardCheck aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="judul-kesiapan" className="text-panel font-semibold">
            Persiapan praktik
          </h2>
          <p className="text-caption text-muted-foreground">
            Lengkapi sebelum memakai aplikasi untuk data pasien nyata
          </p>
        </div>
        <span className="text-caption text-muted-foreground tabular" data-kesiapan-jumlah>
          {selesai} dari {item.length} selesai
        </span>
      </div>
      <ul className="grid gap-x-6 gap-y-1 lg:grid-cols-2">
        {item.map((i) => {
          const Ikon = i.selesai === true ? CircleCheck : i.selesai === null ? CircleHelp : CircleDashed;
          const isi = (
            <>
              <Ikon
                aria-hidden
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  i.selesai === true ? "text-success" : i.selesai === null ? "text-warning" : "text-muted-foreground",
                )}
              />
              <span className="min-w-0 flex-1">
                <span className={cn("block text-body", i.selesai === true && "text-muted-foreground line-through")}>
                  {i.label}
                </span>
                <span className="block text-caption text-muted-foreground">
                  {i.selesai === null ? "Belum dapat diperiksa saat ini" : i.keterangan}
                </span>
              </span>
              {i.selesai !== true && (
                <ChevronRight aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              )}
            </>
          );
          return (
            <li key={i.kode} data-kesiapan-item={i.kode} data-selesai={i.selesai === true ? "" : undefined}>
              {i.selesai === true ? (
                <div className="flex items-start gap-2.5 rounded-field px-2 py-2">
                  {isi}
                  <span className="sr-only">Selesai</span>
                </div>
              ) : (
                <Link
                  href={i.href}
                  className="flex items-start gap-2.5 rounded-field px-2 py-2 transition-colors hover:bg-surface-hover"
                >
                  {isi}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
