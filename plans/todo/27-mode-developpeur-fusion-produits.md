# 27 — Mode développeur et fusion de produits

**Objectif** (demande du 07/12/2026) : un **mode développeur**, activé par un bouton dans Paramètres, qui fait apparaître des options avancées. La première : la **fusion de produits** (deux produits créés en double, ex. « Coca » et « Coca-Cola », n'en font plus qu'un, ventes comprises).

**Dépendances** : 08 (catalogue, paramètres), 25 (stock : la fusion additionne les stocks), 26 (gains par section : la fusion change l'attribution des ventes du produit fusionné).

**Maquettes** : aucune. Bloc « Avancé » en bas de [Parametres](../../design/Parametres.dc.html) ; action « Fusionner » dans le formulaire produit ([ProduitForm](../../design/ProduitForm.dc.html) / [TabProduitForm](../../design/TabProduitForm.dc.html)).

## Mode développeur

- Paramètre **global** `developer_mode` (booléen, défaut `false`) dans `settings`, et non un réglage local à l'appareil : les options qu'il ouvre sont des actions serveur, qui doivent pouvoir le vérifier.
- Interrupteur « Mode développeur » dans un bloc **« Avancé »** de Paramètres, avec un avertissement (« Options destinées à la maintenance. Certaines actions sont irréversibles. »).
- Quand il est actif : un bandeau discret « Mode développeur » dans l'en-tête / la SideNav, et la liste des options disponibles dans le bloc « Avancé ».
- Garde serveur `requireDeveloperMode()` (erreur typée `DEVELOPER_MODE_REQUIRED`), appelée par chaque Server Action d'une option, **en plus** de `requireAdmin()`.

### Options du mode développeur

| Option | Statut |
|---|---|
| **Fusion de produits** | demandée, livrée par ce plan |
| Accès au catalogue de composants `/dev/ui` (lien, et page masquée hors mode dev) | proposée, à confirmer |
| Identifiants techniques visibles (UUID carte / produit, UID) sur les fiches | proposée, à confirmer |
| Vérification des soldes (`verifyBalances`) et du stock (`verifyStock`) regroupées | proposée, à confirmer |

Toute nouvelle option s'ajoute à ce tableau (et à la liste affichée dans Paramètres).

## Fusion de produits

- On choisit un **produit source** (celui qui disparaît) et un **produit cible** (celui qui reste). Un aperçu montre ce qui va changer : nombre de ventes, stock additionné, activités, sections ; puis confirmation.
- **Le journal n'est pas réécrit** (`transaction_items` est en ajout seul) : on ajoute `products.merged_into_id` (nullable, FK `products.id`). La source reçoit `merged_into_id = cible` et `active = false`. Les noms enregistrés dans les ventes passées restent ceux d'origine dans l'historique.
- Dans la même transaction SQL :
  - `activity_products` : les activités de la source reçoivent la cible (`ON CONFLICT DO NOTHING`), puis les lignes de la source sont supprimées (table de configuration, pas de journal) ;
  - **stock** (plan 25) : si la source est suivie, sa quantité s'ajoute à la cible (mouvements `merge` : −q sur la source, +q sur la cible ; la cible devient suivie si elle ne l'était pas) ;
  - **sections** : on garde celles de la cible (par défaut), ou l'union au choix dans l'aperçu ;
  - **chaînes** : les produits déjà fusionnés dans la source sont redirigés vers la cible (`merged_into_id` toujours à un seul niveau).
- **Rapports** : les queries qui regroupent par produit (meilleures ventes, catégories, gains par section du plan 26) résolvent `coalesce(merged_into_id, product_id)` et utilisent le nom et les sections **de la cible**. Le classement des meilleures ventes regroupe aujourd'hui par `product_name` : il passe au regroupement par produit résolu.
- Les produits fusionnés n'apparaissent plus nulle part (catalogue, vente, formulaire d'activité, filtres), sauf dans l'historique.
- Refusé : source = cible, source ou cible déjà fusionnée, mode développeur inactif.
- **Irréversible** (pas d'annulation) : la confirmation le dit.

## Points à confirmer

- [ ] Mode développeur **global** (par défaut) ou par appareil.
- [ ] Les options proposées du tableau ci-dessus.
- [ ] Sections après fusion : celles de la cible (défaut) ou l'union.

## Tâches

### Données
- [ ] `developer_mode` dans `src/lib/settings.ts` (défaut `false`) et le seed
- [ ] `products.mergedIntoId` (FK, nullable, `CHECK merged_into_id <> id`), index ; `make db-generate`, relire le SQL

### Services
- [ ] `requireDeveloperMode()` (`src/server/services/settings.ts`) + erreur typée traduite
- [ ] `src/server/services/catalog.ts` : `previewProductMerge(sourceId, targetId)` et `mergeProducts(sourceId, targetId, { sections })` (une transaction, verrou des deux produits dans l'ordre de leur id)
- [ ] Queries catalogue / vente / activités : exclure `merged_into_id IS NOT NULL`
- [ ] `src/server/queries/dashboard.ts` (meilleures ventes, catégories) et `sectionEarnings` (plan 26) : produit résolu

### Écrans
- [ ] Paramètres : bloc « Avancé » (interrupteur, avertissement, liste des options actives)
- [ ] Indicateur « Mode développeur » (SideNav et en-tête mobile)
- [ ] Formulaire produit, en mode dev : bouton « Fusionner dans un autre produit… » → choix de la cible (recherche), aperçu, confirmation
- [ ] Historique : la ligne d'une vente d'un produit fusionné garde son nom d'origine (aucun changement attendu, à vérifier)

### Tests
- [ ] Intégration : fusion sans mode dev → refusée ; fusion nominale (activités transférées, stock additionné avec mouvements, source inactive et masquée) ; meilleures ventes regroupées sur la cible ; gains par section avec les sections de la cible ; chaîne A → B puis B → C ; refus source = cible et produit déjà fusionné ; aucune ligne de `transactions` / `transaction_items` modifiée
- [ ] E2E : activer le mode dev, fusionner deux produits depuis le formulaire en mobile et tablette, vérifier le catalogue et le tableau de bord ; désactiver le mode dev → bouton absent
- [ ] `make lint && make typecheck && make unittest`

## Critères d'acceptation

- [ ] Le mode développeur s'active et se désactive depuis Paramètres ; ses options n'existent ni à l'écran ni côté serveur quand il est inactif.
- [ ] Deux produits fusionnés n'en font plus qu'un dans le catalogue, les activités, le stock et les rapports, sans modifier le journal.
- [ ] Mobile 390 px, tablette portrait et paysage vérifiés.
