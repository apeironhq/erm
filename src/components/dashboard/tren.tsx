"use client";

import * as React from "react";
import { formatTanggalIso } from "@/lib/time";

const W = 560;
const H = 220;
const PAD = { kiri: 28, kanan: 12, atas: 14, bawah: 28 };

type Titik = { hari: string; jumlah: number; final: number };

function jalur(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
}

export function TrenPemeriksaan({ data }: { data: Titik[] }) {
  const [aktif, setAktif] = React.useState<number | null>(null);
  const total = data.reduce((n, d) => n + d.jumlah, 0);
  if (total === 0) {
    return <p className="py-8 text-center text-body text-muted-foreground">Belum ada pemeriksaan untuk periode ini.</p>;
  }
  const maks = Math.max(1, ...data.map((d) => d.jumlah));
  const atas = maks <= 4 ? maks : Math.ceil(maks / 4) * 4;
  const lebar = W - PAD.kiri - PAD.kanan;
  const tinggi = H - PAD.atas - PAD.bawah;
  const x = (i: number) => PAD.kiri + (lebar * i) / (data.length - 1);
  const y = (v: number) => PAD.atas + tinggi - (v / atas) * tinggi;
  const tick =
    atas <= 4 ? Array.from({ length: atas + 1 }, (_, i) => i) : [0, atas / 4, atas / 2, (atas * 3) / 4, atas];
  const p1 = data.map((d, i) => [x(i), y(d.jumlah)] as [number, number]);
  const p2 = data.map((d, i) => [x(i), y(d.final)] as [number, number]);
  const garis1 = jalur(p1);
  const area1 = `${garis1} L${x(data.length - 1)},${PAD.atas + tinggi} L${x(0)},${PAD.atas + tinggi} Z`;
  const a = aktif !== null ? data[aktif] : null;
  const awal = data[0].hari;
  const akhir = data[data.length - 1].hari;

  return (
    <figure className="flex flex-col gap-3">
      <div className="flex items-center gap-4 text-caption text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full bg-primary-fill" /> Pemeriksaan
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full bg-tile-aqua-text" /> Final
        </span>
      </div>
      <div className="relative" onMouseLeave={() => setAktif(null)}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          role="img"
          aria-label={`Jumlah pemeriksaan per hari ${formatTanggalIso(awal, "pendek")} sampai ${formatTanggalIso(akhir, "pendek")}, total ${total}`}
        >
          <defs>
            <linearGradient id="tren-isi" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--primary)" stopOpacity="0.22" />
              <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {tick.map((t) => (
            <g key={t}>
              <line x1={PAD.kiri} x2={W - PAD.kanan} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray="3 4" />
              <text
                x={PAD.kiri - 8}
                y={y(t) + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[10px] tabular"
              >
                {t}
              </text>
            </g>
          ))}
          <path d={area1} fill="url(#tren-isi)" />
          <path d={jalur(p2)} fill="none" stroke="var(--tile-aqua-text)" strokeWidth={2} strokeOpacity={0.55} />
          <path d={garis1} fill="none" stroke="var(--primary)" strokeWidth={2.5} strokeLinecap="round" />
          {aktif !== null && (
            <>
              <line
                x1={x(aktif)}
                x2={x(aktif)}
                y1={PAD.atas}
                y2={PAD.atas + tinggi}
                stroke="var(--primary)"
                strokeOpacity={0.3}
              />
              <circle
                cx={x(aktif)}
                cy={y(data[aktif].jumlah)}
                r={5}
                fill="var(--surface)"
                stroke="var(--primary)"
                strokeWidth={2.5}
              />
            </>
          )}
          {data.map((d, i) => (
            <g key={d.hari}>
              {i % 2 === (data.length - 1) % 2 && (
                <text x={x(i)} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[10px] tabular">
                  {d.hari.slice(8, 10)}
                </text>
              )}
              <rect
                x={x(i) - lebar / (data.length - 1) / 2}
                y={PAD.atas}
                width={lebar / (data.length - 1)}
                height={tinggi}
                fill="transparent"
                onMouseEnter={() => setAktif(i)}
              />
            </g>
          ))}
        </svg>
        {a && aktif !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 rounded-[12px] border glass-strong px-3 py-2 text-caption"
            style={{
              left: `${(x(aktif) / W) * 100}%`,
              transform: `translateX(${aktif > data.length / 2 ? "calc(-100% - 12px)" : "12px"})`,
            }}
          >
            <p className="mb-1 font-semibold text-foreground">{formatTanggalIso(a.hari, "pendek")}</p>
            <p className="flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-primary-fill" /> Pemeriksaan
              <span className="ml-3 font-semibold tabular">{a.jumlah}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-tile-aqua-text" /> Final
              <span className="ml-3 font-semibold tabular">{a.final}</span>
            </p>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>Pemeriksaan per hari</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.hari}>
              <th scope="row">{formatTanggalIso(d.hari, "pendek")}</th>
              <td>{d.jumlah}</td>
              <td>{d.final} final</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
