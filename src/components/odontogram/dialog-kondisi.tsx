"use client";

import { Save } from "lucide-react";
import * as React from "react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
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
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { infoGigi } from "@/lib/model-gigi";
import {
  daftarGigi,
  labelPermukaan,
  PERMUKAAN,
  type Dentisi,
  type KodePermukaan,
  type KodePermukaanTemuan,
} from "@/lib/odontogram";
import type { KondisiGigi } from "@/server/pemeriksaan/odontogram";

export type InputKondisi = { fdi: number; permukaan: KodePermukaanTemuan; kondisiId: number; catatan: string };

export function KepalaDialogGigi({ judul, deskripsi }: { judul: string; deskripsi: string }) {
  return (
    <DialogHeader className="flex-row items-center gap-4">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-fill">
        <LogoMark className="size-6 text-primary-on" />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <DialogTitle className="text-section">{judul}</DialogTitle>
        <DialogDescription>{deskripsi}</DialogDescription>
      </div>
    </DialogHeader>
  );
}

function namaGigi(fdi: number) {
  const i = infoGigi(fdi);
  return `${fdi} — ${i.jenis} rahang ${i.posisi}`;
}

type PropsKondisi = {
  dentisi: Dentisi;
  awal: { fdi: number; permukaan: KodePermukaan | null } | null;
  kamus: KondisiGigi[];
  sibuk: boolean;
  onSimpan: (input: InputKondisi) => Promise<boolean>;
};

export function DialogKondisiGigi({
  open,
  onOpenChange,
  ...props
}: PropsKondisi & { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">{open && <IsiDialogKondisi {...props} />}</DialogContent>
    </Dialog>
  );
}

function IsiDialogKondisi({ dentisi, awal, kamus, sibuk, onSimpan }: PropsKondisi) {
  const [fdi, setFdi] = React.useState<string>(awal ? String(awal.fdi) : "");
  const [permukaan, setPermukaan] = React.useState<KodePermukaanTemuan>(awal?.permukaan ?? "UTUH");
  const [kondisiId, setKondisiId] = React.useState("");
  const [catatan, setCatatan] = React.useState("");
  const cakupan = permukaan === "UTUH" ? "GIGI" : "PERMUKAAN";
  const pilihan = kamus.filter((k) => k.aktif && k.cakupan === cakupan);
  const kondisiValid = pilihan.some((k) => String(k.id) === kondisiId) ? kondisiId : "";
  const angka = Number(fdi);
  const opsiGigi = React.useMemo(
    () => [...daftarGigi(dentisi)].sort((x, y) => x - y).map((g) => ({ value: String(g), label: namaGigi(g) })),
    [dentisi],
  );

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!fdi || !kondisiValid) return;
        await onSimpan({ fdi: angka, permukaan, kondisiId: Number(kondisiValid), catatan });
      }}
      className="flex min-h-0 flex-col"
    >
      <KepalaDialogGigi judul="Input kondisi gigi" deskripsi="Tambahkan kondisi gigi pada odontogram kunjungan ini." />
      <DialogBody className="flex flex-col gap-4">
        <Field id="nomor-gigi" label="Nomor gigi" required>
          {(a) => (
            <Select
              {...a}
              value={fdi || undefined}
              onValueChange={setFdi}
              placeholder="Pilih gigi"
              options={opsiGigi}
            />
          )}
        </Field>
        <Field id="permukaan-gigi" label="Permukaan" required>
          {(a) => (
            <Select
              {...a}
              value={permukaan}
              onValueChange={(v) => setPermukaan(v as KodePermukaanTemuan)}
              options={[
                { value: "UTUH", label: "Seluruh gigi" },
                ...PERMUKAAN.map((p) => ({ value: p, label: fdi ? labelPermukaan(angka, p) : p.replace("_", "/") })),
              ]}
            />
          )}
        </Field>
        {pilihan.length === 0 ? (
          <p className="rounded-field bg-surface-subtle px-4 py-3 text-body text-muted-foreground">
            {!kamus.some((k) => k.aktif)
              ? "Kamus kondisi gigi belum tersedia. Isi di Data Master."
              : `Tidak ada kondisi untuk ${permukaan === "UTUH" ? "seluruh gigi" : "permukaan"} di kamus.`}
          </p>
        ) : (
          <Field id="kondisi-gigi" label="Kondisi" required>
            {(a) => (
              <Select
                {...a}
                value={kondisiValid || undefined}
                onValueChange={setKondisiId}
                placeholder="Pilih kondisi"
                options={pilihan.map((k) => ({ value: String(k.id), label: `${k.singkatan} — ${k.nama}` }))}
              />
            )}
          </Field>
        )}
        <Field id="catatan-temuan" label="Catatan" optional>
          {(a) => (
            <Textarea {...a} rows={3} value={catatan} maxLength={500} onChange={(e) => setCatatan(e.target.value)} />
          )}
        </Field>
        <p className="text-caption text-muted-foreground">
          Status gigi otomatis menjadi “Ada temuan” setelah kondisi disimpan.
        </p>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Batal
          </Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={sibuk} disabled={!fdi || !kondisiValid}>
          <Save /> Simpan
        </Button>
      </DialogFooter>
    </form>
  );
}

type TargetCatatan = { id: string; fdi: number; judul: string; catatan: string };

export function DialogCatatanTemuan({
  target,
  onOpenChange,
  sibuk,
  onSimpan,
}: {
  target: TargetCatatan | null;
  onOpenChange: (o: boolean) => void;
  sibuk: boolean;
  onSimpan: (id: string, catatan: string) => Promise<boolean>;
}) {
  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        {target && <IsiCatatan target={target} sibuk={sibuk} onSimpan={onSimpan} />}
      </DialogContent>
    </Dialog>
  );
}

function IsiCatatan({
  target,
  sibuk,
  onSimpan,
}: {
  target: TargetCatatan;
  sibuk: boolean;
  onSimpan: (id: string, catatan: string) => Promise<boolean>;
}) {
  const [catatan, setCatatan] = React.useState(target.catatan);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        await onSimpan(target.id, catatan);
      }}
      className="flex min-h-0 flex-col"
    >
      <KepalaDialogGigi judul="Ubah catatan temuan" deskripsi={`${target.judul} pada gigi ${target.fdi}`} />
      <DialogBody>
        <Field id="ubah-catatan-temuan" label="Catatan" optional>
          {(a) => (
            <Textarea
              {...a}
              rows={4}
              autoFocus
              value={catatan}
              maxLength={500}
              onChange={(e) => setCatatan(e.target.value)}
            />
          )}
        </Field>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Batal
          </Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={sibuk}>
          <Save /> Simpan
        </Button>
      </DialogFooter>
    </form>
  );
}
