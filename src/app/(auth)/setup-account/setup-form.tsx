"use client";

import { useActionState } from "react";
import { FormMessage, PasswordField, SubmitButton, TextField } from "@/components/auth/form-field";
import { initialFormState } from "@/lib/action-state";
import { setupAccountAction } from "../actions";

export function SetupAccountForm({ currentUsername }: { currentUsername: string }) {
  const [state, action, pending] = useActionState(setupAccountAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <h2 className="text-xl font-extrabold">Sécuriser le compte</h2>
      <p className="text-[15px] text-muted-foreground">
        Première connexion : choisissez un nouveau mot de passe et renseignez l&apos;adresse email qui servira en cas
        d&apos;oubli.
      </p>
      {state.error && <FormMessage>{state.error}</FormMessage>}
      <TextField
        label="Identifiant (facultatif)"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        placeholder={currentUsername}
        defaultValue={state.values?.username}
        hint={`Laissez vide pour garder « ${currentUsername} »`}
        error={state.fieldErrors?.username}
      />
      <TextField
        label="Adresse email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
        required
      />
      <PasswordField
        label="Nouveau mot de passe"
        name="password"
        autoComplete="new-password"
        hint="10 caractères minimum, différent de « admin »"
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
        Enregistrer
      </SubmitButton>
    </form>
  );
}
