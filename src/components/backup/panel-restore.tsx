"use client";

import { FileSearch, RotateCcw, ShieldCheck } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ActionState } from "@/lib/action-state";
import { LABEL_JENIS_BACKUP, type JenisBackup } from "@/lib/backup";
import { formatAngka } from "@/lib/format";
import type { DampakRestore } from "@/server/backup/restore";

type Props = {
  mode: "pengaturan" | "setup";
  siapkan: (berkas: string, sandi: string | null) => Promise<ActionState & { dampak?: DampakRestore }>;
  batal: () => Promise<ActionState>;
  terapkan: (password: string, konfirmasi: string) => Promise<ActionState>;
};

function waktu(iso: string) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short" }).format(new Date(iso));
}

export function PanelRestore({ mode, siapkan, batal, terapkan }: Props) {
  const [berkas, setBerkas] = React.useState("");
  const [sandi, setSandi] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [konfirmasi, setKonfirmasi] = React.useState("");
  const [dampak, setDampak] = React.useState<DampakRestore | null>(null);
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [galat, setGalat] = React.useState<string | null>(null);
  const [berjalan, setBerjalan] = React.useState(false);
  const [sibuk, mulai] = React.useTransition();
  const setup = mode === "setup";

  const pilih = async () => {
    const p = await window.brinadental?.pilihBerkasBackup();
    if (p) {
      setBerkas(p);
      setDampak(null);
      setGalat(null);
    }
  };

  if (berjalan) {
    return (
      <Alert tone="info" title="Memulihkan data…">
        Aplikasi akan memuat ulang setelah pemulihan selesai. Jangan menutup aplikasi.
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-panel-restore>
      <Alert tone="warning" title="Pemulihan mengganti seluruh data di komputer ini">
        {setup
          ? "Data dari berkas backup akan menjadi data instalasi ini, termasuk akun dokter di dalam backup."
          : "Sebelum mengganti, aplikasi membuat backup data saat ini secara otomatis. Data saat ini juga disimpan sebagai salinan database."}
      </Alert>
      <div className="flex flex-col gap-2">
        <span className="text-caption font-medium text-muted-foreground">Berkas backup</span>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={pilih} disabled={sibuk}>
            <FileSearch /> Pilih berkas backup
          </Button>
          <span className="min-w-0 truncate text-body" data-berkas-restore>
            {berkas || <span className="text-muted-foreground">Belum dipilih</span>}
          </span>
        </div>
      </div>
      <Field
        id={`sandi-backup-${mode}`}
        label="Kata sandi backup"
        optional={!setup}
        error={err.sandiBackup}
        hint={
          setup
            ? "Kata sandi backup yang dibuat saat setup di komputer asal."
            : "Diperlukan bila berkas berasal dari instalasi lain."
        }
      >
        {(a) => (
          <Input {...a} type="password" autoComplete="off" value={sandi} onChange={(e) => setSandi(e.target.value)} />
        )}
      </Field>
      {galat && <Alert tone="danger" title={galat} />}
      {!dampak && (
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={!berkas}
            loading={sibuk}
            onClick={() =>
              mulai(async () => {
                setGalat(null);
                const r = await siapkan(berkas, sandi || null);
                if (r.ok && r.dampak) {
                  setDampak(r.dampak);
                  setErr({});
                } else {
                  setErr(r.fieldErrors ?? {});
                  setGalat(r.error ?? "Berkas backup tidak dapat diperiksa");
                }
              })
            }
          >
            <ShieldCheck /> Periksa backup
          </Button>
        </div>
      )}
      {dampak && (
        <div
          className="flex flex-col gap-4 rounded-field border border-border bg-surface-subtle p-4"
          data-dampak-restore
        >
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-body">
            <dt className="text-muted-foreground">Dibuat</dt>
            <dd>{waktu(dampak.backup.createdAt)}</dd>
            <dt className="text-muted-foreground">Jenis</dt>
            <dd>{LABEL_JENIS_BACKUP[dampak.backup.jenis as JenisBackup] ?? dampak.backup.jenis}</dd>
            <dt className="text-muted-foreground">Versi aplikasi</dt>
            <dd className="font-mono">{dampak.backup.appVersion}</dd>
            {dampak.praktik && (
              <>
                <dt className="text-muted-foreground">Praktik</dt>
                <dd>{dampak.praktik}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Audit</dt>
            <dd>{formatAngka(dampak.audit.jumlah)} catatan, rantai utuh</dd>
          </dl>
          <table className="w-full max-w-md text-body">
            <thead>
              <tr className="text-left text-caption text-muted-foreground">
                <th className="py-1 font-medium">Isi</th>
                <th className="py-1 text-right font-medium">Di backup</th>
                {dampak.aktif && <th className="py-1 text-right font-medium">Saat ini</th>}
              </tr>
            </thead>
            <tbody className="tabular">
              {(["pasien", "pemeriksaan", "consent", "pembayaran"] as const).map((k) => (
                <tr key={k}>
                  <td className="py-0.5 capitalize">{k}</td>
                  <td className="py-0.5 text-right" data-isi-backup={k}>
                    {formatAngka(dampak.isi[k])}
                  </td>
                  {dampak.aktif && <td className="py-0.5 text-right">{formatAngka(dampak.aktif[k])}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {!setup && (
            <Field id="password-restore" label="Kata sandi login dokter" error={err.password}>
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
          )}
          <Field id={`konfirmasi-restore-${mode}`} label="Ketik PULIHKAN untuk mengonfirmasi" error={err.konfirmasi}>
            {(a) => (
              <Input {...a} value={konfirmasi} autoComplete="off" onChange={(e) => setKonfirmasi(e.target.value)} />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              loading={sibuk}
              disabled={konfirmasi.trim() !== "PULIHKAN" || (!setup && !password)}
              onClick={() =>
                mulai(async () => {
                  setGalat(null);
                  const r = await terapkan(password, konfirmasi);
                  if (r.ok) setBerjalan(true);
                  else {
                    setErr(r.fieldErrors ?? {});
                    setGalat(r.error ?? "Pemulihan gagal dimulai");
                  }
                })
              }
            >
              <RotateCcw /> Pulihkan data
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={sibuk}
              onClick={() =>
                mulai(async () => {
                  await batal();
                  setDampak(null);
                  setKonfirmasi("");
                  setPassword("");
                })
              }
            >
              Batal
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
