import { AppHeader } from "@/components/app-header";
import { ScreenLayout } from "@/components/context-panel";
import { Page } from "@/components/page";
import { isPlaceholderEmail, requireAdminPage } from "@/server/auth";
import { listBridgeDevices } from "@/server/services/card-link";
import { getSettings } from "@/server/services/settings";
import { AccountSection } from "./account-section";
import { AdvancedSection } from "./advanced-section";
import { InstallSection } from "./install-section";
import { NfcBridgeSection } from "./nfc-bridge-section";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const session = await requireAdminPage();
  const [settings, devices] = await Promise.all([getSettings(), listBridgeDevices()]);
  const email = isPlaceholderEmail(session.user.email) ? "" : session.user.email;
  return (
    // Tablette / PC (maquette TabParametres) : panneau de contexte 380 px + colonne de 680 px.
    <ScreenLayout
      context={{
        kicker: "Administration",
        title: "Paramètres",
        subtitle: "Prix des cartes, montant rendu au retour et règles de péremption.",
        note: "Une modification ne s'applique qu'aux ventes et échéances futures.",
        tone: "warn",
      }}
    >
      <Page>
        <AppHeader title="Paramètres" backHref="/" />
        <SettingsForm initial={settings} />
        <InstallSection />
        <NfcBridgeSection devices={devices} />
        <AccountSection username={session.user.username ?? ""} email={email} />
        <AdvancedSection enabled={settings.developer_mode} />
      </Page>
    </ScreenLayout>
  );
}
