"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage, PasswordField, SubmitButton } from "@/components/auth/form-field";
import { initialFormState } from "@/lib/action-state";
import { resetPasswordAction } from "../actions";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <h2 className="text-xl font-extrabold">Nouveau mot de passe</h2>
      {state.error && (
        <FormMessage>
          {state.error}{" "}
          <Link href="/forgot-password" className="underline">
            Nouvelle demande
          </Link>
        </FormMessage>
      )}
      <input type="hidden" name="token" value={token} />
      <PasswordField
        label="Nouveau mot de passe"
        name="password"
        autoComplete="new-password"
        hint="10 caractères minimum"
        error={state.fieldErrors?.password}
        required
      />
      <PasswordField
        label="Confirmation"
        name="confirm"
        autoComplete="new-password"
        error={state.fieldErrors?.confirm}
        required
      />
      <SubmitButton pending={pending} pendingLabel="Enregistrement…">
        Enregistrer et se connecter
      </SubmitButton>
    </form>
  );
}
