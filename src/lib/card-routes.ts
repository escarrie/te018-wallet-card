import type { CardStatus } from "./domain";

/** Écran à ouvrir après la lecture d'une carte, selon son statut. */
export function cardHref(card: { id: string; status: CardStatus }): string {
  if (card.status === "blocked") return `/cards/${card.id}/blocked`;
  return `/cards/${card.id}`;
}

export function unknownCardHref(uid: string): string {
  return `/cards/unknown?uid=${encodeURIComponent(uid)}`;
}
