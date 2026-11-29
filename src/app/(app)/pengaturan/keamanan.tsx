"use client";

import * as React from "react";
import { useActionState } from "react";
import { KodePemulihanTampil } from "@/components/auth/kode-pemulihan";
import { PasswordInput } from "@/components/auth/password-input";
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
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import type { ActionState } from "@/lib/action-state";
import { IDLE_PILIHAN, PASSWORD_MIN } from "@/lib/schemas/auth";
import { aksiGantiKodePemulihan, aksiGantiPassword, aksiUbahIdle } from "../actions";

function Subjudul({ children }: { children: React.ReactNode }) {
  return <h3 className="text-panel font-semibold">{children}</h3>;
}

function GantiPassword() {
  const formRef = React.useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await aksiGantiPassword(prev, fd);
    if (r.ok) {
      formRef.current?.reset();
      toast.success("Kata sandi diperbarui");
    }
    return r;
  }, {});
  const fe = state.fieldErrors ?? {};
  return (
    <form ref={formRef} action={action} className="flex max-w-md flex-col gap-4" noValidate>
      <Subjudul>Ganti kata sandi</Subjudul>
      {state.error && <Alert tone="danger" title={state.error} />}
      <Field id="passwordLama" label="Kata sandi saat ini" error={fe.passwordLama}>
        {(a) => <PasswordInput {...a} name="passwordLama" autoComplete="current-password" />}
      </Field>
      <Field
        id="passwordBaru"
        label="Kata sandi baru"
        hint={`Minimal ${PASSWORD_MIN} karakter.`}
        error={fe.passwordBaru}
      >
        {(a) => <PasswordInput {...a} name="passwordBaru" autoComplete="new-password" />}
      </Field>
      <Field id="konfirmasiBaru" label="Ulangi kata sandi baru" error={fe.konfirmasi}>
        {(a) => <PasswordInput {...a} name="konfirmasi" autoComplete="new-password" />}
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Ganti kata sandi
        </Button>
      </div>
    </form>
  );
}

function DurasiIdle({ awal }: { awal: number }) {
  const [nilai, setNilai] = React.useState(String(awal));
  const [pending, start] = React.useTransition();
  return (
    <div className="flex max-w-md flex-col gap-3">
      <Subjudul>Kunci otomatis</Subjudul>
      <Field
        id="idle"
        label="Kunci sesi setelah tidak ada aktivitas"
        hint="Sesi juga terkunci saat Windows dikunci atau masuk mode tidur."
      >
        {(a) => (
          <Select
            {...a}
            value={nilai}
            disabled={pending}
            options={IDLE_PILIHAN.map((m) => ({ value: String(m), label: `${m} menit` }))}
            onValueChange={(v) => {
              const lama = nilai;
              setNilai(v);
              start(async () => {
                const r = await aksiUbahIdle(Number(v));
                if (r.ok) toast.success(`Sesi terkunci otomatis setelah ${v} menit`);
                else {
                  setNilai(lama);
                  toast.error(r.error ?? "Belum dapat disimpan");
                }
              });
            }}
          />
        )}
      </Field>
    </div>
  );
}

function IsiDialogKode({ onSelesai, onKode }: { onSelesai: () => void; onKode: (ada: boolean) => void }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await aksiGantiKodePemulihan(prev, fd);
    if (r.ok) onKode(true);
    return r;
  }, {});
  const [disimpan, setDisimpan] = React.useState(false);
  const kode = state.ok ? state.data?.kode : undefined;
  return (
    <DialogContent size="md" dismissible={!kode}>
      <DialogHeader>
        <DialogTitle>{kode ? "Simpan kode pemulihan baru" : "Buat kode pemulihan baru"}</DialogTitle>
        <DialogDescription>
          {kode
            ? "Kode hanya ditampilkan sekali. Simpan di tempat aman, terpisah dari komputer ini."
            : "Masukkan kata sandi saat ini untuk melanjutkan."}
        </DialogDescription>
      </DialogHeader>
      {kode ? (
        <>
          <DialogBody className="flex flex-col gap-4">
            <KodePemulihanTampil kode={kode} />
            <label className="flex items-start gap-2.5 text-body">
              <input
                type="checkbox"
                checked={disimpan}
                onChange={(e) => setDisimpan(e.target.checked)}
                className="mt-1 size-4 accent-[var(--primary-fill)]"
              />
              Saya sudah menyimpan kode pemulihan baru.
            </label>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="primary" disabled={!disimpan} onClick={onSelesai}>
              Selesai
            </Button>
          </DialogFooter>
        </>
      ) : (
        <form action={action} noValidate>
          <DialogBody className="flex flex-col gap-4">
            {state.error && <Alert tone="danger" title={state.error} />}
            <Field id="passwordKode" label="Kata sandi saat ini" error={state.fieldErrors?.passwordLama}>
              {(a) => <PasswordInput {...a} name="passwordLama" autoComplete="current-password" autoFocus />}
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onSelesai}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={pending}>
              Buat kode baru
            </Button>
          </DialogFooter>
        </form>
      )}
    </DialogContent>
  );
}

function GantiKodePemulihan() {
  const [open, setOpen] = React.useState(false);
  const [versi, setVersi] = React.useState(0);
  const [terkunci, setTerkunci] = React.useState(false);
  return (
    <div className="flex max-w-md flex-col gap-3">
      <Subjudul>Kode pemulihan</Subjudul>
      <p className="text-body text-muted-foreground">
        Buat kode baru jika kode lama hilang atau mungkin diketahui orang lain. Kode lama langsung tidak berlaku.
      </p>
      <div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setVersi((v) => v + 1);
            setTerkunci(false);
            setOpen(true);
          }}
        >
          Buat kode pemulihan baru
        </Button>
      </div>
      <Dialog open={open} onOpenChange={(o) => (!o && terkunci ? undefined : setOpen(o))}>
        {open && (
          <IsiDialogKode
            key={versi}
            onKode={setTerkunci}
            onSelesai={() => {
              setTerkunci(false);
              setOpen(false);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

export function FormKeamanan({ idleMenit }: { idleMenit: number }) {
  return (
    <div className="flex flex-col gap-8">
      <GantiPassword />
      <DurasiIdle awal={idleMenit} />
      <GantiKodePemulihan />
    </div>
  );
}
