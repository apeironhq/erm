"use client";

import * as React from "react";
import {
  barisUntuk,
  gigiTetangga,
  kolom,
  labelPermukaan,
  LABEL_STATUS_GIGI,
  permukaanKeWilayah,
  wilayahKePermukaan,
  type Dentisi,
  type KodePermukaan,
  type StatusGigi,
  type Wilayah,
} from "@/lib/odontogram";
import { cn } from "@/lib/cn";
import { DefinisiPola, isiPermukaan, SimbolGigi } from "./visual";

export type KondisiVisual = {
  id: number;
  simbol: string;
  warna: string;
  singkatan: string;
  cakupan: "GIGI" | "PERMUKAAN";
};
export type TemuanVisual = { id: string; fdi: number; permukaan: string; kondisiId: number; dariBaseline: boolean };

type Props = {
  dentisi: Dentisi;
  status: Map<number, StatusGigi>;
  temuan: TemuanVisual[];
  kondisi: Map<number, KondisiVisual>;
  terpilih: { fdi: number; permukaan: KodePermukaan | null } | null;
  onPilih?: (fdi: number, permukaan: KodePermukaan | null) => void;
  kontrasTinggi?: boolean;
  zoom?: number;
  label: string;
};

const SEL = 42;
const GLYPH = 32;
const CELAH_TENGAH = 18;
const PAD_X = 14;
const LABEL_H = 16;
const BARIS_H = SEL + LABEL_H + 10;
const CELAH_RAHANG = 18;

function xKolom(k: number) {
  return PAD_X + k * SEL + (k >= 8 ? CELAH_TENGAH : 0);
}

function polygonWilayah(x: number, y: number, w: Wilayah, anterior: boolean) {
  const s = GLYPH;
  const iw = anterior ? 20 : 14;
  const ih = anterior ? 6 : 14;
  const ix = x + (s - iw) / 2;
  const iy = y + (s - ih) / 2;
  const t = (pts: [number, number][]) => pts.map((p) => p.join(",")).join(" ");
  switch (w) {
    case "atas":
      return t([
        [x, y],
        [x + s, y],
        [ix + iw, iy],
        [ix, iy],
      ]);
    case "bawah":
      return t([
        [x, y + s],
        [x + s, y + s],
        [ix + iw, iy + ih],
        [ix, iy + ih],
      ]);
    case "kiri":
      return t([
        [x, y],
        [ix, iy],
        [ix, iy + ih],
        [x, y + s],
      ]);
    case "kanan":
      return t([
        [x + s, y],
        [ix + iw, iy],
        [ix + iw, iy + ih],
        [x + s, y + s],
      ]);
    case "tengah":
      return t([
        [ix, iy],
        [ix + iw, iy],
        [ix + iw, iy + ih],
        [ix, iy + ih],
      ]);
  }
}

const WILAYAH: Wilayah[] = ["atas", "bawah", "kiri", "kanan", "tengah"];

export function lebarDiagram() {
  return xKolom(15) + SEL + PAD_X;
}

export function DiagramOdontogram({
  dentisi,
  status,
  temuan,
  kondisi,
  terpilih,
  onPilih,
  kontrasTinggi,
  zoom = 1,
  label,
}: Props) {
  const baris = barisUntuk(dentisi);
  const lebar = lebarDiagram();
  const adaAtas = baris.some((b) => b.rahang === "atas");
  const adaBawah = baris.some((b) => b.rahang === "bawah");
  const tinggi = 28 + baris.length * BARIS_H + (adaAtas && adaBawah ? CELAH_RAHANG : 0);
  const refs = React.useRef(new Map<number, SVGGElement>());
  const fokus = terpilih?.fdi ?? baris[0]?.kiri[0];

  const perGigi = React.useMemo(() => {
    const m = new Map<number, TemuanVisual[]>();
    for (const t of temuan) m.set(t.fdi, [...(m.get(t.fdi) ?? []), t]);
    return m;
  }, [temuan]);

  const kombinasi = React.useMemo(
    () => [...kondisi.values()].map((k) => ({ simbol: k.simbol, warna: k.warna })),
    [kondisi],
  );

  const pindah = (fdi: number) => {
    onPilih?.(fdi, null);
    requestAnimationFrame(() => refs.current.get(fdi)?.focus());
  };

  const garis = kontrasTinggi ? "var(--foreground)" : "var(--control-border)";
  const lebarGaris = kontrasTinggi ? 1.6 : 1.1;

  return (
    <svg
      role="group"
      aria-label={label}
      viewBox={`0 0 ${lebar} ${tinggi}`}
      style={{
        width: `${zoom * 100}%`,
        minWidth: lebar * Math.min(zoom, 1),
        maxWidth: lebar * 1.9 * zoom,
        height: "auto",
      }}
      className="block select-none"
    >
      <DefinisiPola kombinasi={kombinasi} />
      <text x={PAD_X} y={14} className="fill-muted-foreground text-[11px] font-medium">
        Kanan pasien
      </text>
      <text x={lebar - PAD_X} y={14} textAnchor="end" className="fill-muted-foreground text-[11px] font-medium">
        Kiri pasien
      </text>
      <line
        x1={xKolom(8) - CELAH_TENGAH / 2}
        x2={xKolom(8) - CELAH_TENGAH / 2}
        y1={22}
        y2={tinggi - 4}
        stroke="var(--border)"
        strokeDasharray="3 3"
      />
      {baris.map((b, bi) => {
        const atas = b.rahang === "atas";
        const y0 = 28 + bi * BARIS_H + (!atas && adaAtas ? CELAH_RAHANG : 0);
        const yGlyph = y0 + (atas ? LABEL_H : 2) + (SEL - GLYPH) / 2 - 4;
        return (
          <g key={b.id}>
            <rect
              x={4}
              y={y0 - 4}
              width={lebar - 8}
              height={SEL + LABEL_H + 4}
              rx={12}
              fill={atas ? "var(--tile-aqua)" : "var(--tile-mint)"}
              fillOpacity={0.45}
              aria-hidden
            />
            {[...b.kiri, ...b.kanan].map((fdi) => {
              const x = xKolom(kolom(fdi)) + (SEL - GLYPH) / 2;
              const st = status.get(fdi) ?? "BELUM_DIPERIKSA";
              const daftar = perGigi.get(fdi) ?? [];
              const dipilih = terpilih?.fdi === fdi;
              const anterior = fdi % 10 <= 3;
              const tingkatGigi = daftar.filter((t) => t.permukaan === "UTUH");
              const redup = st === "BELUM_DIPERIKSA" && daftar.length > 0;
              const nama = `Gigi ${fdi}, ${LABEL_STATUS_GIGI[st].toLowerCase()}${daftar.length ? `, ${daftar.length} temuan` : ""}`;
              return (
                <g
                  key={fdi}
                  ref={(el) => {
                    if (el) refs.current.set(fdi, el);
                    else refs.current.delete(fdi);
                  }}
                  role="button"
                  aria-label={nama}
                  aria-pressed={dipilih}
                  data-gigi={fdi}
                  tabIndex={fdi === fokus ? 0 : -1}
                  className={cn("outline-none", onPilih && "cursor-pointer")}
                  onKeyDown={(e) => {
                    const arah = { ArrowLeft: "kiri", ArrowRight: "kanan", ArrowUp: "atas", ArrowDown: "bawah" }[
                      e.key
                    ] as "kiri" | "kanan" | "atas" | "bawah" | undefined;
                    if (arah) {
                      e.preventDefault();
                      pindah(gigiTetangga(fdi, arah, dentisi));
                    } else if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onPilih?.(fdi, null);
                    }
                  }}
                  onFocus={(e) => {
                    if (!dipilih && e.currentTarget.matches(":focus-visible")) onPilih?.(fdi, null);
                  }}
                  onClick={() => onPilih?.(fdi, null)}
                >
                  <rect
                    x={xKolom(kolom(fdi)) + 1}
                    y={y0}
                    width={SEL - 2}
                    height={SEL + LABEL_H - 2}
                    rx={6}
                    fill={dipilih ? "var(--surface-selected)" : "transparent"}
                    stroke={dipilih ? "var(--primary)" : "transparent"}
                    strokeWidth={2.5}
                    className="focus-ring-target"
                  />
                  <text
                    x={x + GLYPH / 2}
                    y={atas ? y0 + 12 : yGlyph + GLYPH + 14}
                    textAnchor="middle"
                    className={cn(
                      "text-[11px] tabular",
                      dipilih ? "fill-primary-text font-semibold" : "fill-foreground",
                    )}
                  >
                    {fdi}
                  </text>
                  <g opacity={redup ? 0.55 : 1}>
                    {WILAYAH.map((w) => {
                      const kode = wilayahKePermukaan(fdi, w);
                      const temuanP = daftar.filter((t) => t.permukaan === kode);
                      const k = temuanP[0] ? kondisi.get(temuanP[0].kondisiId) : undefined;
                      const pilihP = dipilih && terpilih?.permukaan === kode;
                      return (
                        <polygon
                          key={w}
                          points={polygonWilayah(x, yGlyph, w, anterior)}
                          data-permukaan={kode}
                          fill={k ? isiPermukaan(k.simbol, k.warna) : pilihP ? "var(--primary)" : "var(--surface)"}
                          fillOpacity={!k && pilihP ? 0.35 : 1}
                          stroke={pilihP ? "var(--primary)" : garis}
                          strokeWidth={pilihP ? 2 : lebarGaris}
                          strokeDasharray={st === "BELUM_DIPERIKSA" ? "2.5 2" : undefined}
                          onClick={(e) => {
                            e.stopPropagation();
                            onPilih?.(fdi, kode);
                          }}
                        >
                          <title>{`Gigi ${fdi} — ${labelPermukaan(fdi, kode)}`}</title>
                        </polygon>
                      );
                    })}
                    {daftar
                      .filter((t) => t.permukaan !== "UTUH")
                      .reduce<{ kode: string; n: number }[]>((acc, t) => {
                        const a = acc.find((x) => x.kode === t.permukaan);
                        if (a) a.n++;
                        else acc.push({ kode: t.permukaan, n: 1 });
                        return acc;
                      }, [])
                      .filter((a) => a.n > 1)
                      .map((a) => {
                        const w = permukaanKeWilayah(fdi, a.kode as KodePermukaan);
                        const cx = x + (w === "kiri" ? 5 : w === "kanan" ? GLYPH - 5 : GLYPH / 2);
                        const cy = yGlyph + (w === "atas" ? 5 : w === "bawah" ? GLYPH - 5 : GLYPH / 2);
                        return (
                          <circle
                            key={a.kode}
                            cx={cx}
                            cy={cy}
                            r={2.6}
                            fill="var(--foreground)"
                            stroke="var(--surface)"
                            strokeWidth={1}
                          />
                        );
                      })}
                    {tingkatGigi.map((t) => {
                      const k = kondisi.get(t.kondisiId);
                      return k ? (
                        <SimbolGigi key={t.id} simbol={k.simbol} warna={k.warna} x={x} y={yGlyph} ukuran={GLYPH} />
                      ) : null;
                    })}
                  </g>
                  {st === "NORMAL" && (
                    <g aria-hidden transform={`translate(${x + GLYPH - 2},${yGlyph + 2})`}>
                      <circle r={6} fill="var(--success)" stroke="var(--surface)" strokeWidth={1.5} />
                      <path
                        d="M-2.6 0.1 l1.8 1.8 l3.4-3.6"
                        stroke="var(--surface)"
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                      />
                    </g>
                  )}
                  {tingkatGigi.length > 0 && (
                    <text x={x + GLYPH + 3} y={yGlyph + GLYPH + 1} className="fill-foreground text-[9px] font-semibold">
                      {tingkatGigi
                        .map((t) => kondisi.get(t.kondisiId)?.singkatan)
                        .filter(Boolean)
                        .join("")}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
