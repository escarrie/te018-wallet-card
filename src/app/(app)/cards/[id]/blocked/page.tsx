import { ArrowLeftRight, OctagonAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ScreenLayout } from "@/components/context-panel";
import { ScannerListener } from "@/components/scanner/scanner-listener";
import { formatCardNumber } from "@/components/wood-card";
import { LOST_STEPS } from "@/lib/card-lifecycle";
import { BLOCK_REASON_LABELS } from "@/lib/domain";
import { formatCents } from "@/lib/money";
import { formatUidForDisplay } from "@/lib/uid";
import { requireAdminPage } from "@/server/auth";
import { getBlockInfo, getCardHeader } from "@/server/queries/card-header";

export const metadata = { title: "Carte bloquée" };

const dateTime = new Intl.DateTimeFormat("fr-BE", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Brussels",
});

/** Carte bloquée scannée (maquette CarteBloquee) : alerte, aucune vente possible. */
export default async function BlockedCardPage({ params }: PageProps<"/cards/[id]/blocked">) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [card, block] = await Promise.all([getCardHeader(id), getBlockInfo(id)]);
  if (!card || !block) notFound();
  if (card.status !== "blocked") redirect(`/cards/${id}`);
  const reason = block.reason ? BLOCK_REASON_LABELS[block.reason] : "—";
  const when = block.blockedAt ? dateTime.format(block.blockedAt).replace(" ", " à ").replace(",", "") : "—";
  const canReplace = card.balanceCents >= 0 && card.firstName !== null;

  return (
    <ScreenLayout
      context={{
        kicker: "Carte perdue",
        title: "Carte bloquée",
        steps: LOST_STEPS,
        current: 2,
        card: {
          number: card.number,
          name: card.fullName,
          balance: formatCents(card.balanceCents),
          status: `Bloquée · ${reason.toLowerCase()}`,
        },
        note: "Ne rendez pas la carte au jeune. Le solde peut être transféré gratuitement sur une nouvelle carte.",
        tone: "danger",
      }}
    >
      <ScannerListener />
      <main
        className="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-4 px-5 pt-6 pb-6 md:max-w-[680px] md:px-8"
        data-testid="blocked-card"
      >
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-3xl bg-danger px-5 py-7 text-center text-white"
        >
          <span className="flex size-16 items-center justify-center rounded-full bg-white/15">
            <OctagonAlert className="size-9" aria-hidden />
          </span>
          <h1 className="text-[28px] font-extrabold">Carte bloquée</h1>
          <p className="text-base leading-normal text-white/90">
            Aucune vente n&apos;est possible.
            <br />
            Ne rendez pas la carte au jeune.
          </p>
        </div>
        <section className="flex flex-col gap-1 rounded-[20px] border border-border bg-surface p-4 text-[15px]">
          <div className="flex items-center gap-3.5 pb-2.5">
            <span className="flex h-[42px] w-16 shrink-0 items-center justify-center rounded-[9px] border-2 border-wood-border bg-wood text-[15px] font-extrabold text-wood-ink">
              {formatCardNumber(card.number)}
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-bold">{card.holder}</span>
              <span className="font-mono text-xs text-muted-foreground">UID {formatUidForDisplay(card.uid)}</span>
            </div>
          </div>
          <div className="flex justify-between gap-3 border-t border-[#EEF0F4] py-2.5">
            <span className="text-muted-foreground">Motif</span>
            <span className="text-right font-semibold">
              {reason}
              {block.note ? ` · ${block.note}` : ""}
            </span>
          </div>
          <div className="flex justify-between gap-3 border-t border-[#EEF0F4] py-2.5">
            <span className="text-muted-foreground">Bloquée le</span>
            <span className="font-semibold">
              {when}
              {block.by ? ` · ${block.by}` : ""}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
            <span className="font-semibold">Solde récupérable</span>
            <span
              className="text-[26px] font-extrabold text-primary-strong tabular-nums"
              data-testid="recoverable-balance"
            >
              {formatCents(card.balanceCents)}
            </span>
          </div>
        </section>
        <div className="mt-auto flex flex-col gap-2.5">
          {canReplace && (
            <Link
              href={`/cards/${id}/replace`}
              className="flex h-[58px] items-center justify-center gap-2 rounded-xl bg-primary text-[17px] font-bold text-white"
            >
              <ArrowLeftRight className="size-5" aria-hidden />
              Nouvelle carte + transfert
            </Link>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href={`/cards/${id}?fiche=1`}
              className="flex h-[52px] items-center justify-center rounded-2xl border border-border bg-surface text-[15px] font-semibold"
            >
              Voir la fiche
            </Link>
            <Link
              href="/"
              className="flex h-[52px] items-center justify-center rounded-2xl border border-border bg-surface text-[15px] font-semibold"
            >
              Fermer
            </Link>
          </div>
        </div>
      </main>
    </ScreenLayout>
  );
}
