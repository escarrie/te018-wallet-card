import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { FormMessage } from "@/components/auth/form-field";
import { ResetPasswordForm } from "./reset-form";

export const metadata: Metadata = { title: "Réinitialiser le mot de passe" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token, error } = await searchParams;
  return (
    <AuthShell>
      {typeof token === "string" && token && !error ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="flex flex-col gap-4">
          <FormMessage>Ce lien est invalide ou a expiré.</FormMessage>
          <Link href="/forgot-password" className="self-center p-2.5 text-sm font-semibold text-primary">
            Refaire une demande
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
