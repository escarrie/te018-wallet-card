import type { CardStatus } from "./domain";

/** Fiche (ou alerte) d'une carte, selon son statut. */
export function cardHref(card: { id: string; status: CardStatus }): string {
  if (card.status === "blocked") return `/cards/${card.id}/blocked`;
  return `/cards/${card.id}`;
}

/**
 * Écran à ouvrir après la lecture d'une carte : une carte active ouvre directement la vente
 * de produits (activité de l'appareil, sinon tout le catalogue actif) ; les autres statuts
 * gardent leur écran (alerte « bloquée », fiche d'une carte en stock / rendue).
 */
export function scanHref(card: { id: string; status: CardStatus }): string {
  if (card.status === "active") return `/cards/${card.id}/sell`;
  return cardHref(card);
}

/** Tag lié à aucune carte : vente d'une carte, UID déjà rempli. */
export function unknownCardHref(uid: string): string {
  return `/cards/new?uid=${encodeURIComponent(uid)}`;
}
