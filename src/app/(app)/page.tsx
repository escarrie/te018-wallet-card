import { LiveRefresh } from "@/components/live-refresh";
import { CaisseLayout, CaissePanel } from "@/components/caisse/caisse-panel";
import { ScanHero } from "@/components/caisse/scan-hero";
import { Shortcuts } from "@/components/caisse/shortcuts";
import { HomeHeader } from "@/components/app-header";
import { CardNumberSearch } from "@/components/card-number-search";
import { CurrentActivityPicker } from "@/components/current-activity-picker";
import { Page } from "@/components/page";
import { ScannerListener } from "@/components/scanner/scanner-listener";
import { TransactionRow } from "@/components/transaction-row";
import { formatCardNumber } from "@/components/wood-card";
import { dayKey } from "@/lib/dates";
import { transactionLabel, transactionMeta } from "@/lib/transaction-label";
import { requireAdminPage } from "@/server/auth";
import { getCurrentActivity } from "@/server/current-activity";
import { listTransactions, recentCards } from "@/server/queries/card-detail";

export const metadata = { title: "Caisse" };

/** Accueil caisse (maquettes Main / TabletCaisse). */
export default async function HomePage() {
  const session = await requireAdminPage();
  const [activity, recent, latest] = await Promise.all([
    getCurrentActivity(),
    recentCards(),
    listTransactions({ limit: 12 }),
  ]);
  const today = latest.filter((t) => dayKey(t.createdAt) === dayKey(new Date()));

  return (
    <CaisseLayout panel={<CaissePanel activity={activity} recent={recent} />}>
      <ScannerListener />
      <LiveRefresh />
      {/* Mobile / tablette portrait (maquette Main) */}
      <Page className="lg:hidden">
        <HomeHeader username={session.user.username ?? "admin"} />
        <span data-testid="current-user" className="sr-only">
          Connecté : {session.user.username}
        </span>
        <div className="-mb-1.5">
          <CurrentActivityPicker activity={activity} />
        </div>
        <ScanHero />
        <CardNumberSearch />
        <Shortcuts />
      </Page>
      {/* Tablette paysage / PC : opérations du jour */}
      <section className="hidden flex-1 flex-col gap-4 px-7 py-6 lg:flex">
        <header className="flex flex-col gap-0.5">
          <h1 className="text-[26px] font-extrabold">Caisse de l&apos;unité</h1>
          <span className="text-sm text-muted-foreground">
            Scannez une carte ou saisissez son numéro pour ouvrir sa fiche.
          </span>
        </header>
        <Shortcuts className="lg:grid-cols-6" />
        <div className="flex flex-col overflow-hidden rounded-[20px] border border-border bg-surface">
          <h2 className="border-b border-[#EEF0F4] px-[18px] py-3.5 text-base font-bold">Opérations du jour</h2>
          {today.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Aucune opération aujourd&apos;hui.</p>
          ) : (
            <ul>
              {today.map((t) => (
                <TransactionRow
                  key={t.id}
                  type={t.type}
                  label={`${formatCardNumber(t.cardNumber)} · ${transactionLabel(t)}`}
                  meta={transactionMeta(t)}
                  amountCents={t.amountCents}
                  suspicious={t.suspicious}
                />
              ))}
            </ul>
          )}
        </div>
      </section>
    </CaisseLayout>
  );
}
