# 26 — Gains par section : produits, activités multi-sections et tableau de bord

**Objectif** : trois demandes du 07/12/2026, liées par une même règle de répartition de l'argent.
1. **Lier un produit à une section, ventes antérieures comprises** : la section d'un produit détermine à qui revient l'argent de ses ventes, y compris celles faites avant le lien.
2. **Une activité peut avoir plusieurs sections**, chacune avec un **pourcentage** de ce qui lui est reversé.
3. **Le tableau de bord affiche l'argent gagné par section** ; ce qui n'a pas de section revient à l'**Unité**.

**Dépendances** : 07 (activités), 09 (tableau de bord), 17 (sections), 22 (produits liés aux sections, couleurs, `SectionBadge`).

**Maquettes** : aucune nouvelle. On réutilise [Dashboard](../../design/Dashboard.dc.html) / [DashboardDesk](../../design/DashboardDesk.dc.html), [Activites](../../design/Activites.dc.html) / [ActiviteDetail](../../design/ActiviteDetail.dc.html) et [ProduitForm](../../design/ProduitForm.dc.html).

## Règle de répartition (« Produit › Section › pourcentage »)

Pour chaque ligne de vente (`transaction_items`), montant = `unit_price_cents × quantity`, marge = `(unit_price_cents − unit_cost_cents) × quantity` :

1. **Le produit a une ou plusieurs sections** → la ligne revient à ces sections (parts égales s'il y en a plusieurs).
2. **Sinon, l'activité de la vente a des sections** → la ligne est répartie selon les pourcentages de l'activité ; ce qui n'est pas attribué (total < 100 %) revient à l'Unité.
3. **Sinon** (produit « Unité », vente sans activité ou activité sans section) → **Unité**.

Les autres recettes (vente et gravure de cartes, soldes reversés, péremption) reviennent toujours à l'**Unité**.

- **Calcul à la lecture, pas de snapshot** : la répartition utilise les sections **actuelles** des produits et les pourcentages **actuels** des activités. Lier un produit à une section reclasse donc ses ventes passées (c'est la demande). L'UI le dit au moment d'enregistrer : « Les ventes déjà faites seront aussi attribuées à … ».
- **Aucun impact sur les soldes, le journal ni les prix** : `transactions` et `transaction_items` ne sont pas modifiés. C'est un calcul de rapport.
- **Arrondis** : on agrège d'abord en SQL par (sections du produit, activité), puis on répartit en TypeScript avec une fonction pure `splitCents(amount, weights)` (méthode du plus grand reste) : la somme des parts est toujours égale au total, au centime près.

## Activité multi-sections

- Nouvelle table `activity_sections(activity_id, section, share_bp)` : part en **points de base** (`integer`, 0–10 000 = 0–100 %), clé primaire `(activity_id, section)`, `CHECK share_bp BETWEEN 0 AND 10000`. La somme ≤ 10 000 est vérifiée par le service (Zod) ; le reste va à l'Unité.
- Migration : chaque `activities.section` non nul devient une ligne à 100 %, puis la colonne `activities.section` est supprimée (même migration, après la copie).
- Formulaire d'activité : le choix d'une section devient une sélection multiple (`SectionToggleGroup`). Chaque section choisie a un champ « % » ; à la sélection, les parts sont réparties à parts égales (ex. 50 / 50, 34 / 33 / 33). Une ligne « Unité : reste X % » se met à jour. Total > 100 % → enregistrement refusé avec un message.
- Partout où une activité affichait **une** pastille (`sectionBadge(activity.section)`) : liste, détail, sélecteur d'activité courante, filtre de l'historique et du tableau de bord → `SectionBadges` (plusieurs pastilles).
- Préremplissage des produits (plan 22) : « Ajouter les produits de la section » devient « … des sections » (union des sections de l'activité + produits « Unité »).

## Tableau de bord : « Gains par section »

- Nouvel encart (mobile et desk) : une ligne par section (pastille colorée) + **Unité**, avec **recettes** (ventes de produits attribuées), **marge** et, pour l'Unité, le détail « cartes, gravure, soldes reversés, péremption ». Barres horizontales aux couleurs des sections, montants en `tabular-nums`.
- Il suit les filtres existants (période, activité). Total de l'encart = recettes produits + recettes Unité du tableau de bord (vérifié par un test).
- Fiche activité : petit récapitulatif « Reversé par section » pour cette activité.

## Points à confirmer

- [ ] **Produit lié à plusieurs sections** : parts égales (par défaut) ? Ou restreindre un produit à **une seule** section (le plan 22 en autorisait plusieurs) ?
- [ ] **Pourcentages d'activité modifiés en cours de route** : ils s'appliquent aussi aux ventes passées (par défaut, même logique que les produits) ? Sinon il faut un snapshot par vente.
- [ ] « Gains » = **recettes** et **marge** affichées toutes les deux (par défaut) ; laquelle sert de chiffre principal ? Par défaut : la marge.
- [ ] Une part explicite pour l'Unité dans une activité (« reste » par défaut).

## Tâches

### Données
- [x] `src/db/schema.ts` : table `activitySections`, suppression de `activities.section`
- [x] `make db-generate` (`0010_…`), relire le SQL : création, copie (`INSERT … SELECT id, section, 10000 FROM activities WHERE section IS NOT NULL`), puis `DROP COLUMN`. Restauration d'une ancienne archive : `migrate()` applique la copie
- [x] Mettre à jour `src/lib/activities.ts`, `src/server/queries/activities.ts`, `src/server/current-activity.ts` et tous les usages de `activity.section` (`grep -rn "\.section\b" src`)

### Logique pure (`src/lib/section-split.ts`)
- [x] `splitCents(amount, weights)` (plus grand reste, montants négatifs gérés)
- [x] `attributeLine({ productSections, activityShares })` → parts par section + Unité, selon la règle ci-dessus
- [x] `equalShares(n)` (parts égales en points de base, somme = 10 000)

### Services et queries
- [x] Service activités : Zod `sections: [{ section, shareBp }]` (sections uniques, parts entières, somme ≤ 10 000), écriture dans `activity_sections` dans la même transaction que l'activité
- [x] `src/server/queries/dashboard.ts` : `sectionEarnings(filters)` (agrégat SQL par `products.sections` × `transactions.activity_id`, puis répartition), ajouté au retour de `getDashboard`
- [x] Récapitulatif par activité pour la fiche activité

### Écrans
- [x] Formulaire d'activité : sections multiples + pourcentages + « Unité : reste X % », responsive
- [x] Formulaire produit : aide sous le bloc « Sections » sur l'attribution des ventes, y compris passées
- [x] Tableau de bord : encart « Gains par section » (mobile, tablette, desk)
- [x] Pastilles multiples pour les activités partout où une section s'affichait

### Tests
- [x] Unitaires : `splitCents` (somme exacte, 1 centime sur 3 sections, poids nuls), `attributeLine` (les 3 cas, total < 100 %), `equalShares`, validation Zod des parts (doublon, > 100 %)
- [x] Intégration : migration (activité Pionniers → 100 % Pionniers) ; ventes dans une activité 60 / 40 → gains répartis ; lier ensuite un produit aux Baladins → ses ventes passées passent aux Baladins ; total de l'encart = recettes du tableau de bord
- [x] E2E : créer une activité Louveteaux + Éclaireurs à 50 / 50, vendre, vérifier l'encart du tableau de bord en mobile et tablette
- [x] `make lint && make typecheck && make unittest`

## Critères d'acceptation

- [x] Une activité peut avoir zéro, une ou plusieurs sections avec un pourcentage chacune ; le reste revient à l'Unité.
- [x] Lier un produit à une section lui attribue toutes ses ventes, passées et futures, quelle que soit l'activité.
- [x] Le tableau de bord montre ce que chaque section et l'Unité ont gagné, au centime près, selon la période et l'activité filtrées.
- [x] Les soldes, le journal et les prix ne changent pas.
- [x] Mobile 390 px, tablette portrait et paysage vérifiés.

## Décisions et écarts (implémentation du 07/12/2026)

- **Points à confirmer** : implémentés avec les valeurs par défaut (produit à plusieurs sections = parts égales ; pourcentages et sections appliqués aussi aux ventes passées ; marge en chiffre principal, recettes en détail ; le reste des parts va à l'Unité, pas de part « Unité » explicite).
- **Migration** `drizzle/0010_activity_sections.sql` : création de `activity_sections` (`share_bp` 0–10 000, PK `(activity_id, section)`, cascade), **copie** `INSERT … SELECT id, section, 10000 … WHERE section IS NOT NULL`, puis `DROP COLUMN activities.section`. Vérifiée sur une base jetable (migrations 0000→0009, une activité Pionniers et une sans section, puis 0010 : Pionniers → 100 %, l'autre sans ligne).
- **Logique pure** `src/lib/section-split.ts` : `splitCents` (plus grand reste, égalités au premier, montants négatifs), `equalShares` (3 sections → 33,34 / 33,33 / 33,33 %), `validateShares`, `lineWeights` / `attributeLine` (règle du plan), saisie et affichage des pourcentages (`parsePercentToBp`, `formatShare`).
- **Requête** `sectionEarnings()` (`queries/dashboard.ts`) : agrégat SQL par `(products.sections, transactions.activity_id)` sur les lignes de vente de la période, puis répartition en TypeScript. Recettes et marge sont réparties séparément (chacune exacte au centime). Intégrée à `getDashboard` (`sections.products` + `sections.unitExtras` : cartes, gravure, soldes reversés et péremption, qui reviennent toujours à l'Unité).
- **Formulaire d'activité** : le menu « Section » devient les boutons bascule `SectionToggleGroup`. Choisir ou retirer une section **répartit à nouveau à parts égales** (puis on ajuste à la main) ; ligne « Unité : reste X % » en rouge si le total dépasse 100 %, refus côté client et côté serveur (Zod + `validateShares`). La date passe sur sa propre ligne.
- **Affichage des activités** : `ActivityMark` (carré aux bandes verticales des couleurs des sections, ardoise pour l'Unité) remplace la pastille unique ; libellé `activitySectionsLabel` (« Pionniers », « Louveteaux 60 % · Éclaireurs 40 % », « … · Unité 30 % ») dans les listes ; pastilles multiples dans « Planifiées et terminées ». Le sélecteur d'activité courante et la colonne caisse reçoivent `sections` (parts).
- **Préremplissage des produits** (plan 22) : `sortProductsForSection` accepte une liste de sections (union) ; bouton « Ajouter les produits des sections » au pluriel.
- **Fiche activité** : bloc « Reversé par section » (toutes périodes) au-dessus du formulaire, seulement s'il y a des ventes.
- **Tableau de bord** : encart « Gains par section » pleine largeur après les indicateurs (mobile et desk), une ligne par section ayant vendu + l'Unité toujours affichée, barres aux couleurs des sections.
- Le filtre « Activité » de l'historique et du tableau de bord n'a pas changé (liste des noms) : il n'utilisait pas la section.
- Vérifié : `make lint`, `make typecheck`, `make unittest` (378 tests, dont `tests/unit/section-split.test.ts` et `tests/integration/section-earnings.test.ts` : 60 / 40, reste à l'Unité avec arrondis, reclassement des ventes passées, total = recettes du tableau de bord), `make e2e` (270 tests, mobile / tablette / PC), captures 390 px relues.
