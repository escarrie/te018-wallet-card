import { CreditCard, SearchX, X } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScreenLayout } from "@/components/context-panel";
import { IconLink } from "@/components/icon-button";
import { Page } from "@/components/page";
import { cardHref } from "@/lib/card-routes";
import { formatUidForDisplay, isNormalizedUid } from "@/lib/uid";
import { requireAdminPage } from "@/server/auth";
import { findCardByUid } from "@/server/queries/cards";

export const metadata = { title: "Carte inconnue" };

/** Résultat du scan : tag non lié à une carte (maquettes CarteInconnue / TabCarteInconnue). */
export default async function UnknownCardPage({ searchParams }: PageProps<"/cards/unknown">) {
  await requireAdminPage();
  const { uid } = await searchParams;
  const value = typeof uid === "string" && isNormalizedUid(uid) ? uid : null;
  if (value) {
    const card = await findCardByUid(value);
    if (card) redirect(cardHref(card));
  }
  return (
    <ScreenLayout
      context={{ kicker: "État", title: "Carte inconnue", subtitle: "Le tag n'est lié à aucune carte de l'unité." }}
    >
      <Page>
        <header className="flex items-center gap-3">
          <IconLink href="/" label="Fermer">
            <X className="size-[22px]" aria-hidden />
          </IconLink>
          <h1 className="text-xl font-bold">Résultat du scan</h1>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-3 text-center">
          <div className="flex size-28 items-center justify-center rounded-full bg-primary-soft text-primary-strong">
            <SearchX className="size-12" aria-hidden />
          </div>
          <h2 className="text-[26px] font-extrabold">Carte inconnue</h2>
          <p className="text-base leading-normal text-muted-foreground">
            Ce tag NFC n&apos;est lié à aucune carte de l&apos;unité.
          </p>
          {value && (
            <span
              className="rounded-[10px] border border-border bg-surface px-3 py-2 font-mono text-sm font-semibold text-[#3B4456]"
              data-testid="unknown-uid"
            >
              UID {formatUidForDisplay(value)}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-2.5">
          <Link
            href={value ? `/cards/new?uid=${value}` : "/cards/new"}
            className="flex h-[60px] items-center justify-center gap-2.5 rounded-xl bg-primary text-lg font-bold text-white"
          >
            <CreditCard className="size-[22px]" aria-hidden />
            Vendre une carte avec ce tag
          </Link>
          <Link
            href="/scan"
            className="flex h-[52px] items-center justify-center rounded-2xl border border-border bg-surface text-base font-semibold"
          >
            Scanner à nouveau
          </Link>
        </div>
      </Page>
    </ScreenLayout>
  );
}
