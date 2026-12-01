"use client";

import { useActionState } from "react";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useNotifGalat } from "@/components/ui/toast";
import type { ActionState } from "@/lib/action-state";
import { aksiBukaKunci, aksiKeluarDariKunci } from "../actions";

export function FormBukaKunci() {
  const [state, action, pending] = useActionState<ActionState, FormData>(aksiBukaKunci, {});
  useNotifGalat(state);
  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4" noValidate>
        <Field id="password" label="Kata sandi" error={state.fieldErrors?.password}>
          {(a) => <PasswordInput {...a} name="password" autoComplete="current-password" autoFocus required />}
        </Field>
        <Button type="submit" variant="primary" size="lg" pill loading={pending} className="w-full">
          Buka kunci
        </Button>
      </form>
      <form action={aksiKeluarDariKunci}>
        <Button type="submit" variant="ghost" className="w-full">
          Keluar
        </Button>
      </form>
    </div>
  );
}
