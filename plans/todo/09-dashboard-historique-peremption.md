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

- [ ] **Argent en circulation** : `SUM(balance_cents)` des cartes actives + nb cartes
- [ ] **Cartes vendues** sur la saison + nb gravées
- [ ] **Revenus cartes** = `card_sale` + `engraving` (détail)
- [ ] **CA produits** (somme `sale`), nb ventes
- [ ] **Marge produits** = Σ (unit_price − unit_cost) × qty, % du CA
- [ ] **Reversé à l'unité** = `balance_to_unit` (départs) + `expiry_to_unit` (péremptions)
- [ ] **Argent dormant** : solde des cartes sans transaction depuis > `dormant_months`
- [ ] **Expirent bientôt** : liste (numéro, jeune, échéance, solde) des cartes dans la fenêtre d'alerte, lien vers la fiche
- [ ] **État des cartes** : actives / bloquées / en stock / rendues / expirées
- [ ] **Top produits** (qté, CA) et **ventes par catégorie** (barres + %) — suivre le skill `dataviz` pour les graphiques
- [ ] **Transactions suspectes** (compteur + lien historique filtré)
- [ ] Mise en page : mobile = pile de tuiles ; desktop = grille avec SideNav

## Historique global

- [ ] Liste paginée (curseur) : date, type (badge coloré), carte, détail, activité, montant (colonne « Admin » de la maquette retirée : compte unique ; afficher « automatique » pour les péremptions)
- [ ] Filtres : période, activité, type (chips), carte, « Suspectes uniquement » ; filtres dans l'URL (`searchParams`)
- [ ] Bandeau d'alerte suspicion (« la carte #018 a été débitée deux fois du même montant en 4 secondes » + lien)
- [ ] Export CSV (Route Handler en streaming, respecte les filtres, séparateur `;` et montants `1,50` pour Excel FR, BOM UTF-8)
- [ ] Vue mobile en liste groupée par jour ; vue desktop en tableau
- [ ] Historique filtré par carte réutilisé depuis la fiche (« Tout voir »)

## Péremption & alertes

- [ ] Service `expireCards(now)` : cartes `active` dont la dernière transaction (ou `created_at`) < now − `expiry_months` → ligne `expiry_to_unit` (−solde), solde 0, statut `expired`, `user_id = null` ; idempotent (une exécution par jour max)
- [ ] Route `POST /api/cron/daily` protégée par `Authorization: Bearer $CRON_SECRET` ; appelée par `scripts/run-daily-jobs.sh` (même principe que les scripts de pinggame, cf. plan 10) ou par un cron externe ; `make daily-jobs` pour la lancer à la main
- [ ] Alertes : cartes entrant dans la fenêtre `expiry_alert_months` → table `alerts` (ou vue calculée) affichée sur le dashboard + badge dans la nav ; email récapitulatif à l'adresse du compte optionnel (V2, réutilise le SMTP du plan 01)
- [ ] Commande / route `verifyBalances` exposée dans le dashboard (bouton « Vérifier les soldes » + rapport des écarts)
- [ ] Tests : carte à 23 mois (alerte, non expirée), 24 mois (expirée), double exécution du job

## Critères d'acceptation

- Les chiffres du dashboard concordent avec un calcul manuel sur un jeu de données seed.
- L'export CSV s'ouvre correctement dans Excel FR et LibreOffice.
- Le job relancé deux fois le même jour ne crée aucune ligne en double.
