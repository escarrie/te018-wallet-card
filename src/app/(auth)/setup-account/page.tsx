import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { requireAdminPage } from "@/server/auth";
import { SetupAccountForm } from "./setup-form";

export const metadata: Metadata = { title: "Configuration du compte" };

export default async function SetupAccountPage() {
  const session = await requireAdminPage({ allowPendingSetup: true });
  return (
    <AuthShell>
      <SetupAccountForm currentUsername={session.user.username ?? "admin"} />
    </AuthShell>
  );
}
