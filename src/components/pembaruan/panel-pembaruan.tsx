"use client";

import { Download, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/feedback";
import type { StatusPembaruan } from "@/types/brinadental";
import { usePembaruan } from "./use-pembaruan";

function waktu(iso: string) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short" }).format(new Date(iso));
}

function teks(s: StatusPembaruan | null): string {
  if (!s) return "Pembaruan hanya tersedia di aplikasi desktop.";
  switch (s.jenis) {
    case "idle":
      return s.terkonfigurasi
        ? "Periksa pembaruan"
        : "Sumber pembaruan belum dikonfigurasi untuk instalasi ini, biasanya karena dipasang dari installer buatan lokal. Pasang installer dari rilis resmi agar pembaruan otomatis aktif; data tidak terhapus.";
    case "memeriksa":
      return "Memeriksa pembaruan…";
    case "terbaru":
      return `Aplikasi sudah menggunakan versi terbaru. Diperiksa ${waktu(s.terakhirDiperiksa)}.`;
    case "offline":
      return "Tidak dapat memeriksa pembaruan saat offline. Seluruh fungsi lokal tetap berjalan.";
    case "periksa-gagal":
      return s.pesan;
    case "tersedia":
      return `Pembaruan tersedia: versi ${s.versi}.`;
    case "mengunduh":
      return `Mengunduh pembaruan versi ${s.versi}…`;
    case "unduh-gagal":
      return `Unduhan belum selesai. ${s.pesan}`;
    case "siap":
      return `Pembaruan versi ${s.versi} siap diinstal.`;
    case "draf-aktif":
      return "Selesaikan atau simpan pemeriksaan terlebih dahulu.";
    case "verifikasi":
      return "Memeriksa paket pembaruan…";
    case "backup":
      return "Mencadangkan data…";
    case "siap-pasang":
      return `Versi ${s.versi} siap dipasang. Data sudah dicadangkan.`;
    case "memasang":
      return "Memasang pembaruan…";
    case "berhasil":
      return `Pembaruan berhasil. Aplikasi kini versi ${s.versi}.`;
    case "gagal":
      return `Pembaruan belum berhasil. ${s.pesan}`;
  }
}

export function PanelPembaruan() {
  const { status, periksa, unduh, siapkan, pasang } = usePembaruan();
  const j = status?.jenis;
  const bisaPeriksa =
    !!status &&
    (j === "terbaru" ||
      j === "offline" ||
      j === "periksa-gagal" ||
      j === "berhasil" ||
      j === "gagal" ||
      (j === "idle" && status.jenis === "idle" && status.terkonfigurasi));
  return (
    <div className="flex flex-col gap-3" data-panel-pembaruan={j ?? "tidak-ada"}>
      <p className="text-body" role="status" aria-live="polite">
        {teks(status)}
      </p>
      {status?.jenis === "mengunduh" && (
        <Progress value={status.persen} label="Unduhan pembaruan" className="max-w-md" />
      )}
      <div className="flex flex-wrap gap-2">
        {bisaPeriksa && (
          <Button type="button" variant="outline" size="sm" onClick={() => void periksa()}>
            <RefreshCw /> Periksa pembaruan
          </Button>
        )}
        {(j === "tersedia" || j === "unduh-gagal") && (
          <Button type="button" variant="primary" size="sm" onClick={() => void unduh()}>
            <Download /> Unduh pembaruan
          </Button>
        )}
        {(j === "siap" || j === "draf-aktif") && (
          <Button type="button" variant="primary" size="sm" onClick={() => void siapkan()}>
            Siapkan instalasi
          </Button>
        )}
        {j === "siap-pasang" && (
          <Button type="button" variant="primary" size="sm" onClick={() => void pasang()}>
            Pasang dan mulai ulang
          </Button>
        )}
      </div>
      <p className="text-caption text-muted-foreground">
        Pemeriksaan pembaruan hanya meminta informasi versi ke server rilis dan tidak mengirim data pasien.
      </p>
    </div>
  );
}
