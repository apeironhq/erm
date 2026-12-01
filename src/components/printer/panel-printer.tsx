"use client";

import { Printer, RefreshCw, Save } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { RadioCards } from "@/components/ui/radio-group";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { DAFTAR_UKURAN, UKURAN_KERTAS, type PengaturanPrinter, type UkuranKertas } from "@/lib/kuitansi";
import type { PrinterTersedia } from "@/types/brinadental";

const BAWAAN = "__bawaan__";

function pesan(err: unknown) {
  const m = err instanceof Error ? err.message : "";
  return m.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") || "Printer belum dapat dihubungi.";
}

export function PanelPrinter() {
  const [daftar, setDaftar] = React.useState<PrinterTersedia[] | null>(null);
  const [nilai, setNilai] = React.useState<PengaturanPrinter | null>(null);
  const [tersimpan, setTersimpan] = React.useState<PengaturanPrinter | null>(null);
  const [sibuk, setSibuk] = React.useState<"simpan" | "tes" | "muat" | null>(null);
  const [tanpaDesktop, setTanpaDesktop] = React.useState(false);

  const muat = React.useCallback(async () => {
    const j = window.brinadental?.printer;
    if (!j) {
      setTanpaDesktop(true);
      return;
    }
    setSibuk("muat");
    try {
      const [d, p] = await Promise.all([j.daftar(), j.pengaturan()]);
      setDaftar(d);
      setNilai(p);
      setTersimpan(p);
    } catch (err) {
      toast.error(pesan(err));
    } finally {
      setSibuk(null);
    }
  }, []);

  React.useEffect(() => {
    void Promise.resolve().then(muat);
  }, [muat]);

  if (!nilai || !daftar)
    return (
      <p className="text-body text-muted-foreground" aria-busy="true">
        {tanpaDesktop ? "Pengaturan printer hanya tersedia di aplikasi desktop." : "Memuat daftar printer…"}
      </p>
    );

  const ubah = (patch: Partial<PengaturanPrinter>) => setNilai((n) => (n ? { ...n, ...patch } : n));
  const berubah = JSON.stringify(nilai) !== JSON.stringify(tersimpan);
  const hilang = nilai.perangkat && !daftar.some((p) => p.nama === nilai.perangkat);
  const opsiPrinter = [
    {
      value: BAWAAN,
      label: `Printer bawaan Windows${daftar.find((p) => p.bawaan) ? ` (${daftar.find((p) => p.bawaan)!.label})` : ""}`,
    },
    ...daftar.map((p) => ({ value: p.nama, label: p.label })),
    ...(hilang ? [{ value: nilai.perangkat!, label: `${nilai.perangkat} (tidak terhubung)` }] : []),
  ];

  const simpan = async () => {
    setSibuk("simpan");
    try {
      const p = await window.brinadental!.printer.simpan(nilai);
      setNilai(p);
      setTersimpan(p);
      toast.success("Pengaturan printer disimpan");
    } catch (err) {
      toast.error(pesan(err));
    } finally {
      setSibuk(null);
    }
  };

  const tes = async () => {
    setSibuk("tes");
    try {
      const r = await window.brinadental!.printer.tes(nilai);
      if (r.ok) toast.success(`Halaman tes dikirim ke ${nilai.perangkat ?? "printer bawaan"}`);
      else toast.error(`Tes cetak gagal${r.alasan ? `: ${r.alasan}` : ""}`);
    } catch (err) {
      toast.error(pesan(err));
    } finally {
      setSibuk(null);
    }
  };

  return (
    <div className="flex flex-col gap-6" data-panel-printer>
      <div className="grid gap-x-5 gap-y-4 md:grid-cols-[minmax(0,1fr)_160px]">
        <Field
          id="printer-perangkat"
          label="Printer bukti pembayaran"
          hint={
            hilang
              ? "Printer ini tidak terdeteksi. Pilih printer lain atau sambungkan kembali."
              : "Daftar diambil dari printer yang terpasang di Windows"
          }
        >
          {(a) => (
            <div className="flex gap-2">
              <Select
                {...a}
                value={nilai.perangkat ?? BAWAAN}
                onValueChange={(v) => ubah({ perangkat: v === BAWAAN ? null : v })}
                options={opsiPrinter}
                className="min-w-0 flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Muat ulang daftar printer"
                onClick={() => void muat()}
                loading={sibuk === "muat"}
              >
                <RefreshCw />
              </Button>
            </div>
          )}
        </Field>
        <Field id="printer-salinan" label="Jumlah salinan">
          {(a) => (
            <Select
              {...a}
              value={String(nilai.salinan)}
              onValueChange={(v) => ubah({ salinan: Number(v) })}
              options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} salinan` }))}
            />
          )}
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-body font-medium">Ukuran kertas</span>
        <RadioCards
          label="Ukuran kertas"
          value={nilai.ukuran}
          onValueChange={(v) => ubah({ ukuran: v as UkuranKertas })}
          className="sm:grid-cols-2 xl:grid-cols-4"
          options={DAFTAR_UKURAN.map((u) => ({
            value: u,
            label: UKURAN_KERTAS[u].label,
            description: UKURAN_KERTAS[u].keterangan,
          }))}
        />
      </div>

      <label className="sub-kartu flex-row items-start gap-3 py-3.5 text-body">
        <input
          type="checkbox"
          checked={nilai.otomatis}
          onChange={(e) => ubah({ otomatis: e.target.checked })}
          className="mt-1 size-4 accent-[var(--primary-fill)]"
        />
        <span className="flex flex-col gap-0.5">
          <span className="font-medium">Cetak otomatis setelah pembayaran dicatat</span>
          <span className="text-caption text-muted-foreground">
            Bukti langsung dikirim ke printer di atas tanpa dialog. Status pembayaran tidak berubah karena pencetakan.
          </span>
        </span>
      </label>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-5">
        <Button
          type="button"
          variant="outline"
          onClick={() => void tes()}
          loading={sibuk === "tes"}
          disabled={sibuk !== null}
        >
          <Printer /> Tes cetak
        </Button>
        <Button
          type="button"
          variant="primary"
          onClick={() => void simpan()}
          loading={sibuk === "simpan"}
          disabled={!berubah || sibuk !== null}
        >
          <Save /> Simpan pengaturan printer
        </Button>
      </div>
    </div>
  );
}
