# 14 — Liste des cartes

**Objectif** : un onglet **Cartes** (navigation latérale, raccourcis de l'accueil mobile) qui liste toutes les cartes de l'unité, avec recherche, filtres par statut et accès à la fiche.

**Dépendances** : 02 (modèle), 04 (fiche carte), 09 (péremption).

## Maquettes liées

- [Cartes](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Cartes) (16 · Liste des cartes, mobile)
- [TabCartes](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabCartes) (tablette / PC : SideNav + panneau de contexte + colonne de 680 px)
- [SideNav](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-SideNav) (entrée « Cartes » entre Caisse et Activités) et [Main](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Main) (raccourci « Cartes » à la place de « Transfert »)

## Tâches

- [x] Fonctions pures `src/lib/card-list.ts` : filtres, paramètres d'URL, recherche par numéro, libellés (détenteur, méta selon le statut)
- [x] Requête `listCards()` (`src/server/queries/card-list.ts`) : recherche (numéro `#042`, prénom, nom, totem, parent), filtre, compteurs par filtre, total en circulation, limite de 200 lignes
- [x] Page `/cards` : en-tête (« N cartes · X € en circulation », bouton « + Vendre »), recherche, filtres (liens, dans l'URL), lignes cliquables vers la fiche (ou l'alerte d'une carte bloquée), état vide
- [x] Tablette / PC : `ScreenLayout` (panneau « Cartes · Toutes les cartes », note si des cartes expirent bientôt)
- [x] SideNav : entrée « Cartes » ; « Caisse » reste active sur les écrans d'une carte, « Cartes » sur la liste
- [x] Accueil mobile : raccourci « Cartes » à la place de « Transfert » (le transfert reste accessible depuis la fiche)
- [x] Recherche d'URL mutualisée (`src/components/url-search.tsx`, ex-`HistorySearch`)
- [x] Tests unitaires `card-list` et e2e `cards-list` (mobile, tablette, PC)

## Critères d'acceptation

- L'onglet « Cartes » ouvre la liste ; on peut chercher par numéro ou par nom et filtrer par statut, les compteurs suivent la recherche.
- Une ligne ouvre la fiche de la carte (l'alerte si elle est bloquée).
- Solde affiché pour les cartes en circulation (actives, bloquées), « — » sinon.

## Écarts et décisions prises en cours de route

- Filtre **« Remboursement »** de la maquette non repris : il dépend de l'espace famille (demande de remboursement en ligne), hors périmètre.
- « Actives » compte **toutes** les cartes actives, y compris celles qui expirent bientôt (badge « Expire bientôt ») ; le filtre « Expire bientôt » est un sous-ensemble.
- Tri : dernière activité la plus récente d'abord.
