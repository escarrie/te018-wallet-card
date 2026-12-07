/** Codes d'erreurs métier et messages FR affichés dans l'UI (partagé client/serveur). */
export const DOMAIN_ERROR_MESSAGES = {
  CARD_NOT_FOUND: "Carte introuvable.",
  CARD_NOT_ACTIVE: "Cette carte n'est pas active : aucune opération n'est possible.",
  CARD_NOT_IN_STOCK: "Cette carte n'est pas en stock.",
  INSUFFICIENT_BALANCE: "Solde insuffisant : le solde ne peut pas devenir négatif.",
  DUPLICATE_UID: "Ce tag NFC est déjà enregistré pour une autre carte.",
  DUPLICATE_NUMBER: "Ce numéro gravé est déjà utilisé par une autre carte.",
  INVALID_AMOUNT: "Montant invalide.",
  INVALID_INPUT: "Données invalides.",
  EMPTY_CART: "Le panier est vide.",
  PRODUCT_UNAVAILABLE: "Un produit du panier n'est plus disponible.",
  OUT_OF_STOCK: "Un produit du panier est épuisé.",
  PRODUCT_HAS_STOCK_HISTORY: "Ce produit a un historique de stock : désactivez-le plutôt.",
  DEVELOPER_MODE_REQUIRED: "Cette option n'est disponible qu'en mode développeur (Paramètres › Avancé).",
  MERGE_SAME_PRODUCT: "Choisissez deux produits différents.",
  PRODUCT_MERGED: "Ce produit a déjà été fusionné dans un autre.",
  PRODUCT_HAS_MERGED: "D'autres produits ont été fusionnés dans celui-ci : désactivez-le plutôt.",
  STOCK_NOT_TRACKED: "Le stock de ce produit n'est pas suivi.",
  ACTIVITY_CLOSED: "Cette activité est fermée à la vente.",
  ACTIVITY_NOT_FOUND: "Activité introuvable.",
  SAME_CARD: "La carte source et la carte de destination doivent être différentes.",
  TRANSFER_SOURCE_INVALID: "La carte source doit être active ou bloquée.",
  TRANSFER_DESTINATION_INVALID: "La carte de destination doit être active.",
  MEMBER_NOT_FOUND: "Jeune introuvable.",
  CATEGORY_NOT_FOUND: "Catégorie introuvable.",
  CATEGORY_NOT_EMPTY: "Cette catégorie contient encore des produits : déplacez ou désactivez-les d'abord.",
  PRODUCT_NOT_FOUND: "Produit introuvable.",
  PRODUCT_ALREADY_SOLD: "Ce produit a déjà été vendu : désactivez-le plutôt (son historique est conservé).",
  INVALID_IMAGE: "Image invalide : JPEG, PNG, WebP ou HEIC, 5 Mo maximum.",
  OPERATION_CONFLICT: "Cette opération a déjà été enregistrée avec d'autres données.",
} as const;

export type DomainErrorCode = keyof typeof DOMAIN_ERROR_MESSAGES;

export function domainErrorMessage(code: string): string {
  return (DOMAIN_ERROR_MESSAGES as Record<string, string>)[code] ?? "Une erreur est survenue.";
}
