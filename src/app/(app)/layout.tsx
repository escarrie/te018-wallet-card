import { GlobalOfflineBanner } from "@/components/global-offline-banner";
import { ReaderConfigProvider } from "@/components/scanner/reader-config";
import { ReaderEnterGuard } from "@/components/scanner/reader-enter-guard";
import { SideNav } from "@/components/side-nav";
import { OnlineStatusProvider } from "@/hooks/use-online-status";
import { env } from "@/env";
import { requireAdminPage } from "@/server/auth";
import { expiringCount } from "@/server/queries/dashboard";

/** Layout des écrans connectés : mobile (contenu seul) ; tablette ≥ 768 px et desktop (SideNav : barre d'icônes en portrait, 220 px dès 1024 px). */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminPage();
  const username = session.user.username ?? session.user.name;
  // Badge « Tableau de bord » : cartes qui entrent dans la fenêtre d'alerte de péremption.
  const expiring = await expiringCount();
  return (
    <OnlineStatusProvider>
      <ReaderConfigProvider format={env.READER_UID_FORMAT}>
        <ReaderEnterGuard />
        <div className="flex min-h-dvh">
          <SideNav
            username={username}
            badges={{ "/dashboard": expiring }}
            className="sticky top-0 hidden h-dvh md:flex"
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <GlobalOfflineBanner />
            {children}
          </div>
        </div>
      </ReaderConfigProvider>
    </OnlineStatusProvider>
  );
}
