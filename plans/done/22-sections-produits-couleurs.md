# 22 — Produits liés aux sections et couleurs des sections

**Objectif** : deux ajouts demandés le 04/12/2026.
1. On peut **lier un produit à une ou plusieurs sections**. On le voit et on le filtre dans le catalogue, et le formulaire d'activité propose d'abord les produits de la section de l'activité.
2. **Chaque section a sa couleur**, la même partout dans l'application :

| Section | Couleur | Texte | Hex proposé | Contraste avec le blanc |
|---|---|---|---|---|
| Baladins | bleu foncé | blanc | `#0F2259` | 15,1 : 1 |
| Louveteaux | vert foncé | blanc | `#1E6B3A` | 6,5 : 1 |
| Éclaireurs | bleu roi | blanc | `#2647B5` | 7,9 : 1 |
| Pionniers | rouge | blanc | `#C8102E` | 5,9 : 1 |
| Staff d'Unité | *non précisé* : violet par défaut | blanc | `#5B3AA8` | 8,0 : 1 |

Tous les couples respectent le niveau WCAG AA (≥ 4,5 : 1), même pour du petit texte. Le bleu des Baladins est volontairement plus foncé que le bleu primaire de l'app (`#1B3A8F`), pour qu'une pastille Baladins ne se confonde ni avec un bouton ni avec Éclaireurs.

**Dépendances** : 00 (tokens), 07 (activités, `sectionBadge`), 08 (catalogue produits), 17 (sections multiples des membres).

**Maquettes** : aucune nouvelle. On réutilise [Produits](../../design/Produits.dc.html), [ProduitForm](../../design/ProduitForm.dc.html) / [TabProduitForm](../../design/TabProduitForm.dc.html), [ProduitsDesk](../../design/ProduitsDesk.dc.html), [Activites](../../design/Activites.dc.html) et [ActiviteDetail](../../design/ActiviteDetail.dc.html). On ajoute un bloc « Sections » au formulaire produit, avec la même forme que les boutons bascule de la vente d'une carte (étape 6.3).

## Règles retenues

- **Un produit a zéro, une ou plusieurs sections** (`products.sections section[]`, `'{}'` par défaut), sur le même modèle que `members.sections` (plan 17). Sans section, le produit est « **Unité** » : il est commun à toutes les sections.
- **La section d'un produit ne restreint pas la vente.** Ce qu'on peut vendre dépend toujours de l'activité (`activity_products`) ou de tout le catalogue actif (décision 10). La section sert à classer, filtrer et préremplir. Aucun impact sur les soldes, le journal ni les prix.
- **Activité d'une section** : dans le sélecteur de produits du formulaire d'activité, les produits de cette section et les produits « Unité » viennent en premier. Un bouton « Ajouter les produits de la section » les coche tous d'un coup. Les autres produits restent sélectionnables.
- **Couleurs** : pastille pleine (fond = couleur de la section, texte blanc). Elles remplacent les couleurs pastel actuelles de `SECTION_COLORS` (`src/lib/activities.ts`), et ne sont plus tirées de `CATEGORY_COLORS`. Les catégories de produits gardent leurs couleurs pastel. « Unité » (aucune section) reste en ardoise pastel.
- Les couleurs sont **définies une seule fois** : constantes TypeScript `SECTION_COLORS` et variables CSS `--section-<id>` (tokens Tailwind `bg-section-baladins`…), générées depuis la même source.

## Points à confirmer

Implémentés avec les valeurs par défaut, **à confirmer par l'unité** :
- [ ] Couleur du **Staff d'Unité** (non donnée dans la demande) : violet `#5B3AA8` par défaut.
- [ ] Teintes exactes : les hex ci-dessus sont des propositions. Pour les ajuster, on change `SECTION_COLORS` et les variables `--section-*` (le test vérifie qu'elles restent égales et lisibles).
- [ ] Un produit peut-il vraiment avoir **plusieurs** sections, ou une seule ? Par défaut : plusieurs, comme pour les membres.

## Tâches

### Couleurs des sections
- [x] `src/lib/domain.ts` (ou `src/lib/sections.ts`) : `SECTION_COLORS: Record<Section, { bg: string; fg: string }>` avec les valeurs du tableau. On retire l'ancienne définition de `src/lib/activities.ts`, et `sectionBadge` l'importe
- [x] Tokens : `--section-baladins`, `--section-louveteaux`, `--section-eclaireurs`, `--section-pionniers`, `--section-staff` dans le CSS global, exposés à Tailwind. Mettre à jour la section tokens de `plans/done/00-design-system-ui.md` (note « ajouté par le plan 22 »)
- [x] Composant `SectionBadge` (`src/components/section-badge.tsx`) : pastille pleine, variantes `short` (« BAL ») et `label` (« Baladins »), `aria-label` = nom complet. Il sert à tous les écrans ci-dessous
- [x] Test unitaire : chaque section a une couleur, et le contraste avec le blanc est ≥ 4,5 : 1 (calcul de luminance relative dans le test)

### Application des couleurs (partout où une section apparaît)
- [x] Activités : liste (`activities/page.tsx`), formulaire, sélecteur d'activité courante (`current-activity-picker.tsx`)
- [x] Vente d'une carte, étape 6.3 (`card-wizard.tsx`), et modifier le détenteur (`member-form.tsx`) : un bouton bascule **sélectionné** prend la couleur de sa section. Non sélectionné, il reste neutre. `aria-pressed` est conservé
- [x] Fiche carte (`card-detail-view.tsx`) : les sections du jeune s'affichent en pastilles, plus en texte « Éclaireurs, Pionniers »
- [x] Liste des cartes (`src/lib/card-list.ts` et l'écran) et en-têtes d'opération (`card-header.ts`) : pastilles quand la place le permet. Dans les en-têtes compacts, on garde le texte, à juger en 390 px
- [x] Responsive (décision 9) : plusieurs pastilles passent à la ligne sans casser la mise en page, en 390 px et sur tablette

### Données : produit ↔ sections
- [x] `src/db/schema.ts` : `products.sections: sectionEnum("sections").array().notNull().default(sql\`'{}'::section[]\`)`
- [x] `make db-generate` (migration `0008_…`), relire le SQL : seulement un `ADD COLUMN` avec une valeur par défaut. Les produits existants deviennent « Unité »
- [x] Sauvegarde / restauration (plan 18) : vérifier que la nouvelle colonne passe dans l'archive et à la restauration d'une archive plus ancienne (colonne absente → `'{}'`)

### Catalogue (`src/server/services/catalog.ts`, `src/server/queries/`)
- [x] Schéma Zod du produit : `sections: z.array(z.enum(SECTIONS)).default([])`, dédoublonné et trié dans l'ordre de `SECTIONS`
- [x] Création et modification d'un produit : enregistrer `sections`
- [x] Lecture de la liste des produits : renvoyer `sections`, plus un filtre facultatif `section` (produits de la section **ou** « Unité », au choix de l'UI)

### Écrans produits
- [x] Formulaire produit (`product-form.tsx`, mobile et tablette) : bloc « Sections » avec des boutons bascule colorés, aide « Aucune = produit commun à l'unité », placé avant « Vendu dans les activités »
- [x] Liste des produits (`products-manager.tsx`) : pastilles de section sur chaque produit (colonne « Sections » sur desk), et un filtre par section avec les puces « Toutes · Unité · BAL · LOU · ÉCL · PIO · STA »

### Activités
- [x] Formulaire d'activité (`activity-form.tsx`) : si une section est choisie, les produits de la section et les produits « Unité » viennent en premier, puis le bouton « Ajouter les produits de la section ». Changer de section ne décoche rien
- [x] Service `activities.ts` : aucun changement de règle (les `productIds` restent la source de vérité)

### Tests
- [x] Unitaires : `SECTION_COLORS` (couverture et contraste), normalisation des `sections` d'un produit (ordre, doublons, valeur inconnue refusée), tri du sélecteur de produits de l'activité (fonction pure)
- [x] Intégration (`tests/integration/catalog.test.ts`) : création et modification d'un produit avec des sections, filtre par section, produit existant → `[]`
- [x] E2E : créer un produit lié aux Pionniers, le filtrer dans la liste, puis créer une activité Pionniers et utiliser « Ajouter les produits de la section » ; vérifier la couleur d'une pastille (`background-color`) en mobile et tablette
- [x] `make lint && make typecheck && make unittest`

## Critères d'acceptation

- [x] Baladins, Louveteaux, Éclaireurs et Pionniers s'affichent partout avec leur couleur (bleu foncé, vert foncé, bleu roi, rouge) et un texte blanc lisible, de la même façon sur tous les écrans.
- [x] On lie un produit à une ou plusieurs sections, ou à aucune (« Unité »), depuis le formulaire produit en mobile et en tablette.
- [x] La liste des produits affiche les sections de chaque produit et se filtre par section.
- [x] Dans une activité liée à une section, les produits de cette section sont proposés en premier et s'ajoutent en un geste.
- [x] Les produits existants deviennent « Unité » sans perte. La vente, les prix et les soldes ne changent pas.
- [x] Mobile 390 px, tablette portrait et paysage vérifiés.

## Décisions et écarts (implémentation du 04/12/2026)

- **Source unique des couleurs** : `SECTION_COLORS` est défini dans `src/lib/sections.ts` (nouveau fichier, avec `normalizeSections`, le filtre et le tri du sélecteur). `globals.css` reprend les mêmes valeurs dans `--section-<id>` (tokens Tailwind `bg-section-*`). Pas de génération automatique : un test unitaire vérifie que le CSS et le TypeScript restent égaux. Les composants utilisent `var(--section-<id>)`.
- **Composants** : `SectionBadge` / `SectionBadges` (`src/components/section-badge.tsx`) et `SectionToggleGroup` (`src/components/section-toggle-group.tsx`), partagé par la vente d'une carte (6.3), « Modifier le détenteur » et le formulaire produit. En variante `short`, le nom complet est un texte masqué (`sr-only`) plutôt qu'un `aria-label` sur un `span`, qui n'est pas lu de façon fiable.
- **Zod produit** : `sections` est **facultatif** (comme `activityIds`) plutôt que `.default([])`. Absent à la création → `'{}'`, absent à la modification → inchangé. Ça évite qu'un appel qui ne connaît pas le champ efface les sections. Le formulaire envoie toujours le champ (`sectionsSubmitted`).
- **Liste des produits** : le filtre de l'écran est fait côté client (comme les filtres catégorie et inactifs). Une section seule ne garde que ses produits, et « Unité » ne garde que les produits sans section. `listProducts({ section, includeUnit })` offre le même filtre côté serveur (testé en intégration).
- **Desk (ProduitsDesk)** : les pastilles s'affichent **sous le nom du produit**, pas dans une colonne « Sections ». À 1280 px, avec le panneau d'édition, une colonne de plus faisait déborder la table et cachait la colonne « Actif ». En mobile, elles s'affichent sous le nom.
- **Formulaire d'activité** : avec une section, un bloc « Produits <Section> et Unité » (groupé par catégorie) avec le bouton « Ajouter les produits de la section », puis « Autres produits ». Le bouton coche les produits **actifs** de ce bloc et se désactive quand tout est coché. Changer de section ne décoche rien.
- **En-têtes d'opération** (`card-header.ts`) et résultats de recherche de membre du wizard : on garde le texte « Léo · Éclaireurs », trop compact pour des pastilles. Ailleurs (liste et fiche des cartes, activités, sélecteur d'activité courante), on affiche des pastilles.
- **Activités planifiées et terminées** : on ajoute une petite pastille de section à droite de la ligne.
- **Sauvegarde / restauration** : aucun changement de code. L'archive est un `pg_dump` complet (la colonne y passe toute seule). Une archive antérieure est restaurée puis les migrations manquantes sont appliquées (`migrate()` dans `restoreBackup`), donc `0008_product_sections` ajoute la colonne avec `'{}'`.
- **Migration** : `drizzle/0008_product_sections.sql` (renommée depuis le nom généré), un seul `ALTER TABLE … ADD COLUMN … DEFAULT '{}' NOT NULL`.
- Vérifié : `make lint`, `make typecheck`, `make unittest` (289 tests), `make e2e` (252 tests : mobile 390, tablette 820, PC 1280). Captures relues en 390 px et 1280 px (produits, formulaire d'activité, fiche et liste des cartes, activités).
