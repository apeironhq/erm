"use client";

import { Eraser } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

export type Titik = [number, number, number];
export type HasilTandaTangan = { png: string; strokes: Titik[][]; lebar: number; tinggi: number };

const LEBAR = 560;
const TINGGI = 200;
const TINTA = "#111827";

function gambar(ctx: CanvasRenderingContext2D, strokes: Titik[][], skala: number) {
  ctx.setTransform(skala, 0, 0, skala, 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, LEBAR, TINGGI);
  ctx.strokeStyle = TINTA;
  ctx.fillStyle = TINTA;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of strokes) {
    if (s.length === 1) {
      ctx.beginPath();
      ctx.arc(s[0][0], s[0][1], 1.4, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(s[0][0], s[0][1]);
    for (const p of s.slice(1)) ctx.lineTo(p[0], p[1]);
    ctx.stroke();
  }
}

function ekspor(strokes: Titik[][]): HasilTandaTangan {
  const c = document.createElement("canvas");
  c.width = LEBAR;
  c.height = TINGGI;
  gambar(c.getContext("2d")!, strokes, 1);
  return { png: c.toDataURL("image/png"), strokes, lebar: LEBAR, tinggi: TINGGI };
}

export function SignaturePad({
  onChange,
  disabled,
  label = "Area tanda tangan",
  className,
}: {
  onChange: (hasil: HasilTandaTangan | null) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const strokes = React.useRef<Titik[][]>([]);
  const aktif = React.useRef<Titik[] | null>(null);
  const mulai = React.useRef(0);
  const [terisi, setTerisi] = React.useState(false);
  const [konfirmasi, setKonfirmasi] = React.useState(false);

  const gambarUlang = React.useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(LEBAR * dpr)) {
      c.width = Math.round(LEBAR * dpr);
      c.height = Math.round(TINGGI * dpr);
    }
    gambar(c.getContext("2d")!, strokes.current, dpr);
  }, []);

  React.useEffect(() => {
    gambarUlang();
  }, [gambarUlang]);

  const posisi = (e: React.PointerEvent<HTMLCanvasElement>): Titik => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * LEBAR;
    const y = ((e.clientY - r.top) / r.height) * TINGGI;
    return [
      Math.round(Math.min(LEBAR, Math.max(0, x)) * 10) / 10,
      Math.round(Math.min(TINGGI, Math.max(0, y)) * 10) / 10,
      Math.round(performance.now() - mulai.current),
    ];
  };

  const hapus = () => {
    strokes.current = [];
    aktif.current = null;
    setTerisi(false);
    gambarUlang();
    onChange(null);
  };

  return (
    <div className={cn("flex w-full max-w-[560px] flex-col gap-2", className)}>
      <div className="relative w-full max-w-[560px]">
        <canvas
          ref={canvas}
          role="img"
          aria-label={terisi ? `${label}, sudah diisi` : `${label}, belum diisi`}
          data-signature-pad
          className={cn(
            "block aspect-[14/5] w-full max-w-[560px] min-w-[240px] touch-none rounded-[14px] border border-field-line bg-white",
            disabled ? "cursor-not-allowed opacity-60" : "cursor-crosshair",
          )}
          onPointerDown={(e) => {
            if (disabled || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            if (strokes.current.length === 0) mulai.current = performance.now();
            aktif.current = [posisi(e)];
            strokes.current = [...strokes.current, aktif.current];
            gambarUlang();
          }}
          onPointerMove={(e) => {
            if (!aktif.current) return;
            aktif.current.push(posisi(e));
            gambarUlang();
          }}
          onPointerUp={() => {
            if (!aktif.current) return;
            aktif.current = null;
            setTerisi(true);
            onChange(ekspor(strokes.current));
          }}
          onPointerCancel={() => {
            aktif.current = null;
          }}
        />
        <div aria-hidden className="pointer-events-none absolute inset-x-6 bottom-[26%] flex items-end gap-2">
          <span className="text-[18px] leading-none text-muted-foreground">×</span>
          <span className="mb-[3px] h-px flex-1 bg-control-border/60" />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <p className="flex-1 text-caption text-muted-foreground">
          Tanda tangani di atas garis dengan pena, jari, atau mouse
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled || !terisi}
          onClick={() => setKonfirmasi(true)}
        >
          <Eraser /> Hapus tanda tangan
        </Button>
      </div>
      <Dialog open={konfirmasi} onOpenChange={setKonfirmasi}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Hapus tanda tangan?</DialogTitle>
            <DialogDescription>Tanda tangan yang sudah dibuat akan dihapus dan perlu dibuat ulang.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" autoFocus>
                Batal
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                hapus();
                setKonfirmasi(false);
              }}
            >
              Hapus tanda tangan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
