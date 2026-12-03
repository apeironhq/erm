"use client";

import { FileSpreadsheet, X } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { BATAS_PILIHAN, type DataEkspor } from "@/lib/ekspor";
import { DialogEkspor } from "./dialog-ekspor";

/*
 * Pemilihan baris untuk "Ekspor terpilih" (EXPORT_AUDIT.md E6). Pilihan bertahan saat berpindah halaman
 * daftar, dan dikosongkan saat filter atau pencarian berubah agar yang terpilih selalu dari daftar yang sama.
 */

type Pilihan = {
  terpilih: ReadonlySet<string>;
  ubah: (ids: string[], pilih: boolean) => void;
  kosongkan: () => void;
};

const Konteks = React.createContext<Pilihan | null>(null);

function usePilihan() {
  const k = React.useContext(Konteks);
  if (!k) throw new Error("Komponen pilihan baris harus berada di dalam PilihanBaris.");
  return k;
}

export function PilihanBaris({ kunci, children }: { kunci: string; children: React.ReactNode }) {
  const [terpilih, setTerpilih] = React.useState<ReadonlySet<string>>(() => new Set());
  const [kunciLalu, setKunciLalu] = React.useState(kunci);
  if (kunci !== kunciLalu) {
    setKunciLalu(kunci);
    setTerpilih(new Set());
  }
  const nilai = React.useMemo<Pilihan>(
    () => ({
      terpilih,
      ubah: (ids, pilih) =>
        setTerpilih((lama) => {
          const baru = new Set(lama);
          for (const id of ids) {
            if (!pilih) baru.delete(id);
            else if (baru.size < BATAS_PILIHAN) baru.add(id);
          }
          return baru;
        }),
      kosongkan: () => setTerpilih(new Set()),
    }),
    [terpilih],
  );
  return <Konteks.Provider value={nilai}>{children}</Konteks.Provider>;
}

const kotak = "size-4 shrink-0 cursor-pointer accent-[var(--primary-fill)]";

export function KotakPilih({ id, label }: { id: string; label: string }) {
  const { terpilih, ubah } = usePilihan();
  const dipilih = terpilih.has(id);
  const penuh = !dipilih && terpilih.size >= BATAS_PILIHAN;
  return (
    <input
      type="checkbox"
      data-pilih-baris=""
      aria-label={`Pilih ${label}`}
      checked={dipilih}
      disabled={penuh}
      title={penuh ? `Paling banyak ${BATAS_PILIHAN} baris` : undefined}
      onChange={(e) => ubah([id], e.target.checked)}
      className={kotak}
    />
  );
}

export function KotakPilihSemua({ ids }: { ids: string[] }) {
  const { terpilih, ubah } = usePilihan();
  const ref = React.useRef<HTMLInputElement>(null);
  const jumlah = ids.filter((id) => terpilih.has(id)).length;
  const semua = ids.length > 0 && jumlah === ids.length;
  React.useEffect(() => {
    if (ref.current) ref.current.indeterminate = jumlah > 0 && !semua;
  }, [jumlah, semua]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label="Pilih semua baris di halaman ini"
      checked={semua}
      disabled={ids.length === 0}
      onChange={(e) => ubah(ids, e.target.checked)}
      className={kotak}
    />
  );
}

/** Bilah yang muncul setelah ada baris dipilih: jumlah, Ekspor terpilih, dan Batalkan pilihan. */
export function BilahPilihan({ pilihanData, satuan }: { pilihanData: readonly DataEkspor[]; satuan: string }) {
  const { terpilih, kosongkan } = usePilihan();
  const [buka, setBuka] = React.useState(false);
  const ids = React.useMemo(() => [...terpilih], [terpilih]);
  if (ids.length === 0 && !buka) return null;
  const n = ids.length.toLocaleString("id-ID");
  return (
    <div
      role="region"
      aria-label="Baris terpilih"
      className="mx-5 mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-field border border-border bg-surface-selected px-4 py-2"
      data-bilah-pilihan={ids.length}
    >
      <p className="text-body font-medium tabular-nums" aria-live="polite">
        {n} {satuan} dipilih
        {ids.length >= BATAS_PILIHAN && (
          <span className="ml-2 font-normal text-muted-foreground">(batas {BATAS_PILIHAN})</span>
        )}
      </p>
      <div className="ml-auto flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={kosongkan}>
          <X /> Batalkan pilihan
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setBuka(true)} disabled={!ids.length}>
          <FileSpreadsheet /> Ekspor terpilih ({n})
        </Button>
      </div>
      <DialogEkspor
        open={buka}
        onOpenChange={setBuka}
        pilihanData={pilihanData}
        filter={{ ids }}
        keterangan={`${n} ${satuan} yang dipilih di daftar. Filter daftar tidak berlaku; draf tidak ikut diekspor.`}
      />
    </div>
  );
}
