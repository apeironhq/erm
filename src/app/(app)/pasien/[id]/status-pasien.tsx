"use client";

import { UserCheck, UserX } from "lucide-react";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { aksiUbahStatusPasien } from "../actions";

export function StatusPasien({ id, aktif, nama }: { id: string; aktif: boolean; nama: string }) {
  const [open, setOpen] = React.useState(false);
  const [alasan, setAlasan] = React.useState("");
  const [error, setError] = React.useState<string>();
  const [pending, start] = React.useTransition();

  const kirim = () =>
    start(async () => {
      const r = await aksiUbahStatusPasien(id, !aktif, alasan);
      if (r.ok) {
        setOpen(false);
        setAlasan("");
        toast.success(aktif ? "Pasien dinonaktifkan" : "Pasien diaktifkan kembali");
      } else setError(r.fieldErrors?.alasan ?? r.error);
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setError(undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          {aktif ? <UserX /> : <UserCheck />} {aktif ? "Nonaktifkan" : "Aktifkan kembali"}
        </Button>
      </DialogTrigger>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{aktif ? "Nonaktifkan pasien" : "Aktifkan kembali pasien"}</DialogTitle>
          <DialogDescription>
            {aktif
              ? `${nama} tidak tampil di daftar pasien aktif. Identitas dan seluruh riwayat tetap tersimpan dan dapat dicari dengan filter Nonaktif.`
              : `${nama} akan tampil kembali di daftar pasien aktif.`}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          {error && !aktif && <Alert tone="danger" title={error} />}
          {aktif && (
            <Field id="alasan-nonaktif" label="Alasan" required error={error}>
              {(a) => (
                <Textarea
                  {...a}
                  rows={2}
                  className="min-h-16"
                  value={alasan}
                  onChange={(e) => setAlasan(e.target.value)}
                  placeholder="Contoh: data ganda, pasien pindah domisili"
                  autoFocus
                />
              )}
            </Field>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button type="button" variant={aktif ? "destructive" : "primary"} loading={pending} onClick={kirim}>
            {aktif ? "Nonaktifkan" : "Aktifkan kembali"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
