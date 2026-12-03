"use client";

import { RotateCcw } from "lucide-react";
import * as React from "react";
import { aksiMulaiPraktikBaru } from "@/app/(app)/pengaturan/praktik-actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function PanelPraktikBaru() {
  const [password, setPassword] = React.useState("");
  const [sandiBackup, setSandiBackup] = React.useState("");
  const [namaPraktik, setNamaPraktik] = React.useState("");
  const [konfirmasi, setKonfirmasi] = React.useState("");
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [galat, setGalat] = React.useState<string | null>(null);
  const [berjalan, setBerjalan] = React.useState(false);
  const [sibuk, mulai] = React.useTransition();

  if (berjalan) {
    return (
      <Alert tone="info" title="Memulai praktik baru…">
        Data praktik lama diarsipkan dan aplikasi akan dimulai ulang. Jangan menutup aplikasi.
      </Alert>
    );
  }

  const siap = password && sandiBackup && namaPraktik && konfirmasi.trim() === "MULAI PRAKTIK BARU";

  return (
    <div className="flex flex-col gap-4" data-panel-praktik-baru>
      <Alert tone="warning" title="Mulai praktik baru di komputer ini">
        Data praktik saat ini diarsipkan dan tidak dihapus. Arsip hanya bisa dibuka dengan kata sandi backup praktik
        ini. Aplikasi membuat backup terverifikasi sebelum peralihan. Jika gagal, data praktik ini dikembalikan.
      </Alert>
      <Field id="praktik-password" label="Kata sandi login dokter" error={err.password}>
        {(a) => (
          <Input
            {...a}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
      </Field>
      <Field
        id="praktik-sandi-backup"
        label="Kata sandi backup praktik ini"
        error={err.sandiBackup}
        hint="Diperlukan untuk membuat dan membuka arsip."
      >
        {(a) => (
          <Input
            {...a}
            type="password"
            autoComplete="off"
            value={sandiBackup}
            onChange={(e) => setSandiBackup(e.target.value)}
          />
        )}
      </Field>
      <Field id="praktik-nama" label="Ketik nama praktik saat ini" error={err.namaPraktik}>
        {(a) => (
          <Input {...a} autoComplete="off" value={namaPraktik} onChange={(e) => setNamaPraktik(e.target.value)} />
        )}
      </Field>
      <Field id="praktik-konfirmasi" label="Ketik MULAI PRAKTIK BARU untuk mengonfirmasi" error={err.konfirmasi}>
        {(a) => <Input {...a} autoComplete="off" value={konfirmasi} onChange={(e) => setKonfirmasi(e.target.value)} />}
      </Field>
      {galat && <Alert tone="danger" title={galat} />}
      <div>
        <Button
          type="button"
          variant="destructive"
          loading={sibuk}
          disabled={!siap}
          onClick={() =>
            mulai(async () => {
              setGalat(null);
              const r = await aksiMulaiPraktikBaru(password, sandiBackup, namaPraktik, konfirmasi);
              if (r.ok) setBerjalan(true);
              else {
                setErr(r.fieldErrors ?? {});
                setGalat(r.error ?? "Mulai praktik baru belum berhasil dimulai");
              }
            })
          }
        >
          <RotateCcw /> Mulai praktik baru
        </Button>
      </div>
    </div>
  );
}
