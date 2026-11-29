import type { KondisiGigi } from "@/server/pemeriksaan/odontogram";
import { ContohSimbol } from "./visual";

export function LegendaOdontogram({ kamus }: { kamus: KondisiGigi[] }) {
  return (
    <section aria-labelledby="judul-legenda" className="flex flex-col gap-3">
      <h3 id="judul-legenda" className="text-caption font-medium text-muted-foreground">
        Legenda
      </h3>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-caption">
        <li className="flex items-center gap-2">
          <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
            <rect
              x="2"
              y="2"
              width="16"
              height="16"
              rx="2"
              fill="var(--surface)"
              stroke="var(--control-border)"
              strokeDasharray="2.5 2"
            />
          </svg>
          Belum diperiksa (garis putus-putus)
        </li>
        <li className="flex items-center gap-2">
          <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
            <rect x="2" y="2" width="16" height="16" rx="2" fill="var(--surface)" stroke="var(--control-border)" />
            <path d="M11,3 l3,3 l5,-6" stroke="var(--success)" strokeWidth="1.8" fill="none" />
          </svg>
          Normal (garis utuh dan centang)
        </li>
        <li className="flex items-center gap-2">
          <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
            <rect x="2" y="2" width="16" height="16" rx="2" fill="var(--surface)" stroke="var(--control-border)" />
            <circle cx="10" cy="10" r="2.6" fill="var(--foreground)" />
          </svg>
          Titik: lebih dari satu temuan pada permukaan
        </li>
        {kamus.map((k) => (
          <li key={k.id} className="flex items-center gap-2">
            <ContohSimbol simbol={k.simbol} warna={k.warna} cakupan={k.cakupan} />
            <span>
              <span className="font-semibold">{k.singkatan}</span> {k.nama}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
