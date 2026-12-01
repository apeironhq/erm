"use client";

import { CloudUpload, RefreshCw, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { aksiKirimUlangSatusehat } from "@/app/(app)/pengaturan/satusehat-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { LABEL_STATUS_SATUSEHAT, type StatusSatusehat } from "@/lib/satusehat";

const NADA: Record<StatusSatusehat, "neutral" | "success" | "warning" | "danger" | "info"> = {
  BELUM_DIKONFIGURASI: "neutral",
  TIDAK_ADA: "neutral",
  MENUNGGU: "info",
  BERHASIL: "success",
  GAGAL: "danger",
  PERLU_TINJAUAN: "warning",
};

const RESOURCE: Record<string, string> = {
  Encounter: "Kunjungan",
  Condition: "Diagnosis",
  Procedure: "Tindakan",
};

export function StatusSatusehatPemeriksaan({
  pemeriksaanId,
  status,
  masalah,
  className,
}: {
  pemeriksaanId: string;
  status: StatusSatusehat;
  masalah: { resourceType: string; error: string }[];
  className?: string;
}) {
  const router = useRouter();
  const [sibuk, mulai] = React.useTransition();
  const bisaUlang = status === "GAGAL" || status === "PERLU_TINJAUAN";

  const kelompok = new Map<string, Map<string, number>>();
  for (const m of masalah) {
    const pesan = m.error.replace(/\.$/, "");
    const peta = kelompok.get(pesan) ?? new Map<string, number>();
    const nama = RESOURCE[m.resourceType] ?? m.resourceType;
    peta.set(nama, (peta.get(nama) ?? 0) + 1);
    kelompok.set(pesan, peta);
  }

  return (
    <section
      aria-label="Status SATUSEHAT"
      data-status-satusehat={status}
      className={cn("flex flex-col gap-4 rounded-panel border border-border bg-surface p-5", className)}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-tile-aqua text-tile-aqua-text">
          <CloudUpload aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-panel font-semibold">SATUSEHAT</span>
          <span className="text-caption text-muted-foreground">Pengiriman data kunjungan</span>
        </div>
        <Badge tone={NADA[status]} titik>
          {LABEL_STATUS_SATUSEHAT[status]}
        </Badge>
      </div>
      {kelompok.size > 0 && (
        <ul className="flex flex-col gap-2">
          {[...kelompok].map(([pesan, peta]) => (
            <li key={pesan} className="sub-kartu flex-row items-start gap-3 p-3">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
              <div className="flex min-w-0 flex-col gap-1.5">
                <p className="text-body font-medium">{pesan}</p>
                <div className="flex flex-wrap gap-1.5">
                  {[...peta].map(([nama, n]) => (
                    <Badge key={nama} tone="neutral">
                      {nama}
                      {n > 1 && <span className="tabular"> ×{n}</span>}
                    </Badge>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {bisaUlang && (
        <div className="mt-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={sibuk}
            onClick={() =>
              mulai(async () => {
                const r = await aksiKirimUlangSatusehat(pemeriksaanId);
                if (r.ok) toast.success("Pengiriman ulang diproses");
                else toast.error(r.error ?? "Pengiriman ulang gagal");
                router.refresh();
              })
            }
          >
            <RefreshCw aria-hidden className="size-4" />
            {sibuk ? "Mengirim…" : "Kirim ulang"}
          </Button>
        </div>
      )}
    </section>
  );
}
