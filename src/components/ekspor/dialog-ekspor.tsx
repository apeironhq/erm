"use client";

import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { aksiHitungEkspor, aksiSiapkanEkspor } from "@/app/(app)/ekspor-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { RadioCards } from "@/components/ui/radio-group";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { jalurPratinjau } from "@/lib/dokumen";
import {
  DATA_EKSPOR,
  KOLOM_EKSPOR,
  kolomBawaan,
  perluKonfirmasi,
  type DataEkspor,
  type FormatEkspor,
  type PermintaanEksporInput,
} from "@/lib/ekspor";
import type { Periode } from "@/lib/periode";

export type FilterEkspor = {
  q?: string;
  status?: string;
  periode?: Periode;
  dari?: string | null;
  sampai?: string | null;
  pasienId?: string | null;
  ids?: string[] | null;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pilihanData: readonly DataEkspor[];
  filter: FilterEkspor;
  /** Ringkasan filter yang sedang berlaku, mis. "Status Aktif · pencarian “budi”". */
  keterangan: string;
};

const KETERANGAN_DATA: Record<DataEkspor, string> = {
  pasien: "Satu baris per pasien",
  kunjungan: "Satu baris per kunjungan",
  diagnosis: "Satu baris per diagnosis",
  tindakan: "Satu baris per tindakan",
  pembayaran: "Satu baris per pembayaran",
};

function pesanGalat(err: unknown) {
  const m = err instanceof Error ? err.message : "";
  return m.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") || "Ekspor gagal diproses.";
}

const angka = (n: number) => n.toLocaleString("id-ID");

function KotakKolom({
  kode,
  label,
  sensitif,
  dipilih,
  ubah,
}: {
  kode: string;
  label: string;
  sensitif?: boolean;
  dipilih: boolean;
  ubah: (kode: string, v: boolean) => void;
}) {
  return (
    <label className="flex min-h-8 items-center gap-2.5 text-body">
      <input
        type="checkbox"
        name="kolom"
        value={kode}
        checked={dipilih}
        onChange={(e) => ubah(kode, e.target.checked)}
        className="size-4 shrink-0 accent-[var(--primary-fill)]"
      />
      <span className="min-w-0 text-pretty">{label}</span>
      {sensitif && (
        <Badge tone="warning" className="ml-auto h-5 px-2">
          Sensitif
        </Badge>
      )}
    </label>
  );
}

export function DialogEkspor({ open, onOpenChange, pilihanData, filter, keterangan }: Props) {
  const router = useRouter();
  const [data, setData] = React.useState<DataEkspor>(pilihanData[0]);
  const [kolom, setKolom] = React.useState<string[]>(() => kolomBawaan(pilihanData[0]));
  const [nikLengkap, setNikLengkap] = React.useState(false);
  const [format, setFormat] = React.useState<FormatEkspor>("xlsx");
  const [pemisah, setPemisah] = React.useState<"titikkoma" | "koma">("titikkoma");
  const [setuju, setSetuju] = React.useState(false);
  const [hitungan, setHitungan] = React.useState<{ kunci: string; baris: number; pasien: number } | null>(null);
  const [galat, setGalat] = React.useState<{ umum?: string; konfirmasi?: string }>({});
  const [sibuk, setSibuk] = React.useState(false);

  const permintaan: PermintaanEksporInput = {
    data,
    kolom,
    format,
    pemisah,
    nikLengkap: kolom.includes("nik") && nikLengkap,
    q: filter.q ?? "",
    status: filter.status ?? "",
    periode: filter.periode ?? "semua",
    dari: filter.dari ?? null,
    sampai: filter.sampai ?? null,
    pasienId: filter.pasienId ?? null,
    ids: filter.ids?.length ? filter.ids : null,
  };
  const bisaLaporan = !pilihanData.includes("pasien");
  const laporan = format === "pdf";
  const butuhKonfirmasi = perluKonfirmasi({ data, kolom, pasienId: filter.pasienId ?? null });

  const kunciFilter = JSON.stringify({ ...filter, ids: filter.ids?.length ? filter.ids : null });
  const kunciHitung = `${data}|${kunciFilter}`;
  const jumlah = hitungan?.kunci === kunciHitung ? hitungan : null;
  React.useEffect(() => {
    if (!open) return;
    let batal = false;
    void aksiHitungEkspor({ data, kolom: kolomBawaan(data), ...JSON.parse(kunciFilter) }).then((r) => {
      if (batal) return;
      if (r.ok && r.baris !== undefined)
        setHitungan({ kunci: `${data}|${kunciFilter}`, baris: r.baris, pasien: r.pasien ?? 0 });
      else setGalat({ umum: r.error });
    });
    return () => {
      batal = true;
    };
  }, [open, data, kunciFilter]);

  const reset = () => {
    setData(pilihanData[0]);
    setKolom(kolomBawaan(pilihanData[0]));
    setNikLengkap(false);
    setSetuju(false);
    setGalat({});
  };

  const gantiData = (d: string) => {
    const baru = d as DataEkspor;
    setData(baru);
    setKolom(kolomBawaan(baru));
    setNikLengkap(false);
    setGalat({});
  };

  const ubahKolom = (kode: string, v: boolean) => {
    const urut = KOLOM_EKSPOR[data].map((x) => x.kode);
    setKolom((k) => urut.filter((x) => (x === kode ? v : k.includes(x))));
  };

  const bukaLaporan = async () => {
    setSibuk(true);
    setGalat({});
    try {
      const r = await aksiSiapkanEkspor(permintaan, butuhKonfirmasi && setuju);
      if (!r.ok || !r.token || !r.laporan) {
        setGalat({ umum: r.fieldErrors?.konfirmasi ? undefined : r.error, konfirmasi: r.fieldErrors?.konfirmasi });
        return;
      }
      onOpenChange(false);
      reset();
      router.push(jalurPratinjau("laporan", r.token));
    } catch (err) {
      setGalat({ umum: pesanGalat(err) });
    } finally {
      setSibuk(false);
    }
  };

  const simpan = async () => {
    if (laporan) return bukaLaporan();
    const jembatan = typeof window !== "undefined" ? window.brinadental?.ekspor : undefined;
    if (!jembatan) {
      setGalat({ umum: "Ekspor hanya tersedia di aplikasi desktop BrinaDental." });
      return;
    }
    setSibuk(true);
    setGalat({});
    try {
      const r = await aksiSiapkanEkspor(permintaan, butuhKonfirmasi && setuju);
      if (!r.ok || !r.token || !r.nama) {
        setGalat({ umum: r.fieldErrors?.konfirmasi ? undefined : r.error, konfirmasi: r.fieldErrors?.konfirmasi });
        return;
      }
      const hasil = await jembatan.simpan(r.token, r.nama);
      if (!hasil) return;
      onOpenChange(false);
      reset();
      toast.success(format === "xlsx" ? "Excel tersimpan" : "CSV tersimpan", {
        description: hasil.berkas,
        action: { label: "Tampilkan", onClick: () => void jembatan.bukaFolder(hasil.berkas) },
      });
    } catch (err) {
      setGalat({ umum: pesanGalat(err) });
    } finally {
      setSibuk(false);
    }
  };

  const daftar = KOLOM_EKSPOR[data];
  const umum = daftar.filter((x) => !x.sensitif);
  const sensitif = daftar.filter((x) => x.sensitif);
  const satuan = DATA_EKSPOR[data].satuan;
  const kosong = jumlah?.baris === 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (sibuk) return;
        onOpenChange(v);
        if (!v) reset();
      }}
    >
      <DialogContent size="md" data-dialog-ekspor="">
        <DialogHeader>
          <DialogTitle>Ekspor data</DialogTitle>
          <DialogDescription>{keterangan}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-6">
          {pilihanData.length > 1 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-body font-medium text-foreground">Data</h3>
              <RadioCards
                label="Data yang diekspor"
                value={data}
                onValueChange={gantiData}
                className="sm:grid-cols-2"
                options={pilihanData.map((d) => ({
                  value: d,
                  label: DATA_EKSPOR[d].label,
                  description: KETERANGAN_DATA[d],
                }))}
              />
            </section>
          )}

          <p className="text-body text-muted-foreground tabular-nums" aria-live="polite" data-jumlah-ekspor="">
            {jumlah === null
              ? "Menghitung…"
              : kosong
                ? `Tidak ada ${satuan} yang cocok dengan filter ini.`
                : `${angka(jumlah.baris)} ${satuan}${data === "pasien" ? "" : ` dari ${angka(jumlah.pasien)} pasien`}`}
          </p>

          <section className="flex flex-col gap-2" aria-labelledby="ekspor-kolom">
            <div className="flex items-center justify-between gap-3">
              <h3 id="ekspor-kolom" className="text-body font-medium text-foreground">
                Kolom
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setKolom(kolomBawaan(data));
                  setNikLengkap(false);
                }}
              >
                Kembalikan bawaan
              </Button>
            </div>
            <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {umum.map((x) => (
                <KotakKolom key={x.kode} {...x} dipilih={kolom.includes(x.kode)} ubah={ubahKolom} />
              ))}
            </div>
            {sensitif.length > 0 && (
              <div className="mt-2 flex flex-col gap-1 border-t border-border pt-3">
                <p className="text-caption text-muted-foreground">
                  Data identitas dan klinis. Tidak dipilih secara bawaan.
                </p>
                <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                  {sensitif.map((x) => (
                    <KotakKolom key={x.kode} {...x} dipilih={kolom.includes(x.kode)} ubah={ubahKolom} />
                  ))}
                </div>
                {kolom.includes("nik") && (
                  <label className="mt-1 flex min-h-8 items-center gap-2.5 text-body">
                    <input
                      type="checkbox"
                      checked={nikLengkap}
                      onChange={(e) => setNikLengkap(e.target.checked)}
                      className="size-4 shrink-0 accent-[var(--primary-fill)]"
                    />
                    Tampilkan NIK lengkap
                    <span className="text-caption text-muted-foreground">(bawaan: 4 digit terakhir)</span>
                  </label>
                )}
              </div>
            )}
            {kolom.length === 0 && <p className="text-caption font-medium text-danger">Pilih minimal satu kolom</p>}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-body font-medium text-foreground">Format</h3>
            <RadioCards
              label="Format berkas"
              value={format}
              onValueChange={(v) => setFormat(v as FormatEkspor)}
              className={bisaLaporan ? "sm:grid-cols-3" : "sm:grid-cols-2"}
              options={[
                {
                  value: "xlsx",
                  label: "Excel (.xlsx)",
                  description: "Siap cetak, dengan kop praktik dan tanda tangan dokter",
                },
                { value: "csv", label: "CSV", description: "Data mentah untuk diolah aplikasi lain" },
                ...(bisaLaporan
                  ? [
                      {
                        value: "pdf",
                        label: "PDF laporan",
                        description: "Ringkasan periode dan tabel rinci, dengan pratinjau",
                      },
                    ]
                  : []),
              ]}
            />
            {format === "csv" && (
              <RadioCards
                label="Pemisah kolom"
                value={pemisah}
                onValueChange={(v) => setPemisah(v as "titikkoma" | "koma")}
                className="mt-1 sm:grid-cols-2"
                options={[
                  { value: "titikkoma", label: "Titik koma ( ; )", description: "Excel dengan pengaturan Indonesia" },
                  { value: "koma", label: "Koma ( , )", description: "Excel bahasa Inggris dan aplikasi lain" },
                ]}
              />
            )}
          </section>

          <Alert tone="info" title="Ekspor bukan backup">
            Berkas tidak dienkripsi dan tidak dapat dipulihkan ke aplikasi. Simpan di lokasi yang aman. Untuk cadangan
            data gunakan Backup.
          </Alert>

          {butuhKonfirmasi && (
            <div className="flex flex-col gap-1.5" data-konfirmasi-sensitif="">
              <label className="flex items-start gap-2.5 rounded-field border border-border bg-surface-subtle px-3.5 py-3 text-body">
                <input
                  type="checkbox"
                  checked={setuju}
                  onChange={(e) => setSetuju(e.target.checked)}
                  aria-describedby={galat.konfirmasi ? "galat-konfirmasi-ekspor" : undefined}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--primary-fill)]"
                />
                <span>
                  Saya mengekspor data sensitif lebih dari satu pasien dan akan menyimpan berkasnya di lokasi yang aman
                </span>
              </label>
              {galat.konfirmasi && (
                <p id="galat-konfirmasi-ekspor" className="text-caption font-medium text-danger">
                  {galat.konfirmasi}
                </p>
              )}
            </div>
          )}

          {galat.umum && (
            <p role="alert" className="text-body font-medium text-danger">
              {galat.umum}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={sibuk} onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={sibuk}
            disabled={kolom.length === 0 || jumlah === null || kosong || (butuhKonfirmasi && !setuju)}
            onClick={() => void simpan()}
          >
            {laporan ? (
              <>
                <FileText /> Buka pratinjau
              </>
            ) : (
              <>
                <Download /> Simpan sebagai…
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Tombol "Ekspor" untuk header halaman daftar. */
export function TombolEkspor({
  pilihanData,
  filter,
  keterangan,
  className,
}: Omit<Props, "open" | "onOpenChange"> & { className?: string }) {
  const [buka, setBuka] = React.useState(false);
  return (
    <>
      <Button variant="outline" className={cn(className)} onClick={() => setBuka(true)} data-tombol-ekspor="">
        <FileSpreadsheet /> Ekspor
      </Button>
      <DialogEkspor
        open={buka}
        onOpenChange={setBuka}
        pilihanData={pilihanData}
        filter={filter}
        keterangan={keterangan}
      />
    </>
  );
}
