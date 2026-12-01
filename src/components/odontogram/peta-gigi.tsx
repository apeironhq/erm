"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { barisUntuk, daftarGigi, LABEL_STATUS_GIGI, type Dentisi, type StatusGigi } from "@/lib/odontogram";
import { infoGigi } from "@/lib/model-gigi";
import { pilihan, pilihanAktif, wadah } from "@/components/ui/pilihan";
import { cn } from "@/lib/cn";

type PropsPeta = {
  dentisi: Dentisi;
  status: Map<number, StatusGigi>;
  warna: Record<number, string>;
  terpilih: number | null;
  onPilih: (fdi: number) => void;
};

export function PetaGigi({ dentisi, status, warna, terpilih, onPilih }: PropsPeta) {
  return (
    <div className="flex flex-col gap-2">
      {barisUntuk(dentisi).map((b) => (
        <div key={b.id} className="flex items-center justify-center gap-3">
          {[b.kiri, b.kanan].map((sisi, i) => (
            <div key={i} className="flex gap-1.5">
              {sisi.map((fdi) => {
                const st = status.get(fdi) ?? "BELUM_DIPERIKSA";
                const w = warna[fdi];
                const pilih = terpilih === fdi;
                return (
                  <button
                    key={fdi}
                    type="button"
                    data-peta-gigi={fdi}
                    aria-pressed={pilih}
                    aria-label={`Gigi ${fdi}, ${LABEL_STATUS_GIGI[st].toLowerCase()}`}
                    onClick={() => onPilih(fdi)}
                    className={cn(
                      "relative flex size-10 items-center justify-center rounded-field text-table font-semibold tabular",
                      pilihan,
                      pilih ? pilihanAktif : st === "BELUM_DIPERIKSA" ? "text-muted-foreground" : "text-foreground",
                    )}
                  >
                    {fdi}
                    {w && !pilih && (
                      <span
                        aria-hidden
                        className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-surface"
                        style={{ background: w }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

type PropsPemilih = { dentisi: Dentisi; terpilih: number | null; onPilih: (fdi: number) => void };

export function PemilihGigi({ dentisi, terpilih, onPilih }: PropsPemilih) {
  const daftar = daftarGigi(dentisi);
  const i = terpilih === null ? -1 : daftar.indexOf(terpilih);
  const geser = (d: number) => onPilih(daftar[(i + d + daftar.length) % daftar.length] ?? daftar[0]);
  const info = terpilih !== null ? infoGigi(terpilih) : null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-body font-medium text-muted-foreground">Gigi dipilih</span>
      <div className={cn("flex items-center rounded-full p-1", wadah)}>
        <button
          type="button"
          aria-label="Gigi sebelumnya"
          onClick={() => geser(-1)}
          className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="w-12 text-center text-panel font-semibold tabular" aria-live="polite">
          {terpilih ?? "—"}
        </span>
        <button
          type="button"
          aria-label="Gigi berikutnya"
          onClick={() => geser(1)}
          className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      {info && (
        <span className="text-body text-muted-foreground">
          {info.jenis} · rahang {info.posisi}
        </span>
      )}
    </div>
  );
}
