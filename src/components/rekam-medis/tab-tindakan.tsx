"use client";

import { Pencil, Plus, Save, Stethoscope, Trash2 } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useJagaIsian } from "@/components/ui/jaga-isian";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { formatRupiah } from "@/lib/format";
import { isFdiValid } from "@/lib/odontogram";
import type { MasterTindakanItem } from "@/server/master/tindakan";
import type { IsiWorkspace } from "./tipe";

// Kunci tetap tindakan (UUID) dikirim ke server agar tautan consent tidak putus saat autosave (B-01).
const kunciBaru = () => crypto.randomUUID();

type ModeDialog = { mode: "master" | "manual"; kunci: string | null };
type FormTindakan = {
  masterTindakanId: number | null;
  nama: string;
  jumlah: string;
  gigiFdi: string;
  memerlukanConsent: boolean | null;
};

function labelConsent(v: boolean | null) {
  return v === null ? "Belum ditentukan" : v ? "Perlu consent" : "Tidak perlu";
}

function validasiTindakan(f: FormTindakan, mode: ModeDialog["mode"]) {
  const e: Record<string, string> = {};
  if (mode === "master" && !f.masterTindakanId) e.master = "Pilih tindakan dari master";
  if (mode === "manual" && !f.nama.trim()) e.nama = "Nama tindakan wajib diisi";
  if (!/^\d{1,3}$/.test(f.jumlah) || Number(f.jumlah) < 1) e.jumlah = "Jumlah minimal 1";
  if (f.gigiFdi && !(/^\d{2}$/.test(f.gigiFdi) && isFdiValid(Number(f.gigiFdi))))
    e.gigiFdi = "Nomor gigi FDI tidak valid";
  return e;
}

function DialogTindakan({
  buka,
  onTutup,
  master,
  awal,
  onSimpan,
}: {
  buka: ModeDialog | null;
  onTutup: () => void;
  master: MasterTindakanItem[];
  awal: FormTindakan | null;
  onSimpan: (f: FormTindakan) => void;
}) {
  const jaga = useJagaIsian(onTutup, "Isian tindakan akan hilang jika popup ditutup sekarang.");
  return (
    <>
      <Dialog open={!!buka} onOpenChange={(o) => !o && jaga.mintaTutup()}>
        <DialogContent size="md">
          {buka && (
            <IsiDialogTindakan buka={buka} master={master} awal={awal} onSimpan={onSimpan} onKotor={jaga.tandaiKotor} />
          )}
        </DialogContent>
      </Dialog>
      {jaga.konfirmasi}
    </>
  );
}

function IsiDialogTindakan({
  buka,
  master,
  awal,
  onSimpan,
  onKotor,
}: {
  buka: ModeDialog;
  master: MasterTindakanItem[];
  awal: FormTindakan | null;
  onSimpan: (f: FormTindakan) => void;
  onKotor: (kotor: boolean) => void;
}) {
  const [mula] = React.useState<FormTindakan>(
    () => awal ?? { masterTindakanId: null, nama: "", jumlah: "1", gigiFdi: "", memerlukanConsent: null },
  );
  const [f, setF] = React.useState<FormTindakan>(mula);
  React.useEffect(() => {
    const k = Object.keys(mula) as (keyof FormTindakan)[];
    onKotor(k.some((x) => f[x] !== mula[x]));
    return () => onKotor(false);
  }, [f, mula, onKotor]);
  const [err, setErr] = React.useState<Record<string, string>>({});
  const edit = buka.kunci !== null;
  const set = (patch: Partial<FormTindakan>) => setF((v) => ({ ...v, ...patch }));

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const hasil = validasiTindakan(f, buka.mode);
        setErr(hasil);
        if (Object.keys(hasil).length === 0) onSimpan({ ...f, nama: f.nama.trim() });
      }}
      className="flex min-h-0 flex-col"
    >
      <DialogHeader className="flex-row items-center gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-fill text-primary-on">
          <Stethoscope aria-hidden className="size-6" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <DialogTitle className="text-section">{edit ? "Ubah tindakan" : "Tambah tindakan"}</DialogTitle>
          <DialogDescription>
            {buka.mode === "master" ? "Pilih tindakan dari Data Master." : "Catat tindakan yang tidak ada di master."}
          </DialogDescription>
        </div>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        {buka.mode === "master" ? (
          edit ? (
            <div className="flex flex-wrap items-center gap-2 rounded-field bg-surface-subtle px-4 py-3">
              <span className="font-medium">{f.nama}</span>
              <Badge tone="neutral">Master</Badge>
            </div>
          ) : (
            <Field id="pilih-master-tindakan" label="Tindakan dari master" required error={err.master}>
              {(a) => (
                <Combobox
                  {...a}
                  value={f.masterTindakanId ? String(f.masterTindakanId) : null}
                  items={master.map((m) => ({
                    value: String(m.id),
                    label: m.nama,
                    detail:
                      [
                        m.kodeIcd9cm,
                        m.memerlukanConsent ? "perlu consent" : null,
                        m.tarif === null ? null : formatRupiah(m.tarif),
                      ]
                        .filter(Boolean)
                        .join(" · ") || undefined,
                  }))}
                  placeholder="Pilih tindakan"
                  searchPlaceholder="Cari tindakan…"
                  onValueChange={(v) => {
                    const m = master.find((x) => String(x.id) === v);
                    if (m) set({ masterTindakanId: m.id, nama: m.nama, memerlukanConsent: m.memerlukanConsent });
                  }}
                />
              )}
            </Field>
          )
        ) : (
          <Field id="nama-tindakan" label="Nama tindakan" required error={err.nama}>
            {(a) => <Input {...a} value={f.nama} maxLength={200} onChange={(e) => set({ nama: e.target.value })} />}
          </Field>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field id="jumlah-tindakan" label="Jumlah" required error={err.jumlah}>
            {(a) => (
              <Input
                {...a}
                inputMode="numeric"
                value={f.jumlah}
                maxLength={3}
                onChange={(e) => set({ jumlah: e.target.value })}
              />
            )}
          </Field>
          <Field id="gigi-tindakan" label="Gigi (FDI)" optional error={err.gigiFdi}>
            {(a) => (
              <Input
                {...a}
                inputMode="numeric"
                placeholder="—"
                value={f.gigiFdi}
                maxLength={2}
                onChange={(e) => set({ gigiFdi: e.target.value })}
              />
            )}
          </Field>
        </div>
        {buka.mode === "manual" ? (
          <Field id="consent-tindakan" label="Kebutuhan consent">
            {(a) => (
              <Select
                {...a}
                value={f.memerlukanConsent === null ? undefined : f.memerlukanConsent ? "ya" : "tidak"}
                placeholder="Tentukan"
                onValueChange={(v) => set({ memerlukanConsent: v === "ya" })}
                options={[
                  { value: "ya", label: "Perlu consent" },
                  { value: "tidak", label: "Tidak perlu" },
                ]}
              />
            )}
          </Field>
        ) : (
          f.masterTindakanId && (
            <p className="text-caption text-muted-foreground">
              Kebutuhan consent mengikuti master: {labelConsent(f.memerlukanConsent).toLowerCase()}.
            </p>
          )
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Batal
          </Button>
        </DialogClose>
        <Button type="submit" variant="primary">
          <Save /> Simpan
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TabTindakan({
  isi,
  ubah,
  master,
  readOnly,
  error,
}: {
  isi: IsiWorkspace;
  ubah: (patch: Partial<IsiWorkspace> | ((lama: IsiWorkspace) => Partial<IsiWorkspace>)) => void;
  master: MasterTindakanItem[];
  readOnly: boolean;
  error?: Record<string, string>;
}) {
  const [buka, setBuka] = React.useState<ModeDialog | null>(null);
  const daftar = isi.tindakan;
  const awal = buka?.kunci ? (daftar.find((t) => t.kunci === buka.kunci) ?? null) : null;

  const simpan = (f: FormTindakan) => {
    if (buka?.kunci) {
      ubah({ tindakan: daftar.map((t) => (t.kunci === buka.kunci ? { ...t, ...f } : t)) });
    } else {
      ubah({ tindakan: [...daftar, { ...f, kunci: kunciBaru() }] });
    }
    setBuka(null);
  };

  const hapus = (kunci: string) => {
    const posisi = daftar.findIndex((t) => t.kunci === kunci);
    if (posisi < 0) return;
    const dihapus = daftar[posisi];
    ubah((lama) => ({ tindakan: lama.tindakan.filter((t) => t.kunci !== kunci) }));
    toast(`${dihapus.nama || "Tindakan"} dihapus`, {
      duration: 8000,
      action: {
        label: "Urungkan",
        onClick: () =>
          ubah((lama) => {
            if (lama.tindakan.some((t) => t.kunci === kunci)) return {};
            const t = [...lama.tindakan];
            t.splice(Math.min(posisi, t.length), 0, dihapus);
            return { tindakan: t };
          }),
      },
    });
  };

  return (
    <section
      aria-labelledby="judul-tindakan"
      className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="judul-tindakan" className="text-panel font-semibold">
          Tindakan medis
        </h3>
        {!readOnly && (
          <div className="ml-auto flex flex-wrap gap-2">
            {master.length > 0 && (
              <Button type="button" variant="primary" onClick={() => setBuka({ mode: "master", kunci: null })}>
                <Plus /> Tambah dari master
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => setBuka({ mode: "manual", kunci: null })}>
              <Plus /> Tambah tindakan manual
            </Button>
          </div>
        )}
      </div>
      {error?.tindakan && (
        <p role="alert" className="text-body text-danger">
          {error.tindakan}
        </p>
      )}
      {daftar.length === 0 ? (
        <p className="text-body text-muted-foreground">Belum ada tindakan yang dicatat pada kunjungan ini.</p>
      ) : (
        <div className="overflow-hidden rounded-[16px] border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama tindakan</TableHead>
                <TableHead className="w-24">Jumlah</TableHead>
                <TableHead className="w-28">Gigi (FDI)</TableHead>
                <TableHead className="w-44">Consent</TableHead>
                {!readOnly && <TableHead className="w-28 text-right">Aksi</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {daftar.map((t, i) => {
                const pesan = ["nama", "jumlah", "gigiFdi"]
                  .map((k) => error?.[`tindakan.${i}.${k}`])
                  .filter(Boolean)
                  .join(" · ");
                const label = t.nama || `Tindakan ${i + 1}`;
                return (
                  <TableRow key={t.kunci} data-tindakan={i}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{label}</span>
                        {t.masterTindakanId && <Badge tone="neutral">Master</Badge>}
                      </div>
                      {pesan && <p className="mt-1 text-caption text-danger">{pesan}</p>}
                    </TableCell>
                    <TableCell className="tabular">{t.jumlah}</TableCell>
                    <TableCell className="tabular">{t.gigiFdi || "—"}</TableCell>
                    <TableCell>{labelConsent(t.memerlukanConsent)}</TableCell>
                    {!readOnly && (
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Ubah ${label}`}
                          onClick={() => setBuka({ mode: t.masterTindakanId ? "master" : "manual", kunci: t.kunci })}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Hapus ${label}`}
                          onClick={() => hapus(t.kunci)}
                        >
                          <Trash2 />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <DialogTindakan
        key={buka ? `${buka.mode}-${buka.kunci ?? "baru"}` : "tutup"}
        buka={buka}
        onTutup={() => setBuka(null)}
        master={master}
        awal={awal}
        onSimpan={simpan}
      />
    </section>
  );
}
