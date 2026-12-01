import type { LucideIcon } from "lucide-react";
import * as React from "react";
import { LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/cn";

export type Pratinjau = {
  namaDokter: string;
  namaPraktik: string;
  alamat: string;
  nomorRm: string;
};

type Props = {
  langkah: number;
  daftar: readonly string[];
  judul: string;
  deskripsi: string;
  ikon: LucideIcon;
  aksi: React.ReactNode;
  footer?: React.ReactNode;
  pratinjau: Pratinjau;
  children: React.ReactNode;
};

function Centang() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-3.5">
      <path
        d="M5.5 12.5l4.2 4.2L18.5 7.8"
        pathLength={1}
        className="centang"
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Stepper({ langkah, daftar }: { langkah: number; daftar: readonly string[] }) {
  return (
    <ol aria-label="Langkah setup" className="flex flex-col gap-1">
      {daftar.map((nama, i) => {
        const selesai = i < langkah;
        const aktif = i === langkah;
        return (
          <li
            key={nama}
            className={cn(
              "flex h-9 items-center gap-3 rounded-[10px] px-2.5 text-body transition-colors duration-200",
              aktif && "bg-white/12",
            )}
          >
            <span
              aria-current={aktif ? "step" : undefined}
              className={cn(
                "relative flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold tabular",
                selesai && "bg-white text-[var(--panel-merek)]",
                aktif && "denyut-terang bg-white text-[var(--panel-merek)]",
                !selesai && !aktif && "border border-white/30 text-white/60",
              )}
            >
              {selesai ? <Centang /> : i + 1}
            </span>
            <span className={cn(aktif ? "font-medium text-white" : selesai ? "text-white/85" : "text-white/55")}>
              {nama}
              {selesai && <span className="sr-only"> (selesai)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Baris({ label, nilai, mono }: { label: string; nilai: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-[12px] text-white/55">{label}</dt>
      <dd
        className={cn(
          "min-w-0 truncate text-right text-[13px]",
          nilai ? "text-white" : "text-white/35",
          mono && nilai && "font-mono",
        )}
      >
        {nilai || "Belum diisi"}
      </dd>
    </div>
  );
}

function KartuPraktik({ p }: { p: Pratinjau }) {
  return (
    <div aria-hidden className="flex flex-col gap-3 rounded-[16px] border border-white/15 bg-white/8 p-4">
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-white">
          <LogoMark className="size-4 text-[var(--panel-merek)]" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-white">{p.namaPraktik || "Nama praktik"}</p>
          <p className="truncate text-[12px] text-white/55">{p.alamat || "Alamat praktik"}</p>
        </div>
      </div>
      <dl className="flex flex-col gap-1.5 border-t border-white/12 pt-3">
        <div className="flex flex-col">
          <dt className="text-[12px] text-white/55">Dokter pelaksana</dt>
          <dd className={cn("truncate text-[13px]", p.namaDokter ? "text-white" : "text-white/35")}>
            {p.namaDokter || "Belum diisi"}
          </dd>
        </div>
        <Baris label="Pasien pertama" nilai={p.nomorRm} mono />
      </dl>
    </div>
  );
}

export function KerangkaOnboarding({
  langkah,
  daftar,
  judul,
  deskripsi,
  ikon: Ikon,
  aksi,
  footer,
  pratinjau,
  children,
}: Props) {
  return (
    <div className="mx-auto flex w-full max-w-[800px] flex-col gap-4">
      <section
        aria-labelledby="judul-auth"
        className="grid overflow-hidden rounded-[24px] border border-border bg-surface md:h-[min(600px,calc(100dvh-112px))] md:grid-cols-[264px_minmax(0,1fr)]"
      >
        <aside className="flex min-h-0 flex-col gap-6 overflow-y-auto bg-[var(--panel-merek)] p-6 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-[11px] bg-white">
              <LogoMark className="size-[18px] text-[var(--panel-merek)]" />
            </span>
            <div className="leading-tight">
              <p className="text-[15px] font-semibold">BrinaDental ERM</p>
              <p className="text-[12px] text-white/60">Pengaturan awal</p>
            </div>
          </div>

          <div className="hidden md:block">
            <Stepper langkah={langkah} daftar={daftar} />
          </div>

          <div className="mt-auto hidden md:block">
            <KartuPraktik p={pratinjau} />
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-col gap-6 p-6 sm:px-8 sm:py-7">
          <header className="mb-2 flex items-start gap-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-surface-selected text-primary-text">
              <Ikon aria-hidden className="size-5" strokeWidth={1.8} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="text-caption text-muted-foreground tabular">
                Langkah {langkah + 1} dari {daftar.length}
              </p>
              <h1 id="judul-auth" className="text-[22px] leading-7 font-semibold tracking-[-0.02em]">
                {judul}
              </h1>
              <p className="text-body text-muted-foreground">{deskripsi}</p>
            </div>
          </header>

          <div key={langkah} className="muncul -mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 pb-1">
            {children}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border pt-6">{aksi}</div>
        </div>
      </section>

      <div className="flex h-5 items-center justify-center text-caption text-muted-foreground">{footer}</div>
    </div>
  );
}
