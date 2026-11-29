"use client";

import { CircleCheck, Download, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import * as React from "react";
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
import { Progress } from "@/components/ui/feedback";
import type { StatusPembaruan } from "@/types/brinadental";
import { formatMb, usePembaruan } from "./use-pembaruan";

const TERKUNCI: StatusPembaruan["jenis"][] = ["verifikasi", "backup", "memasang"];

function kunci(s: StatusPembaruan) {
  return `${s.jenis}:${"versi" in s ? s.versi : ""}`;
}

function harusTampil(s: StatusPembaruan) {
  switch (s.jenis) {
    case "tersedia":
    case "siap":
      return !s.ditunda;
    case "mengunduh":
    case "unduh-gagal":
    case "draf-aktif":
    case "verifikasi":
    case "backup":
    case "siap-pasang":
    case "memasang":
    case "berhasil":
    case "gagal":
      return true;
    default:
      return false;
  }
}

function Catatan({ teks }: { teks: string }) {
  if (!teks) return <p className="text-body text-muted-foreground">Catatan perubahan tidak tersedia.</p>;
  return (
    <div
      className="max-h-56 overflow-y-auto rounded-field border border-border bg-surface-subtle p-3 text-body whitespace-pre-wrap"
      data-catatan-pembaruan
    >
      {teks}
    </div>
  );
}

export function DialogPembaruan() {
  const { status, unduh, siapkan, pasang, nanti } = usePembaruan();
  const [ditutup, setDitutup] = React.useState<string | null>(null);
  const [prevKunci, setPrevKunci] = React.useState<string | null>(null);
  const k = status ? kunci(status) : null;
  if (k !== prevKunci) {
    setPrevKunci(k);
    if (status?.jenis !== "mengunduh") setDitutup(null);
  }
  if (!status || !harusTampil(status)) return null;
  const buka = ditutup !== k && !(status.jenis === "mengunduh" && ditutup?.startsWith("mengunduh:"));
  const terkunci = TERKUNCI.includes(status.jenis);
  const tutup = () => {
    setDitutup(k);
    if (status.jenis === "tersedia" || status.jenis === "siap") void nanti();
  };

  let isi: {
    judul: string;
    deskripsi?: string;
    badan?: React.ReactNode;
    tombol?: React.ReactNode;
    ikon?: React.ReactNode;
  };
  switch (status.jenis) {
    case "tersedia":
      isi = {
        judul: "Pembaruan tersedia",
        deskripsi: `BrinaDental ERM versi ${status.versi}${status.ukuran ? ` · ${formatMb(status.ukuran)}` : ""}. Pembaruan tidak wajib dipasang sekarang.`,
        badan: <Catatan teks={status.catatan} />,
        tombol: (
          <>
            <Button type="button" variant="outline" onClick={tutup}>
              Nanti saja
            </Button>
            <Button type="button" variant="primary" onClick={() => void unduh()}>
              <Download /> Unduh pembaruan
            </Button>
          </>
        ),
      };
      break;
    case "mengunduh":
      isi = {
        judul: "Mengunduh pembaruan…",
        deskripsi: `Versi ${status.versi}. Anda dapat lanjut bekerja selama unduhan berjalan.`,
        badan: (
          <Progress
            value={status.persen}
            label="Unduhan pembaruan"
            detail={
              status.total
                ? `${formatMb(status.diterima)} dari ${formatMb(status.total)}${status.kecepatan ? ` · ${formatMb(status.kecepatan)}/detik` : ""}`
                : undefined
            }
          />
        ),
        tombol: (
          <Button type="button" variant="outline" onClick={() => setDitutup(k)}>
            Lanjut bekerja
          </Button>
        ),
      };
      break;
    case "unduh-gagal":
      isi = {
        judul: "Unduhan belum selesai",
        deskripsi: status.pesan,
        ikon: <TriangleAlert className="size-5 text-warning" aria-hidden />,
        tombol: (
          <>
            <Button type="button" variant="outline" onClick={() => setDitutup(k)}>
              Tutup
            </Button>
            <Button type="button" variant="primary" onClick={() => void unduh()}>
              <RefreshCw /> Coba lagi
            </Button>
          </>
        ),
      };
      break;
    case "siap":
      isi = {
        judul: "Pembaruan siap diinstal",
        deskripsi: `Versi ${status.versi} sudah diunduh. Sebelum dipasang, aplikasi memeriksa paket dan mencadangkan data.`,
        tombol: (
          <>
            <Button type="button" variant="outline" onClick={tutup}>
              Nanti saja
            </Button>
            <Button type="button" variant="primary" onClick={() => void siapkan()}>
              Siapkan instalasi
            </Button>
          </>
        ),
      };
      break;
    case "draf-aktif":
      isi = {
        judul: "Selesaikan atau simpan pemeriksaan terlebih dahulu",
        deskripsi:
          "Ada perubahan yang belum disimpan. Simpan draf atau selesaikan pekerjaan, lalu siapkan instalasi kembali dari Pengaturan.",
        ikon: <TriangleAlert className="size-5 text-warning" aria-hidden />,
        tombol: (
          <Button type="button" variant="primary" onClick={() => setDitutup(k)}>
            Kembali ke pemeriksaan
          </Button>
        ),
      };
      break;
    case "verifikasi":
      isi = {
        judul: "Memeriksa paket pembaruan…",
        ikon: <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />,
      };
      break;
    case "backup":
      isi = {
        judul: "Mencadangkan data…",
        deskripsi: "Backup sebelum pembaruan sedang dibuat dan diperiksa. Jangan menutup aplikasi.",
        ikon: <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />,
      };
      break;
    case "siap-pasang":
      isi = {
        judul: "Pasang pembaruan sekarang?",
        deskripsi: `Versi ${status.versi} sudah diperiksa dan data sudah dicadangkan.`,
        badan: (
          <div className="flex flex-col gap-2 text-body">
            <p>
              Aplikasi akan ditutup, pembaruan dipasang, lalu aplikasi dibuka kembali dan menyiapkan data. Pastikan
              tidak ada pasien yang sedang ditangani.
            </p>
            <p className="text-caption text-muted-foreground break-all">Backup: {status.backup}</p>
          </div>
        ),
        tombol: (
          <>
            <Button type="button" variant="outline" onClick={() => setDitutup(k)}>
              Nanti saja
            </Button>
            <Button type="button" variant="primary" onClick={() => void pasang()}>
              Pasang dan mulai ulang
            </Button>
          </>
        ),
      };
      break;
    case "memasang":
      isi = {
        judul: "Memasang pembaruan…",
        deskripsi: "Aplikasi akan ditutup dan dibuka kembali setelah pembaruan terpasang.",
        ikon: <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />,
      };
      break;
    case "berhasil":
      isi = {
        judul: "Pembaruan berhasil",
        deskripsi: `BrinaDental ERM kini versi ${status.versi}. Data sudah diperiksa dan siap digunakan.`,
        ikon: <CircleCheck className="size-5 text-success" aria-hidden />,
        badan: status.catatan ? (
          <details>
            <summary className="cursor-pointer text-body font-medium text-primary-text">Lihat perubahan</summary>
            <div className="mt-2">
              <Catatan teks={status.catatan} />
            </div>
          </details>
        ) : undefined,
        tombol: (
          <Button type="button" variant="primary" onClick={() => setDitutup(k)}>
            Selesai
          </Button>
        ),
      };
      break;
    default:
      isi = {
        judul: "Pembaruan belum berhasil",
        deskripsi: status.jenis === "gagal" ? status.pesan : undefined,
        ikon: <TriangleAlert className="size-5 text-danger" aria-hidden />,
        tombol: (
          <Button type="button" variant="primary" onClick={() => setDitutup(k)}>
            Tutup
          </Button>
        ),
      };
  }

  return (
    <Dialog open={buka} onOpenChange={(o) => !o && !terkunci && tutup()}>
      <DialogContent size="md" dismissible={!terkunci} data-dialog-pembaruan={status.jenis}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isi.ikon}
            {isi.judul}
          </DialogTitle>
          {isi.deskripsi && <DialogDescription>{isi.deskripsi}</DialogDescription>}
        </DialogHeader>
        {isi.badan && <DialogBody>{isi.badan}</DialogBody>}
        {isi.tombol && <DialogFooter>{isi.tombol}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}
