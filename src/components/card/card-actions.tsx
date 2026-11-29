"use client";

import { Minus, Plus, ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useIsOnline } from "@/hooks/use-online-status";
import { cn } from "@/lib/utils";

/**
 * Actions de la fiche carte (maquette Carte) : uniquement pour une carte active,
 * désactivées hors connexion (maquette HorsConnexion).
 */
export function CardActions({ cardId }: { cardId: string }) {
  const online = useIsOnline();
  const router = useRouter();

  if (!online) {
    return (
      <div
        aria-disabled="true"
        className="flex flex-col gap-2.5 lg:grid lg:grid-cols-6"
        data-testid="card-actions"
        data-offline="true"
      >
        <button
          disabled
          className="h-[62px] rounded-[20px] bg-border text-[19px] font-bold text-[#6B7280] lg:col-span-2 lg:h-16"
        >
          Vendre des produits
        </button>
        <div className="grid grid-cols-2 gap-2.5 lg:col-span-2">
          <button
            disabled
            className="h-[54px] rounded-[18px] border-[1.5px] border-dashed border-[#CDD2DB] bg-background text-base font-bold text-[#6B7280] lg:h-16"
          >
            + Recharger
          </button>
          <button
            disabled
            className="h-[54px] rounded-[18px] border-[1.5px] border-dashed border-[#CDD2DB] bg-background text-base font-bold text-[#6B7280] lg:h-16"
          >
            − Débiter
          </button>
        </div>
        <button
          type="button"
          onClick={() => router.refresh()}
          className="h-[50px] rounded-2xl border-[1.5px] border-primary bg-surface text-[15px] font-bold text-primary lg:col-span-2 lg:h-16"
        >
          Réessayer la connexion
        </button>
      </div>
    );
  }

  const secondary =
    "flex h-[50px] items-center justify-center rounded-2xl bg-muted text-sm font-semibold lg:h-16 lg:text-[15px]";
  return (
    <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-6" data-testid="card-actions">
      <Link
        href={`/cards/${cardId}/sell`}
        className="flex h-[62px] items-center justify-center gap-2.5 rounded-[20px] bg-primary text-[19px] font-bold whitespace-nowrap text-white lg:col-span-2 lg:h-16 lg:text-[17px]"
      >
        <ShoppingBasket className="size-6 shrink-0" aria-hidden />
        Vendre des produits
      </Link>
      <div className="grid grid-cols-2 gap-2.5 lg:contents">
        <Link
          href={`/cards/${cardId}/topup`}
          className="flex h-[54px] items-center justify-center gap-1.5 rounded-[18px] border-[1.5px] border-[#9DB2EE] bg-surface text-base font-bold text-primary-strong lg:h-16"
        >
          <Plus className="size-[18px] shrink-0 lg:hidden" aria-hidden />
          Recharger
        </Link>
        <Link
          href={`/cards/${cardId}/topup?mode=debit`}
          className="flex h-[54px] items-center justify-center gap-1.5 rounded-[18px] border-[1.5px] border-[#CDD2DB] bg-surface text-base font-bold lg:h-16"
        >
          <Minus className="size-[18px] shrink-0 lg:hidden" aria-hidden />
          Débiter
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-2 lg:contents">
        <Link href={`/transfer?from=${cardId}`} className={secondary}>
          Transférer
        </Link>
        {/* PC (maquette TabletCaisse) : « Perdue » et « Clôturer » empilés dans la dernière colonne */}
        <div className="contents lg:flex lg:flex-col lg:gap-1.5">
          <Link
            href={`/cards/${cardId}/block`}
            className={cn(secondary, "text-danger lg:h-auto lg:flex-1 lg:rounded-md lg:text-sm")}
          >
            Perdue
          </Link>
          <Link
            href={`/cards/${cardId}/close`}
            className={cn(secondary, "lg:h-auto lg:flex-1 lg:rounded-md lg:text-sm")}
          >
            Clôturer
          </Link>
        </div>
      </div>
    </div>
  );
}
