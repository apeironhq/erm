"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import * as React from "react";
import { preload } from "react-dom";
import type { PropsModelGigi } from "./model-gigi-3d";

// Unduhan model dimulai saat kartu dirender, bersamaan dengan kode 3D, bukan setelahnya.
const URL_MODEL = "/model/gigi-lengkap.glb";

function Memuat({ pesan }: { pesan: string }) {
  return (
    <div
      className="flex min-h-[420px] flex-1 flex-col items-center justify-center gap-3"
      role="status"
      data-model-memuat
    >
      <div aria-hidden className="h-3 w-48 rounded-[50%] bg-foreground/5 blur-[6px]" />
      <p className="text-caption text-muted-foreground">{pesan}</p>
    </div>
  );
}

function Cadangan({ pesan }: { pesan: string }) {
  return (
    <div
      className="flex min-h-[420px] flex-1 flex-col items-center justify-center gap-4 text-center"
      data-model-cadangan
    >
      <Image
        src="/ilustrasi/gigi-molar.webp"
        alt=""
        width={480}
        height={480}
        unoptimized
        className="size-[220px] object-contain select-none"
        draggable={false}
      />
      <p className="max-w-xs text-body text-muted-foreground">{pesan}</p>
    </div>
  );
}

const ModelGigi3D = dynamic(() => import("./model-gigi-3d"), {
  ssr: false,
  loading: () => <Memuat pesan="Memuat model 3D…" />,
});

let dukungan: boolean | undefined;

function webglTersedia() {
  if (dukungan === undefined) {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      dukungan = !!gl;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      dukungan = false;
    }
  }
  return dukungan;
}

const berlangganan = () => () => {};

/**
 * Menunda pemasangan model 3D sampai halaman selesai dilukis. Memuat kode 3D dan membuat konteks WebGL
 * memakan ±200 ms di thread utama; bila dilakukan saat itu juga, seluruh dashboard baru tampil setelahnya.
 */
function useSetelahLukis() {
  const [siap, setSiap] = React.useState(false);
  React.useEffect(() => {
    let idle: number | undefined;
    const raf = requestAnimationFrame(() => {
      idle = window.requestIdleCallback
        ? window.requestIdleCallback(() => setSiap(true), { timeout: 500 })
        : window.setTimeout(() => setSiap(true), 50);
    });
    return () => {
      cancelAnimationFrame(raf);
      if (idle !== undefined) (window.cancelIdleCallback ?? window.clearTimeout)(idle);
    };
  }, []);
  return siap;
}

export function KartuModelGigi({
  onTidakTersedia,
  ...props
}: Omit<PropsModelGigi, "onGagal"> & { onTidakTersedia?: () => void }) {
  preload(URL_MODEL, { as: "fetch", crossOrigin: "anonymous" });
  const tersedia = React.useSyncExternalStore(berlangganan, webglTersedia, () => null);
  const [hilang, setHilang] = React.useState(false);
  const siap = useSetelahLukis();
  const gagal = tersedia === false || hilang;
  React.useEffect(() => {
    if (gagal) onTidakTersedia?.();
  }, [gagal, onTidakTersedia]);
  if (tersedia === null || (tersedia && !siap)) return <Memuat pesan="Memuat model 3D…" />;
  if (!tersedia || hilang) return <Cadangan pesan="Tampilan 3D tidak tersedia di perangkat ini." />;
  return <ModelGigi3D {...props} onGagal={() => setHilang(true)} />;
}
