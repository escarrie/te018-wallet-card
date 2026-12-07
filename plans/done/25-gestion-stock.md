# 25 — Gestion du stock des produits (quantités)

**Objectif** (demande du 07/12/2026) : suivre la **quantité en stock** de chaque produit. Une vente décrémente le stock, un animateur enregistre un réassort ou corrige après inventaire. **Quantités uniquement** : pas de lots, de fournisseurs, de dates de péremption ni de valorisation du stock.

**Dépendances** : 02 (services transactionnels, `runOperation`), 04 (vente), 08 (catalogue, paramètres), 10 (tablette caisse).

**Maquettes** : aucune nouvelle. On réutilise [Produits](../../design/Produits.dc.html), [ProduitForm](../../design/ProduitForm.dc.html) / [TabProduitForm](../../design/TabProduitForm.dc.html), [ProduitsDesk](../../design/ProduitsDesk.dc.html), [Vente](../../design/Vente.dc.html) et [TabletVente](../../design/TabletVente.dc.html).

## Règles retenues

- **Le suivi est facultatif, produit par produit** : `products.stock_quantity integer` **nullable**. `null` = stock non suivi (comportement actuel, vente illimitée). Contrainte `CHECK (stock_quantity >= 0)`.
- **Journal des mouvements** `stock_movements`, en **ajout seul** comme `transactions` : `id`, `product_id`, `delta` (signé, ≠ 0), `reason` (`sale` · `restock` · `correction` · `merge`), `quantity_after`, `transaction_id` (vente, nullable), `user_id`, `note`, `created_at`. Il explique chaque variation et permet de vérifier le cache `stock_quantity`.
- **Vente** (`sell`) : dans **la même transaction SQL** que le débit de la carte, pour chaque produit suivi, `UPDATE products SET stock_quantity = stock_quantity - $q WHERE id = $id AND stock_quantity >= $q RETURNING stock_quantity`. Aucune ligne → erreur `OUT_OF_STOCK` (avec le nom du produit et la quantité restante) et rien n'est débité. Les produits sont verrouillés **dans l'ordre de leur id** pour éviter les interblocages entre caisses.
- **Idempotence** : le décrément vit dans `runOperation`, donc un rejeu de la même vente ne décrémente pas deux fois.
- **Réassort** (`restock`) : ajoute une quantité > 0. **Inventaire** (`correction`) : on saisit la quantité comptée, le service enregistre l'écart. Activer le suivi sur un produit = un inventaire initial.
- **Désactiver le suivi** remet `stock_quantity` à `null` (les mouvements restent).
- Une **correction de vente** (transaction `adjustment`) ne remet pas le stock automatiquement : on fait un réassort / inventaire si besoin.
- **Alerte stock bas** : paramètre `low_stock_threshold` dans `settings` (défaut 5, 0 = désactivé), jamais codé en dur.

## Points à confirmer

- [ ] **Stock épuisé = vente bloquée** (par défaut) ou simple avertissement avec stock pouvant passer en négatif ? Le blocage garantit des chiffres justes, l'avertissement évite de bloquer le bar sur une erreur de comptage.
- [ ] Seuil d'alerte global (défaut) ou par produit.

## Tâches

### Données
- [x] `src/db/schema.ts` : `products.stockQuantity` (nullable, `CHECK >= 0`), `stockMovementReasonEnum`, table `stockMovements` (index `product_id, created_at`)
- [x] `make db-generate` (`0009_…`), relire le SQL : ajouts seulement
- [x] `low_stock_threshold` dans `src/lib/settings.ts` (défaut + Zod) et le seed

### Services (`src/server/services/stock.ts`)
- [x] `restock(productId, quantity, note?)`, `countStock(productId, counted, note?)`, `setStockTracking(productId, enabled, initial?)` : une transaction SQL chacun, mouvement inséré, `quantity_after` renseigné
- [x] `sell` (`sale.ts`) : décrément atomique des produits suivis, mouvements `sale` liés à la transaction, erreur typée `OUT_OF_STOCK` traduite en français
- [x] `verifyStock()` : recalcule le stock depuis les mouvements et signale les écarts (comme `verifyBalances()`)

### Écrans
- [x] Formulaire produit (mobile et tablette) : interrupteur « Suivre le stock », champ « Quantité en stock » (création) ; en modification, la quantité est en lecture seule avec les boutons « Réassort » et « Inventaire »
- [x] Dialogues « Réassort » (+ quantité, pavé numérique) et « Inventaire » (quantité comptée, écart affiché avant validation)
- [x] Liste des produits (mobile + desk) : quantité restante, pastille « Stock bas » (orange) / « Épuisé » (rouge), filtre « Stock bas »
- [x] Historique des mouvements d'un produit (dans la fiche produit : date, motif, delta, après, animateur)
- [x] Vente de produits (mobile, tablette `TabletVente`) : quantité restante sous le prix si suivie, produit épuisé grisé et non ajoutable, le stepper ne dépasse pas le stock ; message clair si une autre caisse a vendu le dernier entre-temps (`OUT_OF_STOCK`)
- [x] Tableau de bord : encart « Stock bas » (produits sous le seuil, lien vers la liste filtrée)
- [x] Paramètres : champ « Alerte stock bas »

### Tests
- [x] Intégration (vraie base) : vente qui décrémente ; stock insuffisant → rien n'est débité ni décrémenté ; rejeu idempotent ; **concurrence** (deux ventes du dernier article en parallèle : une seule passe) ; produit non suivi inchangé ; réassort, inventaire, `verifyStock`
- [x] E2E : activer le suivi (3 unités), vendre 3, le produit apparaît épuisé à la vente ; réassort ; pastille « Stock bas »
- [x] `make lint && make typecheck && make unittest`

## Critères d'acceptation

- [x] Chaque produit peut avoir un stock suivi ou non ; les produits existants restent non suivis.
- [x] Une vente décrémente le stock dans la même transaction que le débit, sans doublon en cas de rejeu et sans survente entre plusieurs caisses.
- [x] Réassort et inventaire sont tracés dans un journal en ajout seul.
- [x] Stock bas et épuisé sont visibles dans le catalogue, à la vente et au tableau de bord.
- [x] Mobile 390 px, tablette portrait et paysage vérifiés.

## Décisions et écarts (implémentation du 07/12/2026)

- **Points à confirmer** : implémentés avec les valeurs par défaut (stock épuisé = vente bloquée ; seuil d'alerte global `low_stock_threshold`, défaut 5).
- **Migration** `drizzle/0009_product_stock.sql` (renommée) : enum `stock_movement_reason`, table `stock_movements`, `products.stock_quantity` + `CHECK >= 0`. Ajout à la main d'un trigger `stock_movements_append_only` (réutilise `forbid_journal_mutation()` de 0002) : la base refuse tout `UPDATE` / `DELETE` du journal, comme pour `transactions`.
- **Vente** : `reserveStock()` (`services/stock.ts`) fait un `UPDATE … SET stock_quantity = stock_quantity - q WHERE stock_quantity >= q RETURNING` par produit suivi, **trié par id**, avant le débit de la carte ; `recordSaleMovements()` inscrit les mouvements après l'insertion de la transaction. Les produits non suivis ne sont pas verrouillés (pas de contention entre caisses).
- **Message d'erreur** : `OUT_OF_STOCK` porte le nom du produit (« « Coca » est épuisé. », « … il n'en reste que 2 »). `adminAction` renvoie désormais `err.message` (égal au message du code sauf précision métier).
- **Désactiver le suivi** inscrit une correction qui ramène le journal à 0 avant de passer le cache à `null` : `verifyStock()` reste vrai après une réactivation (somme des deltas = stock, ou 0 si non suivi).
- **Suppression d'un produit** : refusée (`PRODUCT_HAS_STOCK_HISTORY`) s'il a des mouvements de stock, même jamais vendu (le journal ne se supprime pas). On le désactive.
- **Stock initial** à la création (`initialStock`, ignoré à la modification : le formulaire « Enregistrer » ne touche jamais au stock). En modification, le bloc `StockPanel` agit tout de suite (réassort, inventaire, historique, activer / désactiver), indépendamment d'« Enregistrer ».
- **Saisie des quantités** : champ `inputMode="numeric"` (clavier numérique du téléphone) plutôt que le pavé numérique de la recharge, plus adapté aux montants.
- **Vente** : « Reste N » sous le prix (N tient compte du panier), tuile grisée « Épuisé », boutons « + » désactivés au plafond. La tablette (`TabletVente`) partage le même écran.
- **Tableau de bord** : bandeau orange « N produits en stock bas » (au-dessus des indicateurs) vers `/products?stock=low`, qui ouvre la liste filtrée sur la nouvelle puce « Stock bas ». Lectures dans `src/server/queries/stock.ts`.
- **Non fait ici** : bouton « Vérifier le stock » dans l'UI — `verifyStock()` existe et est testé ; son regroupement avec « Vérifier les soldes » est une option proposée du mode développeur (plan 27).
- Piège rencontré : le formulaire du dialogue (portail Radix) faisait remonter son `submit` React jusqu'au formulaire produit → `stopPropagation()`. Et la sous-requête de `verifyStock` doit qualifier `"products"."id"` en dur (même piège Drizzle que `listCategoriesWithCounts`).
- Vérifié : `make lint`, `make typecheck`, `make unittest` (343 tests, dont `tests/integration/stock.test.ts` : rupture, rejeu, 6 caisses sur le dernier article, ordre inverse sans interblocage), `make e2e` (267 tests, mobile / tablette / PC).
