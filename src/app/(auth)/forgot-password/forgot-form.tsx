"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/auth/form-field";
import { initialFormState } from "@/lib/action-state";
import { forgotPasswordAction } from "../actions";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <h2 className="text-xl font-extrabold">Mot de passe oublié</h2>
      <p className="text-[15px] text-muted-foreground">
        Saisissez votre identifiant ou l&apos;adresse email du compte : un lien de réinitialisation valable une heure
        vous sera envoyé.
      </p>
      {state.ok && state.message && <FormMessage tone="success">{state.message}</FormMessage>}
      {state.error && <FormMessage>{state.error}</FormMessage>}
      <TextField
        label="Identifiant ou email"
        name="identifier"
        autoComplete="username"
        autoCapitalize="none"
        defaultValue={state.values?.identifier}
        error={state.fieldErrors?.identifier}
        required
      />
      <SubmitButton pending={pending} pendingLabel="Envoi…">
        Envoyer le lien
      </SubmitButton>
      <Link href="/login" className="self-center p-2.5 text-sm font-semibold text-label hover:text-primary-strong">
        Retour à la connexion
      </Link>
    </form>
  );
}
