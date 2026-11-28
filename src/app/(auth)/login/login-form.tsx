"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage, PasswordField, SubmitButton, TextField } from "@/components/auth/form-field";
import { initialFormState } from "@/lib/action-state";
import { loginAction } from "../actions";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = useActionState(loginAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4 lg:gap-[18px]" noValidate>
      <div className="hidden flex-col gap-1.5 lg:flex">
        <h2 className="text-[28px] font-extrabold">Connexion</h2>
        <span className="text-[15px] text-muted-foreground">Réservé aux animateurs de l&apos;unité.</span>
      </div>
      {notice && !state.error && <FormMessage tone="success">{notice}</FormMessage>}
      {state.error && <FormMessage>{state.error}</FormMessage>}
      <input type="hidden" name="next" value={next ?? ""} />
      <TextField
        label="Identifiant"
        name="identifier"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="admin ou adresse email"
        defaultValue={state.values?.identifier}
        required
      />
      <PasswordField label="Mot de passe" name="password" autoComplete="current-password" required />
      <SubmitButton pending={pending} pendingLabel="Connexion…">
        Se connecter
      </SubmitButton>
      <Link
        href="/forgot-password"
        className="self-center p-2.5 text-sm font-semibold text-label hover:text-primary-strong"
      >
        Mot de passe oublié ?
      </Link>
    </form>
  );
}
