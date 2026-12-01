"use client";

import * as React from "react";
import { formatAngka, formatRupiah } from "@/lib/format";

const DURASI = 900;

export function AngkaBerjalan({ nilai, rupiah }: { nilai: number; rupiah?: boolean }) {
  const [tampil, setTampil] = React.useState(0);
  const [selesai, setSelesai] = React.useState(false);

  React.useEffect(() => {
    const reduksi = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let id = 0;
    const mulai = performance.now();
    const langkah = (t: number) => {
      const k = reduksi ? 1 : Math.min(1, (t - mulai) / DURASI);
      const e = 1 - Math.pow(1 - k, 3);
      setTampil(Math.round(nilai * e));
      if (k < 1) id = requestAnimationFrame(langkah);
      else setSelesai(true);
    };
    id = requestAnimationFrame(langkah);
    return () => cancelAnimationFrame(id);
  }, [nilai]);

  return (
    <span data-nilai data-selesai={selesai || undefined}>
      {rupiah ? formatRupiah(tampil) : formatAngka(tampil)}
    </span>
  );
}
