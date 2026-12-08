# 31 — Affichage téléphone : encoche, barre d'état et barre du bas

## Objectif
Corriger l'affichage de l'app installée sur iPhone : l'en-tête des écrans passait sous l'heure et la batterie, et la barre de navigation du bas paraissait décalée vers le haut.

## Dépendances
10 (PWA), 23 (barre de navigation du bas).

## Maquettes liées
Aucune nouvelle. Toutes les maquettes mobiles.

## Diagnostic
- L'app installée s'affiche sous la barre d'état (`statusBarStyle: black-translucent` + `viewport-fit=cover`), mais aucun écran ne réservait `env(safe-area-inset-top)`. L'en-tête commençait donc sous l'heure (environ 47 pt sur iPhone).
- La barre du bas ajoutait toute la zone de l'indicateur d'accueil (34 pt) sous des onglets collés au bord haut. Le bloc paraissait déséquilibré.
- **Page dézoomée sur l'écran Produits** : le libellé `sr-only` des pastilles de section (« Staff d'Unité »…) est en position absolue sans ancêtre positionné. Il se plaçait donc par rapport à la page, hors de la barre de filtres défilante, et élargissait le document (547 px au lieu de 390). Sur téléphone, la page se dézoomait et la barre du bas s'étirait. Le sélecteur Cartes / Liste (plan 30) poussait aussi le champ de recherche de 22 px hors de l'écran.
- Le panier de la vente (collé en bas), l'écran de scan, l'écran de succès et les notifications (toasts) ne tenaient compte d'aucune zone sûre.

## Tâches
- [x] Variables `--safe-top/bottom/left/right` (relais de `env(safe-area-inset-*)`) dans `globals.css`, plus les utilitaires `top-safe` et `h-screen-safe`.
- [x] `body` : marge haute de la zone sûre, plus un bandeau opaque fixe sous la barre d'état (couleur du fond, bleu sur le scan et la connexion via `data-status-bar="primary"`).
- [x] Conteneurs plein écran : `min-h-dvh` remplacé par `flex-1` (pas de défilement parasite), barres latérales collantes décalées sous l'encoche.
- [x] Barre du bas : onglets de 64 px avec un espacement régulier (12 px sur les côtés, 6 px entre les onglets), coins arrondis comme les cartes. Elle ne garde qu'une partie de la zone de l'indicateur d'accueil (`--bottom-nav-pad` = zone − 14 px, au moins 8 px).
- [x] Panier de la vente, écran de scan, écran de succès, feuille « Plus », toasts et `Page` : la zone sûre s'ajoute au padding.
- [x] Boutons de filtre de section et `SectionBadge` en `relative` (le libellé `sr-only` reste dans la pastille). Le champ de recherche de l'écran Produits peut rétrécir (`min-w-0`).
- [x] E2E `safe-area.spec.ts` (téléphone) : zones sûres d'un iPhone simulées, vérifiées sur 12 écrans (en-tête sous l'encoche, pas de débordement horizontal mesuré par `scrollWidth` contre `clientWidth`, bandeau, barre du bas, contenu non masqué).

## Critères d'acceptation
- [x] Le spec échoue sur l'ancien code et passe sur le nouveau.
- [x] Suite E2E complète (mobile, tablette, PC) verte.

## Points à confirmer
- [ ] Rendu réel sur l'iPhone de l'unité après réinstallation éventuelle de l'app (l'émulation Chromium ne connaît pas les zones sûres).
