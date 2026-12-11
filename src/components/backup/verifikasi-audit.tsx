"use client";

import { ShieldCheck } from "lucide-react";
import * as React from "react";
import { aksiVerifikasiAudit } from "@/app/(app)/pengaturan/backup-actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { formatAngka } from "@/lib/format";

export function VerifikasiAudit() {
  const [hasil, setHasil] = React.useState<{ utuh: boolean; jumlah: number; rusakDiSeq?: string } | null>(null);
  const [galat, setGalat] = React.useState<string | null>(null);
  const [sibuk, mulai] = React.useTransition();
  return (
    <div className="flex flex-col gap-3" data-verifikasi-audit>
      <div>
        <Button
          type="button"
          variant="outline"
          loading={sibuk}
          onClick={() =>
            mulai(async () => {
              const r = await aksiVerifikasiAudit();
              if (r.ok && r.hasil) {
                setHasil(r.hasil);
                setGalat(null);
              } else setGalat(r.error ?? "Verifikasi gagal dijalankan");
            })
          }
        >
          <ShieldCheck /> Periksa keutuhan
        </Button>
      </div>
      {galat && <Alert tone="danger" title={galat} />}
      {hasil &&
        (hasil.utuh ? (
          <Alert tone="success" title="Catatan audit utuh">
            {formatAngka(hasil.jumlah)} catatan diperiksa dan tidak ada yang berubah sejak dicatat.
          </Alert>
        ) : (
          <Alert tone="danger" title="Catatan audit tidak utuh">
            Catatan nomor {hasil.rusakDiSeq} tidak cocok dengan catatan sebelumnya. Catatan audit telah diubah di luar
            aplikasi. Simpan kondisi ini dan hubungi bantuan pemulihan.
          </Alert>
        ))}
    </div>
  );
}
