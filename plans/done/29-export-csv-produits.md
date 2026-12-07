# 29 — Export CSV : une ligne par produit vendu

## Objectif
Rendre l'export CSV de l'historique exploitable dans un tableur : détail des produits vendus, quantité, montant par produit et stock restant.

## Dépendances
09 (historique, export CSV), 25 (stock).

## Maquettes liées
Aucune (format de fichier).

## Tâches
- [x] Colonnes, dans l'ordre : Date · Heure · Activité · Type · Carte · Détenteur · Produit · Quantité · Détail · Montant produit (EUR) · Montant total (EUR) · Solde carte après (EUR) · Stock après.
- [x] Vente : une ligne par produit (`transaction_items`, nom et prix figés au moment de la vente). Autres opérations (recharge, transfert, gravure…) : une ligne, colonnes produit vides.
- [x] « Détail » : `2 × 1,50 €` pour un produit ; libellé de l'opération sinon (« Recharge (espèces) », « Transfert vers #012 »…).
- [x] « Montant total » et « Solde carte après » sur la première ligne de la vente seulement, pour qu'une somme de colonne reste juste.
- [x] Montants signés comme l'effet sur le solde (vente négative) : la somme des « Montant produit » d'une vente = son « Montant total ».
- [x] « Stock après » : `stock_movements.quantity_after` du mouvement de la vente ; vide si le produit n'était pas suivi.
- [x] Fonction pure `exportRows` (`src/lib/history-export.ts`) testée ; `iterateHistoryExport` remplace `iterateHistory`.

## Critères d'acceptation
- [x] Les filtres de l'écran (période, activité, type, carte, recherche) s'appliquent toujours.
- [x] Tests unitaires, intégration (vente avec un produit suivi et un non suivi) et E2E (en-tête, 13 colonnes) verts.

## Décisions et écarts
- « Type » reprend la catégorie de l'historique (Vente, Recharge, Transfert, Gravure…) : les opérations autres que vente / recharge restent dans l'export.
- Colonnes « Utilisateur » et « Suspecte » retirées (non demandées).

## Points à confirmer
- [ ] « Montant produit » = quantité × prix unitaire (et non le prix unitaire seul, visible dans « Détail »).
- [ ] Garder les autres types d'opération dans l'export, ou seulement ventes et recharges.
