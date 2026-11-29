"use client";

import { LogOut } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { logoutAction } from "@/app/(auth)/actions";
import { changePasswordAction, updateIdentityAction } from "./actions";

const input =
  "h-12 w-full rounded-md border-[1.5px] border-[#CDD2DB] bg-surface px-3 text-[15px] outline-none focus:border-2 focus:border-primary";

function Field({
  id,
  label,
  error,
  ...props
}: { id: string; label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5 text-sm font-bold">
      {label}
      <input id={id} className={input} aria-invalid={Boolean(error)} {...props} />
      {error && <span className="text-xs font-medium text-danger">{error}</span>}
    </label>
  );
}

/** « Mon compte » (sans maquette) : identifiant, email, mot de passe, déconnexion. */
export function AccountSection({ username, email }: { username: string; email: string }) {
  const [identity, setIdentity] = useState({ username, email });
  const [pwd, setPwd] = useState({ current: "", password: "", confirm: "" });
  const [idErrors, setIdErrors] = useState<Record<string, string>>({});
  const [pwdErrors, setPwdErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  return (
    <section className="flex flex-col gap-2" aria-labelledby="account-title">
      <h2 id="account-title" className="text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">
        Mon compte
      </h2>
      <div className="flex flex-col gap-5 rounded-[18px] border border-border bg-surface p-4">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setIdErrors({});
            start(async () => {
              const res = await updateIdentityAction(identity);
              if (!res.ok) {
                setIdErrors(res.fieldErrors ?? { email: res.error });
                return;
              }
              toast.success("Compte mis à jour");
            });
          }}
        >
          <Field
            id="account-username"
            label="Identifiant"
            autoComplete="username"
            value={identity.username}
            onChange={(e) => setIdentity({ ...identity, username: e.target.value })}
            error={idErrors.username}
          />
          <Field
            id="account-email"
            label="Email (mot de passe oublié)"
            type="email"
            autoComplete="email"
            value={identity.email}
            onChange={(e) => setIdentity({ ...identity, email: e.target.value })}
            error={idErrors.email}
          />
          <button
            type="submit"
            disabled={pending}
            className="h-12 rounded-md border-[1.5px] border-primary font-bold text-primary disabled:opacity-60"
          >
            Enregistrer le compte
          </button>
        </form>

        <form
          className="flex flex-col gap-3 border-t border-[#EEF0F4] pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            setPwdErrors({});
            start(async () => {
              const res = await changePasswordAction(pwd);
              if (!res.ok) {
                setPwdErrors(res.fieldErrors ?? { current: res.error });
                return;
              }
              setPwd({ current: "", password: "", confirm: "" });
              toast.success("Mot de passe modifié");
            });
          }}
        >
          <h3 className="text-[15px] font-bold">Changer le mot de passe</h3>
          <Field
            id="pwd-current"
            label="Mot de passe actuel"
            type="password"
            autoComplete="current-password"
            value={pwd.current}
            onChange={(e) => setPwd({ ...pwd, current: e.target.value })}
            error={pwdErrors.current}
          />
          <Field
            id="pwd-new"
            label="Nouveau mot de passe"
            type="password"
            autoComplete="new-password"
            value={pwd.password}
            onChange={(e) => setPwd({ ...pwd, password: e.target.value })}
            error={pwdErrors.password}
          />
          <Field
            id="pwd-confirm"
            label="Confirmation"
            type="password"
            autoComplete="new-password"
            value={pwd.confirm}
            onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })}
            error={pwdErrors.confirm}
          />
          <button
            type="submit"
            disabled={pending}
            className="h-12 rounded-md border-[1.5px] border-primary font-bold text-primary disabled:opacity-60"
          >
            Changer le mot de passe
          </button>
        </form>

        <form action={logoutAction} className="border-t border-[#EEF0F4] pt-4">
          <button
            type="submit"
            className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-danger-soft font-bold text-danger"
          >
            <LogOut className="size-5" aria-hidden />
            Se déconnecter
          </button>
        </form>
      </div>
    </section>
  );
}
