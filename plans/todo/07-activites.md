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

- [ ] Liste `/activities` : section « Ouvertes » (cartes avec pastille section, nb produits, aperçu des produits en chips, mise en avant de l'activité courante de l'appareil, bouton « Vendre pour cette activité ») et section « Planifiées et terminées » (badge statut)
- [ ] Statut dérivé : `Ouverte` si `is_open`, `Planifiée` si date future, `Terminée` sinon
- [ ] Formulaire `/activities/[id]` (création via « Créer ») : nom, section (Pionniers, Éclaireurs, Louveteaux, Baladins, Staff d'Unité), date, interrupteur « Ouverte à la vente »
- [ ] Sélection des produits : catalogue groupé par catégorie, cases à cocher, compteur « N produits », prix = prix catalogue (pas de prix spécifique en V1)
- [ ] Activité courante **par appareil** : cookie `activity_id` (httpOnly) choisi depuis l'accueil (« Changer ») ; si l'activité est fermée → retour au sélecteur
- [ ] Vente (plan 04) : produits filtrés par `activity_products` de l'activité courante ; `transactions.activity_id` renseigné
- [ ] Une recharge / vente de carte peut aussi porter `activity_id` (traçabilité de la caisse) — à confirmer
- [ ] Filtre « Toutes les activités / X » dans dashboard et historique (plan 09)

## Critères d'acceptation

- Deux téléphones sur deux activités différentes voient chacun leurs produits.
- Une activité fermée n'apparaît plus dans le sélecteur ; son historique reste consultable.
