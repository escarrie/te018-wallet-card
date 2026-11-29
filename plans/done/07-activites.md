# 07 — Activités (points de vente)

> Fonctionnalité **issue des maquettes**, absente de `project.md` — **validée : à implémenter comme sur le design**.

**Objectif** : chaque activité (bar d'une section, souper, camp, fancy-fair…) est un point de vente avec sa propre liste de produits. L'appareil choisit l'activité où il vend ; les ventes sont rattachées à l'activité pour le suivi.

**Dépendances** : 02 (tables `activities`, `activity_products`), 08 (catalogue produits).

## Maquettes liées

| Écran | Canvas | Fichier |
|---|---|---|
| 10a · Activités | [Activites](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Activites) | [`design/Activites.dc.html`](../../design/Activites.dc.html) |
| 10b · Activité : produits | [ActiviteDetail](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-ActiviteDetail) | [`design/ActiviteDetail.dc.html`](../../design/ActiviteDetail.dc.html) |
| Sélecteur sur l'accueil | [Main](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Main), [TabletCaisse](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabletCaisse) | |
| Filtres activité | [DashboardDesk](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-DashboardDesk), [HistoriqueDesk](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-HistoriqueDesk) | |

## Tâches

- [x] Liste `/activities` : section « Ouvertes » (cartes avec pastille section, nb produits, aperçu des produits en chips, mise en avant de l'activité courante de l'appareil, bouton « Vendre pour cette activité ») et section « Planifiées et terminées » (badge statut)
- [x] Statut dérivé : `Ouverte` si `is_open`, `Planifiée` si date future, `Terminée` sinon
- [x] Formulaire `/activities/[id]` (création via « Créer ») : nom, section (Pionniers, Éclaireurs, Louveteaux, Baladins, Staff d'Unité), date, interrupteur « Ouverte à la vente »
- [x] Sélection des produits : catalogue groupé par catégorie, cases à cocher, compteur « N produits », prix = prix catalogue (pas de prix spécifique en V1)
- [x] Activité courante **par appareil** : cookie `activity_id` (httpOnly) choisi depuis l'accueil (« Changer ») ; si l'activité est fermée → retour au sélecteur
- [x] Vente (plan 04) : produits filtrés par `activity_products` de l'activité courante ; `transactions.activity_id` renseigné
- [x] Une recharge / vente de carte peut aussi porter `activity_id` (traçabilité de la caisse) — à confirmer
- [x] Filtre « Toutes les activités / X » dans dashboard et historique (plan 09)

## Critères d'acceptation

- Deux téléphones sur deux activités différentes voient chacun leurs produits.
- Une activité fermée n'apparaît plus dans le sélecteur ; son historique reste consultable.

## Écarts et décisions prises en cours de route

- **Activité courante par appareil** : cookie httpOnly `activity_id` (1 an) posé par `selectActivityAction` ; `getCurrentActivity()` (`src/server/current-activity.ts`) renvoie null si l'activité est inconnue ou fermée → l'accueil affiche « Choisir l'activité où vous vendez ».
- Sélecteur sur l'accueil : composant `CurrentActivityPicker` (maquette Main), intégré à l'accueil provisoire ; l'écran Main complet arrive au plan 04.
- **Vente** : `sellableProducts(activityId)` (plan 08) filtre déjà par `activity_products` ; le branchement dans l'écran Vente et le renseignement de `transactions.activity_id` se font au **plan 04** (le service `sell` accepte `activityId`).
- **Recharge / vente de carte avec `activity_id`** : retenu (traçabilité de la caisse) ; les services `topup` et `sellCard` acceptent déjà `activityId`, les écrans des plans 04/05 passeront l'activité courante.
- **Filtre activité du dashboard / historique** : livré avec le **plan 09** (les données sont prêtes : `transactions.activity_id`).
- Section facultative (« Unité (toutes) ») ; date unique (`starts_on`) ; pastilles de section : ÉCL bleu, PIO rouge, LOU vert, BAL ambre, STA violet.
- Une activité planifiée / terminée reste ouvrable et modifiable depuis la liste (son historique reste consultable).
- Pas de suppression d'activité (absente des maquettes) : on la ferme à la vente.
