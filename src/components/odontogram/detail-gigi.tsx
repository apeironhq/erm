"use client";

import { MousePointerClick } from "lucide-react";
import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { infoGigi } from "@/lib/model-gigi";
import { cn } from "@/lib/cn";
import {
  daftarGigi,
  isSulung,
  kuadran,
  LABEL_STATUS_GIGI,
  nomorGigi,
  type Dentisi,
  type StatusGigi,
} from "@/lib/odontogram";

type Props = {
  dentisi: Dentisi;
  status: Map<number, StatusGigi>;
  jumlahTemuan: Map<number, number>;
  sorot: number | null;
  mode2d: boolean;
};

const NADA_STATUS: Record<StatusGigi, "success" | "warning" | "neutral"> = {
  NORMAL: "success",
  ADA_TEMUAN: "warning",
  BELUM_DIPERIKSA: "neutral",
};

type JenisGambar = "insisivus" | "kaninus" | "premolar" | "molar";

const JENIS_GAMBAR: { id: JenisGambar; label: string }[] = [
  { id: "insisivus", label: "Insisivus" },
  { id: "kaninus", label: "Kaninus" },
  { id: "premolar", label: "Premolar" },
  { id: "molar", label: "Molar" },
];

function jenisGambar(fdi: number): JenisGambar {
  const n = nomorGigi(fdi);
  if (n <= 2) return "insisivus";
  if (n === 3) return "kaninus";
  if (isSulung(fdi)) return "molar";
  return n <= 5 ? "premolar" : "molar";
}

export function GambarGigi({ fdi, className }: { fdi: number; className?: string }) {
  const j = jenisGambar(fdi);
  const atas = Math.floor(fdi / 10) % 5 === 1 || Math.floor(fdi / 10) % 5 === 2;
  return (
    <Image
      key={j}
      src={`/ilustrasi/jenis-${j}.webp`}
      alt=""
      width={200}
      height={372}
      unoptimized
      className={cn(
        "tampak h-full max-h-full w-auto object-contain brightness-[1.08] saturate-[1.15] select-none",
        atas && "rotate-180",
        className,
      )}
    />
  );
}

export function DeretJenis({ fdi }: { fdi: number | null }) {
  const aktif = fdi !== null ? jenisGambar(fdi) : null;
  return (
    <ul className="grid grid-cols-4 gap-2" aria-label="Jenis gigi">
      {JENIS_GAMBAR.map((j) => (
        <li
          key={j.id}
          aria-current={aktif === j.id ? "true" : undefined}
          className={cn(
            "flex flex-col items-center gap-1 rounded-field border px-1 pt-2 pb-1.5 transition-colors duration-200",
            aktif === j.id ? "border-primary bg-surface-selected" : "border-field-line bg-field",
          )}
        >
          <Image
            src={`/ilustrasi/jenis-${j.id}.webp`}
            alt=""
            width={60}
            height={110}
            unoptimized
            className="h-12 w-auto"
          />
          <span
            className={cn(
              "text-[11px] leading-4",
              aktif === j.id ? "font-medium text-primary-text" : "text-muted-foreground",
            )}
          >
            {j.label}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function KepalaGigi({ fdi, status, ringkas }: { fdi: number; status?: StatusGigi; ringkas?: boolean }) {
  const info = infoGigi(fdi);
  return (
    <div className="flex items-center gap-4">
      {!ringkas && (
        <span className="flex size-16 shrink-0 flex-col items-center justify-center rounded-[16px] bg-primary-fill text-primary-on">
          <span className="text-[26px] leading-7 font-semibold tabular">{fdi}</span>
          <span className="text-[11px] leading-4 opacity-80">FDI</span>
        </span>
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-panel font-semibold">
          {ringkas && <span className="text-primary-text tabular">{fdi} · </span>}
          {info.jenis}
        </p>
        <p className="text-caption text-muted-foreground">
          Rahang {info.posisi} · kuadran {kuadran(fdi)}
        </p>
        {status && (
          <span>
            <Badge tone={NADA_STATUS[status]} titik>
              {LABEL_STATUS_GIGI[status]}
            </Badge>
          </span>
        )}
      </div>
    </div>
  );
}

export function PanelRingkasGigi({ dentisi, status, jumlahTemuan, sorot, mode2d }: Props) {
  const semua = daftarGigi(dentisi);
  const hitung = { NORMAL: 0, ADA_TEMUAN: 0, BELUM_DIPERIKSA: 0 } as Record<StatusGigi, number>;
  for (const fdi of semua) hitung[status.get(fdi) ?? "BELUM_DIPERIKSA"]++;
  const total = semua.length;
  const persen = (n: number) => `${(n / total) * 100}%`;
  const diperiksa = hitung.NORMAL + hitung.ADA_TEMUAN;

  return (
    <div className="flex flex-1 flex-col gap-5 rounded-panel border border-border bg-surface p-5">
      <section aria-live="polite" className="flex flex-col gap-4">
        <h3 className="text-panel font-semibold">Detail gigi</h3>
        {sorot !== null ? (
          <div className="sub-kartu h-[340px] gap-3">
            <div
              key={sorot}
              className="tampak flex h-40 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-field-line bg-[linear-gradient(180deg,var(--surface-selected),var(--surface))] p-4"
            >
              <GambarGigi fdi={sorot} />
            </div>
            <KepalaGigi fdi={sorot} status={status.get(sorot) ?? "BELUM_DIPERIKSA"} />
            <p className="text-caption text-muted-foreground">
              {jumlahTemuan.get(sorot)
                ? `${jumlahTemuan.get(sorot)} temuan tercatat pada kunjungan ini`
                : "Belum ada temuan pada kunjungan ini"}
              . Klik untuk membuka panel gigi.
            </p>
          </div>
        ) : (
          <div className="sub-kartu h-[340px] items-center justify-center text-center">
            <span className="flex size-12 items-center justify-center rounded-[14px] bg-tile-teal text-tile-teal-text">
              <MousePointerClick aria-hidden className="size-6" />
            </span>
            <p className="font-medium">Arahkan atau klik gigi</p>
            <p className="max-w-[260px] text-caption text-muted-foreground">
              {mode2d
                ? "Klik gigi atau permukaannya pada diagram, atau fokus ke diagram lalu gunakan tombol panah"
                : "Arahkan kursor ke gigi untuk melihat namanya, klik untuk mencatat. Seret untuk memutar, gulir untuk memperbesar"}
            </p>
          </div>
        )}
      </section>

      <DeretJenis fdi={sorot} />

      <section className="mt-auto flex flex-col gap-3 border-t border-border pt-5">
        <div className="flex items-baseline justify-between">
          <h3 className="text-panel font-semibold">Ringkasan pemeriksaan</h3>
          <span className="text-caption text-muted-foreground tabular">
            {diperiksa} dari {total} gigi
          </span>
        </div>
        <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-field-line">
          <span className="bg-success transition-[width] duration-500" style={{ width: persen(hitung.NORMAL) }} />
          <span className="bg-warning transition-[width] duration-500" style={{ width: persen(hitung.ADA_TEMUAN) }} />
        </div>
        <dl className="grid grid-cols-3 gap-2">
          {(["NORMAL", "ADA_TEMUAN", "BELUM_DIPERIKSA"] as StatusGigi[]).map((s) => (
            <div key={s} className="sub-kartu gap-1 p-3">
              <dt className="flex items-center gap-1.5 text-caption text-muted-foreground">
                <span
                  aria-hidden
                  className={
                    s === "NORMAL"
                      ? "size-2 rounded-full bg-success"
                      : s === "ADA_TEMUAN"
                        ? "size-2 rounded-full bg-warning"
                        : "size-2 rounded-full bg-control-border/60"
                  }
                />
                <span className="truncate">{LABEL_STATUS_GIGI[s]}</span>
              </dt>
              <dd className="text-[22px] leading-7 font-semibold tabular">{hitung[s]}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
