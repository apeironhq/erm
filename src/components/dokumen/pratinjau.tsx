"use client";

import { ArrowLeft, FileDown, FileWarning, Loader2, Printer, RotateCcw } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { aksiCatatDokumen } from "@/app/(app)/cetak/actions";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { jalurDokumen, type JenisDokumen } from "@/lib/dokumen";
import { DAFTAR_UKURAN, UKURAN_KERTAS, type PengaturanPrinter, type UkuranKertas } from "@/lib/kuitansi";
import { wadah } from "@/components/ui/pilihan";
import { HalamanPdf } from "./halaman-pdf";
import type { InfoPratinjau } from "@/server/dokumen";

type Keadaan =
  | { jenis: "memuat" }
  | { jenis: "siap"; id: string; pdf: Uint8Array; halaman: number; kertas: UkuranKertas | null }
  | { jenis: "gagal"; pesan: string };

type Props = { jenis: JenisDokumen; id: string; versi: number | null; jalur: string; info: InfoPratinjau };

function pesanGalat(err: unknown) {
  const m = err instanceof Error ? err.message : "";
  return m.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") || "Dokumen gagal disiapkan.";
}

export function PratinjauDokumen({ jenis, id, versi, jalur, info }: Props) {
  const [keadaan, setKeadaan] = React.useState<Keadaan>({ jenis: "memuat" });
  const [sibuk, setSibuk] = React.useState<"cetak" | "pdf" | null>(null);
  const [percobaan, setPercobaan] = React.useState(0);
  const kuitansi = jenis === "pembayaran";
  const [ukuran, setUkuran] = React.useState<UkuranKertas | null>(kuitansi ? null : "a4");
  const [printer, setPrinter] = React.useState<PengaturanPrinter | null>(null);
  const jalurAktif = kuitansi ? (ukuran ? jalurDokumen("pembayaran", id, null, ukuran) : null) : jalur;

  React.useEffect(() => {
    if (!kuitansi) return;
    let batal = false;
    Promise.resolve()
      .then(() => window.brinadental?.printer.pengaturan() ?? null)
      .then((p) => {
        if (batal) return;
        setPrinter(p);
        setUkuran(p?.ukuran ?? "a4");
      })
      .catch(() => {
        if (!batal) setUkuran("a4");
      });
    return () => {
      batal = true;
    };
  }, [kuitansi]);

  React.useEffect(() => {
    if (!info.tersedia || !jalurAktif) return;
    const jembatan = window.brinadental?.dokumen;
    let batal = false;
    let dibuat: string | null = null;
    Promise.resolve()
      .then(() => {
        if (!jembatan) throw new Error("Pratinjau dan cetak hanya tersedia di aplikasi desktop BrinaDental ERM.");
        return jembatan.buat(jalurAktif, info.namaBerkas);
      })
      .then((r) => {
        dibuat = r.id;
        if (batal) return;
        setKeadaan({ jenis: "siap", id: r.id, pdf: r.pdf, halaman: r.halaman, kertas: r.kertas.ukuran });
        void aksiCatatDokumen(jenis, id, "pratinjau", versi);
      })
      .catch((err) => {
        if (!batal) setKeadaan({ jenis: "gagal", pesan: pesanGalat(err) });
      });
    return () => {
      batal = true;
      if (dibuat) void jembatan?.tutup(dibuat);
    };
  }, [jalurAktif, info.namaBerkas, info.tersedia, jenis, id, versi, percobaan]);

  const gagalRender = React.useCallback(
    () => setKeadaan({ jenis: "gagal", pesan: "Halaman dokumen tidak dapat digambar. Simpan PDF tetap dapat dicoba." }),
    [],
  );

  const cetak = async () => {
    if (keadaan.jenis !== "siap") return;
    setSibuk("cetak");
    try {
      const r = await window.brinadental!.dokumen.cetak(keadaan.id, kuitansi ? { pakaiPengaturan: true } : undefined);
      if (r.ok) {
        await aksiCatatDokumen(jenis, id, "cetak", versi);
        toast.success("Dokumen dikirim ke printer");
      } else if (r.alasan && r.alasan !== "cancelled") toast.error(`Pencetakan gagal: ${r.alasan}`);
    } catch (err) {
      toast.error(pesanGalat(err));
    } finally {
      setSibuk(null);
    }
  };

  const simpan = async () => {
    if (keadaan.jenis !== "siap") return;
    setSibuk("pdf");
    try {
      const berkas = await window.brinadental!.dokumen.simpan(keadaan.id);
      if (berkas) {
        await aksiCatatDokumen(jenis, id, "pdf", versi);
        toast.success("PDF tersimpan", {
          description: berkas,
          action: { label: "Tampilkan", onClick: () => void window.brinadental?.dokumen.bukaFolder(berkas) },
        });
      }
    } catch (err) {
      toast.error(pesanGalat(err));
    } finally {
      setSibuk(null);
    }
  };

  const siap = keadaan.jenis === "siap";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5" data-pratinjau-dokumen={keadaan.jenis}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-start gap-4">
          <Button asChild variant="outline" size="icon" aria-label="Kembali">
            <Link href={info.kembali}>
              <ArrowLeft />
            </Link>
          </Button>
          <div className="min-w-0">
            <h1 className="text-[32px] leading-10 font-semibold tracking-[-0.03em]">{info.judul}</h1>
            <p className="mt-1 truncate text-body text-muted-foreground">
              {info.keterangan}
              {siap ? ` · ${keadaan.halaman} halaman ${UKURAN_KERTAS[keadaan.kertas ?? "a4"].label}` : ""}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" onClick={simpan} disabled={!siap || sibuk !== null} loading={sibuk === "pdf"}>
            <FileDown /> Simpan PDF
          </Button>
          <Button variant="primary" onClick={cetak} disabled={!siap || sibuk !== null} loading={sibuk === "cetak"}>
            <Printer /> Cetak
          </Button>
        </div>
      </div>

      {kuitansi && (
        <div className="flex flex-wrap items-center justify-between gap-3" data-pilih-kertas>
          <div
            role="radiogroup"
            aria-label="Ukuran kertas"
            className={cn("flex flex-wrap gap-1 rounded-full p-1", wadah)}
          >
            {DAFTAR_UKURAN.map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={ukuran === u}
                disabled={sibuk !== null}
                onClick={() => {
                  if (ukuran === u) return;
                  setKeadaan({ jenis: "memuat" });
                  setUkuran(u);
                }}
                className={cn(
                  "h-9 rounded-full px-4 text-body transition-colors",
                  ukuran === u
                    ? "bg-primary-fill font-medium text-primary-on"
                    : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                )}
              >
                {UKURAN_KERTAS[u].label}
              </button>
            ))}
          </div>
          <p className="text-caption text-muted-foreground">
            {printer
              ? `Printer: ${printer.perangkat ?? "bawaan Windows"} · ${printer.salinan} salinan`
              : "Printer mengikuti pengaturan"}{" "}
            ·{" "}
            <Link href="/pengaturan?bagian=printer" className="text-primary-text hover:underline">
              Ubah di Pengaturan
            </Link>
          </p>
        </div>
      )}

      <section
        aria-label="Pratinjau dokumen"
        className="relative flex min-h-[560px] flex-1 overflow-hidden rounded-panel border border-border bg-surface-subtle"
      >
        {!info.tersedia ? (
          <Pesan ikon={FileWarning} judul="Dokumen belum dapat dibuat">
            {info.alasanTidakTersedia}
          </Pesan>
        ) : keadaan.jenis === "memuat" ? (
          <Pesan ikon={Loader2} berputar judul="Menyiapkan dokumen">
            Data diambil dari database lokal dan disusun menjadi halaman A4
          </Pesan>
        ) : keadaan.jenis === "gagal" ? (
          <Pesan
            ikon={FileWarning}
            judul="Dokumen belum dapat ditampilkan"
            aksi={
              <Button
                variant="outline"
                onClick={() => {
                  setKeadaan({ jenis: "memuat" });
                  setPercobaan((n) => n + 1);
                }}
              >
                <RotateCcw /> Coba lagi
              </Button>
            }
          >
            {keadaan.pesan}
          </Pesan>
        ) : (
          <div className="absolute inset-0 overflow-y-auto" tabIndex={0} aria-label={`Halaman ${info.judul}`}>
            <HalamanPdf data={keadaan.pdf} judul={info.judul} onGagal={gagalRender} />
          </div>
        )}
      </section>
    </div>
  );
}

function Pesan({
  ikon: Ikon,
  judul,
  berputar,
  aksi,
  children,
}: {
  ikon: typeof FileWarning;
  judul: string;
  berputar?: boolean;
  aksi?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="m-auto flex max-w-md flex-col items-center gap-3 p-8 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-surface text-muted-foreground">
        <Ikon aria-hidden className={berputar ? "size-5 animate-spin" : "size-5"} />
      </span>
      <p className="text-panel font-semibold">{judul}</p>
      {children && <p className="text-body text-muted-foreground">{children}</p>}
      {aksi}
    </div>
  );
}
