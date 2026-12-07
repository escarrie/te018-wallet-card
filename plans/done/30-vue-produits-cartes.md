# 30 — Écran Produits : affichage en cartes ou en liste

## Objectif
Afficher les produits de l'écran Produits en grille de cartes, comme sur la caisse, tout en gardant l'affichage en liste actuel. L'animateur passe de l'un à l'autre avec un bouton.

## Dépendances
04 (caisse : grille de produits), 08 (catalogue), 25 (stock), 22 (sections).

## Maquettes liées
`Vente` / `TabletVente` pour la carte produit. `Produits` / `ProduitsDesk` pour l'écran.

## Tâches
- [x] Sélecteur d'affichage « Cartes / Liste » (deux icônes, 44 px), à côté de la recherche (mobile) et dans l'en-tête (PC).
- [x] Vue cartes : vignette, nom, pastilles de section, stock, prix et interrupteur « actif ». Grille de 2 colonnes (390 px), 3 (640 px), 4 (tablette portrait), puis 3 à 5 colonnes à côté du panneau d'édition (PC).
- [x] Un clic sur une carte ouvre la fiche produit (mobile / tablette portrait) ou le panneau d'édition (PC). La carte sélectionnée a une bordure bleue.
- [x] Choix mémorisé sur l'appareil (`localStorage`, clé `products-view`) via le hook `useStoredChoice`.
- [x] E2E : cartes par défaut, bascule en liste, choix conservé après rechargement, ouverture du produit, pas de débordement horizontal.

## Critères d'acceptation
- [x] Les filtres (catégorie, inactifs, stock bas, section, recherche) s'appliquent aux deux vues.
- [x] `make lint`, `make typecheck` et les E2E catalogue / stock / sections / mode développeur passent sur mobile, tablette et PC.

## Décisions et écarts
- Affichage par défaut : **cartes**. L'unité a demandé que la liste ressemble à la caisse.
- La marge et le coût d'achat n'apparaissent que dans la vue liste, pour garder des cartes lisibles.
