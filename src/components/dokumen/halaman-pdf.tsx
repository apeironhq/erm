"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import * as React from "react";

type PdfJs = typeof import("pdfjs-dist");

let muatPdfJs: Promise<PdfJs> | null = null;

function pdfjs() {
  muatPdfJs ??= (async () => {
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs");
    (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
    return import("pdfjs-dist");
  })();
  return muatPdfJs;
}

const PT_KE_PX = 96 / 72;

function lebarTampil(lebarPt: number) {
  const px = lebarPt * PT_KE_PX;
  return Math.round(px < 400 ? px * 1.6 : px);
}

export function HalamanPdf({ data, judul, onGagal }: { data: Uint8Array; judul: string; onGagal: () => void }) {
  const wadah = React.useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = React.useState<PDFDocumentProxy | null>(null);

  React.useEffect(() => {
    let batal = false;
    let tugas: { destroy: () => Promise<void> } | null = null;
    pdfjs()
      .then((lib) => {
        const t = lib.getDocument({ data: data.slice() });
        tugas = t;
        return t.promise;
      })
      .then((p) => {
        if (!batal) setPdf(p);
      })
      .catch(() => {
        if (!batal) onGagal();
      });
    return () => {
      batal = true;
      void tugas?.destroy();
    };
  }, [data, onGagal]);

  React.useEffect(() => {
    if (!pdf) return;
    let batal = false;
    (async () => {
      const rasio = Math.min(Math.max(window.devicePixelRatio || 1, 1) * 1.5, 3);
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const kanvas = wadah.current?.querySelector<HTMLCanvasElement>(`canvas[data-halaman="${n}"]`);
        if (batal || !kanvas) return;
        const dasar = page.getViewport({ scale: 1 });
        const lebarCss = lebarTampil(dasar.width);
        const viewport = page.getViewport({ scale: (lebarCss / dasar.width) * rasio });
        kanvas.width = Math.floor(viewport.width);
        kanvas.height = Math.floor(viewport.height);
        kanvas.style.width = `${lebarCss}px`;
        kanvas.style.aspectRatio = `${dasar.width} / ${dasar.height}`;
        await page.render({ canvas: kanvas, viewport }).promise;
        kanvas.dataset.siap = "1";
      }
    })().catch(() => {
      if (!batal) onGagal();
    });
    return () => {
      batal = true;
    };
  }, [pdf, onGagal]);

  const jumlah = pdf?.numPages ?? 0;
  return (
    <div ref={wadah} className="flex flex-col items-center gap-6 px-6 py-8" data-halaman-pdf={jumlah}>
      {Array.from({ length: jumlah }, (_, i) => (
        <figure key={i} className="m-0 flex max-w-full flex-col items-center gap-2">
          <canvas
            data-halaman={i + 1}
            role="img"
            aria-label={`${judul}, halaman ${i + 1} dari ${jumlah}`}
            className="block aspect-[210/297] w-[794px] max-w-full rounded-[6px] border border-border bg-white"
          />
          <figcaption className="text-caption text-muted-foreground tabular">
            Halaman {i + 1} dari {jumlah}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
