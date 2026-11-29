"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { KodePemulihanTampil } from "@/components/auth/kode-pemulihan";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ActionState } from "@/lib/action-state";
import { PASSWORD_MIN } from "@/lib/schemas/auth";
import { aksiPulihkan } from "../actions";

export function Pemulihan() {
  const [state, action, pending] = useActionState<ActionState, FormData>(aksiPulihkan, {});
  const [disimpan, setDisimpan] = useState(false);

  if (state.ok && state.data?.kodeBaru) {
    return (
      <AuthPanel
        title="Kata sandi diperbarui"
        description="Kode pemulihan lama tidak berlaku lagi. Simpan kode baru berikut di tempat aman, terpisah dari komputer ini."
      >
        <KodePemulihanTampil kode={state.data.kodeBaru} />
        <label className="mt-5 flex items-start gap-2.5 text-body">
          <input
            type="checkbox"
            checked={disimpan}
            onChange={(e) => setDisimpan(e.target.checked)}
            className="mt-1 size-4 accent-[var(--primary-fill)]"
          />
          Saya sudah menyimpan kode pemulihan baru di tempat aman.
        </label>
        <Button asChild variant="primary" size="lg" pill className="mt-5 w-full" aria-disabled={!disimpan}>
          <Link
            href="/login"
            onClick={(e) => !disimpan && e.preventDefault()}
            className={disimpan ? "" : "pointer-events-none opacity-55"}
          >
            Lanjut ke halaman masuk
          </Link>
        </Button>
      </AuthPanel>
    );
  }

  return (
    <AuthPanel
      title="Pulihkan akses"
      description="Gunakan kode pemulihan yang disimpan saat setup untuk membuat kata sandi baru."
      footer={
        <Link href="/login" className="text-primary-text underline-offset-4 hover:underline">
          Kembali ke halaman masuk
        </Link>
      }
    >
      <form action={action} className="flex flex-col gap-4" noValidate>
        {state.error && <Alert tone="danger" title={state.error} />}
        <Field id="username" label="Username" error={state.fieldErrors?.username}>
          {(a) => (
            <Input
              {...a}
              name="username"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={state.data?.username}
              autoFocus
            />
          )}
        </Field>
        <Field
          id="kode"
          label="Kode pemulihan"
          hint="24 karakter, tanda hubung boleh diabaikan."
          error={state.fieldErrors?.kode}
        >
          {(a) => (
            <Input {...a} name="kode" autoCapitalize="characters" spellCheck={false} className="font-mono uppercase" />
          )}
        </Field>
        <Field
          id="password"
          label="Kata sandi baru"
          hint={`Minimal ${PASSWORD_MIN} karakter.`}
          error={state.fieldErrors?.password}
        >
          {(a) => <PasswordInput {...a} name="password" autoComplete="new-password" />}
        </Field>
        <Field id="konfirmasi" label="Ulangi kata sandi baru" error={state.fieldErrors?.konfirmasi}>
          {(a) => <PasswordInput {...a} name="konfirmasi" autoComplete="new-password" />}
        </Field>
        <Button type="submit" variant="primary" size="lg" pill loading={pending} className="mt-2 w-full">
          Perbarui kata sandi
        </Button>
      </form>
    </AuthPanel>
  );
}
