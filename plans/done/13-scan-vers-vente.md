# 13 — Le scan ouvre la vente de produits

**Objectif** : après la lecture d'une carte (NFC, lecteur USB ou numéro saisi sur l'écran Scan), ouvrir directement **« Vendre des produits »** au lieu de la fiche/historique. Les produits affichés sont ceux de l'activité en cours de l'appareil ; sans activité, **tout le catalogue actif**. Corriger aussi l'erreur « TypeError: Type error (measure) » vue sur Safari après un scan, en dev.

**Dépendances** : 03 (scanner), 04 (vente de produits), 07 (activités), 12 (retirer l'activité).

## Maquettes liées

- [Vente](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Vente) / [TabletVente](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabletVente) (pas de changement visuel, hors pastille « Tous les produits »).

## Tâches

- [x] `scanHref()` (`src/lib/card-routes.ts`) : carte active → `/cards/:id/sell` ; bloquée → alerte ; en stock / rendue / périmée → fiche
- [x] `resolveCard`, `findCardByNumberAction` (secours de l'écran Scan) et la redirection de `/cards/unknown` utilisent `scanHref()`
- [x] Vente sans activité choisie : tout le catalogue actif (suppression de l'écran « Choisissez l'activité ») ; pastille « Tous les produits » qui mène au choix d'activité
- [x] Contournement dev de `performance.measure` (horodatage négatif → « Type error » sur Safari) dans `src/instrumentation-client.ts`
- [x] Tests unitaires `card-routes` et e2e scanner mis à jour

## Critères d'acceptation

- Scanner une carte active ouvre la vente : produits de l'activité en cours, sinon tous les produits actifs.
- Une carte bloquée ouvre toujours l'alerte ; une carte en stock ou rendue ouvre sa fiche.
- La recherche par numéro de l'accueil / du panneau caisse (`/cards/find`) ouvre toujours la fiche : elle reste l'accès à l'historique.
- Plus d'overlay « Type error » sur Safari après un scan en dev.

## Écarts et décisions prises en cours de route

- Revient sur le plan 12 (« la vente de produits redemande l'activité ») : sans activité, on vend tout le catalogue actif (décision 10 de `plans/README.md`).
- L'erreur Safari vient des « performance tracks » de React en dev (mesure avec un horodatage négatif, cf. vercel/next.js#86060) : Chrome affiche « cannot have a negative time stamp », Safari « Type error ». Le build de prod n'est pas concerné ; le contournement n'est actif qu'en `development` et n'avale que les `TypeError` de `performance.measure`.
