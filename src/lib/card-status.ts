import type { CardStatus } from "./domain";

/** Libellé court du statut (panneau de contexte tablette : « Active », « Bloquée »…). */
export const STATUS_LABELS_SHORT: Record<CardStatus, string> = {
  active: "Active",
  blocked: "Bloquée",
  in_stock: "En stock",
  returned: "Rendue",
  expired: "Expirée",
};
