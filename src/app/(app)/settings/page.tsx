import { AppHeader } from "@/components/app-header";
import { Page } from "@/components/page";
import { isPlaceholderEmail, requireAdminPage } from "@/server/auth";
import { getSettings } from "@/server/services/settings";
import { AccountSection } from "./account-section";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const session = await requireAdminPage();
  const settings = await getSettings();
  const email = isPlaceholderEmail(session.user.email) ? "" : session.user.email;
  return (
    <Page size="narrow" className="lg:max-w-[720px]">
      <AppHeader title="Paramètres" backHref="/" />
      <SettingsForm initial={settings} />
      <AccountSection username={session.user.username ?? ""} email={email} />
    </Page>
  );
}
