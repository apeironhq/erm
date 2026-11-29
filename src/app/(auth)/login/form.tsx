"use client";

import { useActionState } from "react";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ActionState } from "@/lib/action-state";
import { aksiMasuk } from "../actions";

export function FormMasuk() {
  const [state, action, pending] = useActionState<ActionState, FormData>(aksiMasuk, {});
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error && <Alert tone="danger" title={state.error} />}
      <Field id="username" label="Username" error={state.fieldErrors?.username}>
        {(a) => (
          <Input
            {...a}
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={state.data?.username}
            autoFocus
            required
          />
        )}
      </Field>
      <Field id="password" label="Kata sandi" error={state.fieldErrors?.password}>
        {(a) => <PasswordInput {...a} name="password" autoComplete="current-password" required />}
      </Field>
      <Button type="submit" variant="primary" size="lg" pill loading={pending} className="mt-2 w-full">
        Masuk
      </Button>
    </form>
  );
}
