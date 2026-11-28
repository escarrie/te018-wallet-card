import { ChevronRight, Nfc, PackageOpen } from "lucide-react";
import { notFound } from "next/navigation";
import { AmountDisplay } from "@/components/amount-display";
import { AppHeader, HomeHeader } from "@/components/app-header";
import { BrandStripe } from "@/components/brand";
import { Money } from "@/components/money";
import { ScreenLayout } from "@/components/context-panel";
import { Page } from "@/components/page";
import { EmptyState, LoadingState, OfflineBanner } from "@/components/states";
import { EngravedBadge, StatusBadge } from "@/components/status-badge";
import { Stepper } from "@/components/stepper";
import { TransactionRow } from "@/components/transaction-row";
import { WoodCard } from "@/components/wood-card";
import { InteractiveShowcase } from "./interactive";

export const metadata = { title: "Design system (dev)" };

function Section({ title, children, full }: { title: string; children: React.ReactNode; full?: boolean }) {
  return (
    <section className={`flex min-w-0 flex-col gap-3 border-t border-border pt-5 ${full ? "" : ""}`}>
      <h2 className="text-sm font-bold tracking-wider text-muted-foreground uppercase">{title}</h2>
      {children}
    </section>
  );
}

/** Catalogue des composants (développement uniquement) pour comparaison avec le canvas. */
export default function DevUiPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <ScreenLayout
      context={{
        kicker: "Vente d'une carte",
        title: "Nouvelle carte #057",
        subtitle: "Carte 3,00 € · gravée 5,00 € · prix réglables dans Paramètres.",
        steps: [
          "Scanner le tag",
          "UID + numéro gravé",
          "Jeune + contact parent",
          "Option gravure",
          "Recharge initiale",
          "Encaissement",
        ],
        current: 4,
        card: { number: 42, name: "Léo Dubois", balance: "13,50 €", status: "Active · Éclaireurs" },
        note: "Le solde ne peut jamais devenir négatif.",
        tone: "warn",
      }}
    >
      <Page>
        <HomeHeader username="admin" />
        <div className="grid grid-cols-1 gap-4">
          <Section title="Fiche carte (maquette Carte)">
            <AppHeader
              title="Fiche carte"
              backHref="/"
              right={
                <span className="rounded-md bg-primary-soft px-3.5 py-3 text-sm font-semibold text-primary-strong">
                  Autre carte
                </span>
              }
            />
            <section className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-[18px]">
              <div className="flex items-center gap-3.5">
                <WoodCard number={42} text="Léo · Renard" />
                <div className="flex flex-1 flex-col gap-1">
                  <span className="text-[38px] leading-none font-extrabold">#042</span>
                  <span className="font-mono text-[11px] font-medium text-muted-foreground">
                    UID 04:A3:5F:2B:7C:91:80
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <StatusBadge status="active" />
                <EngravedBadge text="Léo · Renard" />
              </div>
              <AmountDisplay label="Solde disponible" cents={1350} />
            </section>
          </Section>
          <Section title="Badges de statut">
            <div className="flex flex-wrap gap-2">
              {(["active", "expiring", "blocked", "in_stock", "returned", "expired"] as const).map((s) => (
                <StatusBadge key={s} status={s} />
              ))}
            </div>
          </Section>
          <Section title="Cartes en bois">
            <div className="flex flex-wrap items-end gap-3">
              <WoodCard number={42} size="xs" />
              <WoodCard number={42} text="Léo · Renard" />
              <WoodCard number={57} text="Inès Lambert" size="md" />
              <WoodCard number={7} size="lg" floating />
            </div>
          </Section>
          <Section title="Montants">
            <p className="text-lg">
              <Money cents={128450} /> · <Money cents={-270} /> · <Money cents={1000} signed />
            </p>
          </Section>
          <Section title="Transactions">
            <ul className="overflow-hidden rounded-[20px] border border-border bg-surface">
              <TransactionRow
                type="sale"
                label="Vente · Ice Tea, Gaufre"
                meta="Aujourd'hui 15:42 · Bar Éclaireurs"
                amountCents={-270}
              />
              <TransactionRow type="topup" label="Recharge (espèces)" meta="Aujourd'hui 10:05" amountCents={1000} />
              <TransactionRow
                type="sale"
                label="Vente · #018 · Coca-Cola"
                meta="16:02:14"
                amountCents={-150}
                suspicious
              />
              <TransactionRow type="transfer_in" label="Transfert gratuit #031 → #057" meta="15:10" amountCents={840} />
              <TransactionRow
                type="card_sale"
                label="Vente de carte gravée"
                meta="14/09/2025 · hors solde"
                amountCents={500}
                signed={false}
              />
              <TransactionRow type="card_return_refund" label="Retour · #073" meta="12:30" amountCents={-100} />
              <TransactionRow
                type="balance_to_unit"
                label="Départ · #009 · solde reversé"
                meta="11:40"
                amountCents={-460}
              />
              <TransactionRow type="expiry_to_unit" meta="00:00 · automatique" amountCents={-310} />
            </ul>
          </Section>
          <Section title="Stepper">
            <Stepper title="Vente de la carte #057" step={4} total={6} stepLabel="Option gravure" backHref="/dev/ui" />
          </Section>
          <Section title="Saisie" full>
            <InteractiveShowcase />
          </Section>
          <Section title="Bouton scan">
            <div className="relative flex flex-col items-center gap-3.5 overflow-hidden rounded-[28px] bg-primary-strong px-5 pt-[26px] pb-[22px] text-white">
              <BrandStripe className="absolute inset-x-0 top-0 h-2.5" />
              <div className="relative flex size-[132px] items-center justify-center">
                <span className="absolute inset-0 animate-scan-ring rounded-full border-2 border-[#9DB2EE]" />
                <span className="absolute inset-0 animate-scan-ring rounded-full border-2 border-[#9DB2EE] [animation-delay:1.1s]" />
                <span className="flex size-[104px] items-center justify-center rounded-full bg-primary">
                  <Nfc className="size-12" aria-hidden />
                </span>
              </div>
              <span className="text-[26px] font-extrabold">Scanner une carte</span>
            </div>
          </Section>
          <Section title="États" full>
            <OfflineBanner lastLoadedAt="15:42" />
            <LoadingState message="Chargement de la carte #042…" />
            <EmptyState
              icon={<PackageOpen className="size-12" aria-hidden />}
              title="Aucun produit dans cette activité"
              description="Le Bar Pio n'a encore aucun produit."
              actions={
                <span className="flex h-[60px] items-center justify-center gap-2 rounded-xl bg-primary text-lg font-bold text-white">
                  Choisir les produits <ChevronRight className="size-5" aria-hidden />
                </span>
              }
            />
          </Section>
        </div>
      </Page>
    </ScreenLayout>
  );
}
