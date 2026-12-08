import { BottomNav } from "@/components/bottom-nav";
import { GlobalOfflineBanner } from "@/components/global-offline-banner";
import { InstallPromptProvider } from "@/components/install-prompt";
import { ReaderConfigProvider } from "@/components/scanner/reader-config";
import { ReaderEnterGuard } from "@/components/scanner/reader-enter-guard";
import { SideNav } from "@/components/side-nav";
import { OnlineStatusProvider } from "@/hooks/use-online-status";
import { env } from "@/env";
import { requireAdminPage } from "@/server/auth";
import { expiringCount } from "@/server/queries/dashboard";
import { getSettings } from "@/server/services/settings";
import Link from "next/link";

/** Layout des écrans connectés : mobile (contenu + barre de navigation du bas, plan 23) ; tablette ≥ 768 px et desktop (SideNav : barre d'icônes en portrait, 220 px dès 1024 px). */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminPage();
  const username = session.user.username ?? session.user.name;
  // Badge « Tableau de bord » : cartes qui entrent dans la fenêtre d'alerte de péremption.
  const [expiring, settings] = await Promise.all([expiringCount(), getSettings()]);
  return (
    <OnlineStatusProvider>
      <InstallPromptProvider>
        <ReaderConfigProvider format={env.READER_UID_FORMAT}>
          <ReaderEnterGuard />
          <div className="flex flex-1">
            <SideNav
              username={username}
              badges={{ "/dashboard": expiring }}
              className="sticky top-safe hidden h-screen-safe md:flex"
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <GlobalOfflineBanner />
              {settings.developer_mode && (
                // Plan 27 : rappel discret que des options de maintenance sont ouvertes.
                <Link
                  href="/settings#advanced-title"
                  data-testid="developer-banner"
                  className="flex h-7 items-center justify-center gap-1.5 bg-warning-soft text-xs font-bold text-warning"
                >
                  Mode développeur actif
                </Link>
              )}
              {children}
              <BottomNav badges={{ "/dashboard": expiring }} />
            </div>
          </div>
        </ReaderConfigProvider>
      </InstallPromptProvider>
    </OnlineStatusProvider>
  );
}
