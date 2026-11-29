# 09 — Tableau de bord, historique global & péremption

**Objectif** : le pilotage financier de l'unité, l'historique filtrable avec export CSV, et le job quotidien de péremption avec alertes.

**Dépendances** : 02, 04 (et 07 pour le filtre activité).

## Maquettes liées

| Écran | Mobile | Tablette / desktop |
|---|---|---|
| Tableau de bord | [Dashboard](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Dashboard) — [`design/Dashboard.dc.html`](../../design/Dashboard.dc.html) | [DashboardDesk](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-DashboardDesk) — [`design/DashboardDesk.dc.html`](../../design/DashboardDesk.dc.html) |
| Historique | [Historique](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Historique) — [`design/Historique.dc.html`](../../design/Historique.dc.html) | [HistoriqueDesk](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-HistoriqueDesk) — [`design/HistoriqueDesk.dc.html`](../../design/HistoriqueDesk.dc.html) |
| Carte expire bientôt / expirée | [CarteBientot](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteBientot), [CarteExpiree](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteExpiree) | |

## Tableau de bord — indicateurs (requêtes dans `src/server/queries/dashboard.ts`)

Filtres : période (aujourd'hui / plage), activité (toutes / une).

- [x] **Argent en circulation** : `SUM(balance_cents)` des cartes actives + nb cartes
- [x] **Cartes vendues** sur la saison + nb gravées
- [x] **Revenus cartes** = `card_sale` + `engraving` (détail)
- [x] **CA produits** (somme `sale`), nb ventes
- [x] **Marge produits** = Σ (unit_price − unit_cost) × qty, % du CA
- [x] **Reversé à l'unité** = `balance_to_unit` (départs) + `expiry_to_unit` (péremptions)
- [x] **Argent dormant** : solde des cartes sans transaction depuis > `dormant_months`
- [x] **Expirent bientôt** : liste (numéro, jeune, échéance, solde) des cartes dans la fenêtre d'alerte, lien vers la fiche
- [x] **État des cartes** : actives / bloquées / en stock / rendues / expirées
- [x] **Top produits** (qté, CA) et **ventes par catégorie** (barres + %) — suivre le skill `dataviz` pour les graphiques
- [x] **Transactions suspectes** (compteur + lien historique filtré)
- [x] Mise en page : mobile = pile de tuiles ; desktop = grille avec SideNav

## Historique global

- [x] Liste paginée (curseur) : date, type (badge coloré), carte, détail, activité, montant (colonne « Admin » de la maquette retirée : compte unique ; afficher « automatique » pour les péremptions)
- [x] Filtres : période, activité, type (chips), carte, « Suspectes uniquement » ; filtres dans l'URL (`searchParams`)
- [x] Bandeau d'alerte suspicion (« la carte #018 a été débitée deux fois du même montant en 4 secondes » + lien)
- [x] Export CSV (Route Handler en streaming, respecte les filtres, séparateur `;` et montants `1,50` pour Excel FR, BOM UTF-8)
- [x] Vue mobile en liste groupée par jour ; vue desktop en tableau
- [x] Historique filtré par carte réutilisé depuis la fiche (« Tout voir »)

## Péremption & alertes

- [x] Service `expireCards(now)` : cartes `active` dont la dernière transaction (ou `created_at`) < now − `expiry_months` → ligne `expiry_to_unit` (−solde), solde 0, statut `expired`, `user_id = null` ; idempotent (une exécution par jour max)
- [x] Route `POST /api/cron/daily` protégée par `Authorization: Bearer $CRON_SECRET` ; appelée par `scripts/run-daily-jobs.sh` (même principe que les scripts de pinggame, cf. plan 10) ou par un cron externe ; `make daily-jobs` pour la lancer à la main
- [x] Alertes : cartes entrant dans la fenêtre `expiry_alert_months` → table `alerts` (ou vue calculée) affichée sur le dashboard + badge dans la nav ; email récapitulatif à l'adresse du compte optionnel (V2, réutilise le SMTP du plan 01)
- [x] Commande / route `verifyBalances` exposée dans le dashboard (bouton « Vérifier les soldes » + rapport des écarts)
- [x] Tests : carte à 23 mois (alerte, non expirée), 24 mois (expirée), double exécution du job

## Critères d'acceptation

- Les chiffres du dashboard concordent avec un calcul manuel sur un jeu de données seed.
- L'export CSV s'ouvre correctement dans Excel FR et LibreOffice.
- Le job relancé deux fois le même jour ne crée aucune ligne en double.

## Écarts et décisions prises en cours de route

- **Filtres** dans l'URL (`src/lib/history.ts`, pur et testé) : période `today | 7d | month | season | all` (saison = depuis le 1er septembre, bornes calculées à minuit heure de Bruxelles), activité, type (catégories de `TRANSACTION_CATEGORIES`), recherche `q` (numéro `#042`, prénom / nom / totem, produit, motif), carte, `suspect=1`, curseur `createdAt|id`. Pas de plage de dates libre en V1. Tableau de bord : « Cette saison » par défaut ; historique : « Aujourd'hui » (« Depuis le début » quand on vient d'une fiche).
- **Filtre activité du tableau de bord** : il s'applique à toutes les opérations rattachées à l'activité (ventes, mais aussi ventes de cartes ou recharges faites à cette activité). La circulation, l'argent dormant, l'état des cartes et les échéances restent globaux.
- **Graphiques** en HTML/CSS (skill `dataviz`) : barres empilées avec 2 px d'espace, légende et libellés directs (état des cartes, ventes par catégorie), barres horizontales à une teinte (top produits), colonnes par heure avec la valeur sur le pic seulement (PC). Infobulle `title` sur chaque marque, `role="img"` + `aria-label`. Palette d'état validée par `validate_palette.js` (contrôles OK) ; les catégories suivent la couleur choisie pour la catégorie.
- **Alertes de péremption** : vue calculée (`expiringCards` / `expiringCount`), pas de table `alerts`. Badge sur « Tableau de bord » dans la SideNav. L'email récapitulatif reste en V2.
- **Cron** : la cible `make daily-jobs` existait déjà (appel interne au conteneur) ; ajout de `scripts/run-daily-jobs.sh` pour un cron sur l'hôte (lit `CRON_SECRET` dans `.env`). La route `POST /api/cron/daily` compare le secret à temps constant et renvoie `{ expired, expiredBalanceCents, expiringSoon }`. Idempotence : `expireCards` ne retraite jamais une carte expirée (test de double exécution).
- **Export CSV** : `GET /api/history/export` en streaming, avec les mêmes filtres que l'écran, BOM UTF-8, `;`, montants `1,50`, neutralisation des formules (`=`, `+`, `@`, `-` non numérique).
- **Historique** : « Suspectes uniquement » est un lien présenté comme une case (fonctionne avant hydratation). Le bandeau de suspicion calcule l'écart en secondes avec la vente précédente. Pagination « Suivant » / « Plus récentes ».
- **Tests** : le journal est protégé par un trigger, même en test. Les tests de péremption et d'argent dormant avancent donc l'horloge (`now` en paramètre) au lieu de reculer les dates.
- Maquettes CarteBientot / CarteExpiree : déjà couvertes par la fiche carte (plan 04).
