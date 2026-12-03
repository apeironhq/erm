import { Minus, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { AngkaBerjalan } from "@/components/dashboard/angka-berjalan";
import { KELAS_NADA, type Nada } from "@/components/ui/identitas";
import { cn } from "@/lib/cn";

const WARNA_BAR: Record<Nada, string> = {
  teal: "bg-tile-teal-text",
  aqua: "bg-tile-aqua-text",
  mint: "bg-tile-mint-text",
  amber: "bg-tile-amber-text",
  rose: "bg-tile-rose-text",
};

export type PropsKartuStat = {
  label: string;
  nilai: number | ReactNode;
  keterangan?: string;
  ikon: LucideIcon;
  nada: Nada;
  id?: string;
  rupiah?: boolean;
  bagian?: { nilai: number; total: number; label: string };
  tren?: { teks: string; arah: "naik" | "turun" | "tetap" };
  metrik?: { ikon: LucideIcon; label: string; nilai: string }[];
  seri?: { data: number[]; jenis: "garis" | "batang"; label: string };
};

const WARNA_GARIS: Record<Nada, string> = {
  teal: "var(--tile-teal-text)",
  aqua: "var(--tile-aqua-text)",
  mint: "var(--tile-mint-text)",
  amber: "var(--tile-amber-text)",
  rose: "var(--tile-rose-text)",
};

function GrafikMini({ data, jenis, nada, id }: { data: number[]; jenis: "garis" | "batang"; nada: Nada; id: string }) {
  const W = 240;
  const H = 44;
  const maks = Math.max(1, ...data);
  const warna = WARNA_GARIS[nada];
  if (jenis === "batang") {
    const lebar = W / data.length;
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-11 w-full" preserveAspectRatio="none" aria-hidden>
        {data.map((v, i) => {
          const h = Math.max(3, (v / maks) * (H - 2));
          return (
            <rect
              key={i}
              x={i * lebar + lebar * 0.2}
              y={H - h}
              width={lebar * 0.6}
              height={h}
              rx={Math.min(3, lebar * 0.3)}
              fill={warna}
              fillOpacity={i === data.length - 1 ? 1 : v > 0 ? 0.55 : 0.18}
            />
          );
        })}
      </svg>
    );
  }
  // Sisakan ruang di kanan dan atas agar titik akhir utuh, tidak terpotong tepi kartu.
  const pts = data.map((v, i) => [(i / (data.length - 1)) * (W - 5), H - 4 - (v / maks) * (H - 12)] as const);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const cx = (pts[i][0] + pts[i + 1][0]) / 2;
    d += ` C${cx},${pts[i][1]} ${cx},${pts[i + 1][1]} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  const akhir = pts[pts.length - 1];
  return (
    <div className="relative h-11 w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="size-full" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id={`grad-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={warna} stopOpacity="0.3" />
            <stop offset="1" stopColor={warna} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${d} L${akhir[0]},${H} L0,${H} Z`} fill={`url(#grad-${id})`} />
        <path
          d={d}
          fill="none"
          stroke={warna}
          strokeWidth={2}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {/* Titik di luar SVG: SVG direntang (preserveAspectRatio none) sehingga lingkaran di dalamnya menjadi lonjong. */}
      <span
        aria-hidden
        data-titik-akhir=""
        className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ left: `${(akhir[0] / W) * 100}%`, top: `${(akhir[1] / H) * 100}%`, background: warna }}
      />
    </div>
  );
}

export function KartuStat({
  label,
  nilai,
  keterangan,
  ikon: Ikon,
  nada,
  id,
  rupiah,
  bagian,
  tren,
  metrik,
  seri,
}: PropsKartuStat) {
  const persen = bagian && bagian.total > 0 ? Math.round((bagian.nilai / bagian.total) * 100) : 0;
  return (
    <div className="angkat flex h-full flex-col gap-4 rounded-panel border border-border bg-surface p-5" data-kpi={id}>
      <div className="flex items-center gap-2.5">
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px]", KELAS_NADA[nada])}>
          <Ikon aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </span>
        <dt className="min-w-0 truncate text-body font-medium">{label}</dt>
        {tren && (
          <span
            className={cn(
              "ml-auto inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-caption font-medium",
              tren.arah === "naik" && "bg-success-bg text-success",
              tren.arah === "turun" && "bg-danger-bg text-danger",
              tren.arah === "tetap" && "bg-neutral-bg text-neutral",
            )}
          >
            {tren.arah === "naik" ? (
              <TrendingUp aria-hidden className="size-3.5" />
            ) : tren.arah === "turun" ? (
              <TrendingDown aria-hidden className="size-3.5" />
            ) : (
              <Minus aria-hidden className="size-3.5" />
            )}
            {tren.teks}
          </span>
        )}
      </div>
      <div>
        <dd className="text-[30px] leading-9 font-semibold tracking-[-0.03em] tabular">
          {typeof nilai === "number" ? <AngkaBerjalan nilai={nilai} rupiah={rupiah} /> : nilai}
        </dd>
        <dd className="mt-0.5 min-h-[18px] truncate text-caption text-muted-foreground">{keterangan}</dd>
      </div>
      {seri && (
        <dd className="mt-auto flex h-[68px] flex-col justify-end gap-1.5">
          <GrafikMini data={seri.data} jenis={seri.jenis} nada={nada} id={id ?? label.replace(/\W/g, "")} />
          <span className="flex justify-between text-caption text-muted-foreground tabular">
            <span>{seri.label}</span>
            <span className="font-medium text-foreground">{seri.data.reduce((a, b) => a + b, 0)}</span>
          </span>
        </dd>
      )}
      {bagian && !seri && (
        <dd className="mt-auto flex h-[68px] flex-col justify-end gap-1.5">
          <div
            role="meter"
            aria-label={bagian.label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={persen}
            className="h-1.5 overflow-hidden rounded-full bg-surface-subtle"
          >
            <span
              className={cn("block h-full rounded-full transition-[width] duration-700", WARNA_BAR[nada])}
              style={{ width: `${persen}%` }}
            />
          </div>
          <span className="flex justify-between text-caption text-muted-foreground tabular">
            <span>{bagian.label}</span>
            <span className="font-medium text-foreground">{persen}%</span>
          </span>
        </dd>
      )}
      {metrik && (
        <dd className="mt-auto flex h-[68px] flex-col justify-end">
          <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
            {metrik.map((m) => (
              <span key={m.label} className="flex min-w-0 items-center gap-2 text-caption">
                <m.ikon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate text-muted-foreground">{m.label}</span>
                <span className="ml-auto font-semibold tabular">{m.nilai}</span>
              </span>
            ))}
          </div>
        </dd>
      )}
    </div>
  );
}

export type ItemRingkasan = PropsKartuStat;

export function BarisRingkasan({ item, kolom = 4 }: { item: ItemRingkasan[]; kolom?: 3 | 4 }) {
  return (
    <dl className={cn("bertahap mb-5 grid gap-4 sm:grid-cols-2", kolom === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
      {item.map((i) => (
        <KartuStat key={i.label} {...i} />
      ))}
    </dl>
  );
}
