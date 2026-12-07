# 28 — Section « Iama »

## Objectif
Ajouter la section « Iama » à l'unité, au même titre que Baladins, Louveteaux, Éclaireurs, Pionniers et Staff d'Unité.

## Dépendances
17 (sections multiples), 22 (sections des produits, couleurs), 26 (gains par section).

## Maquettes liées
Aucune : la section reprend les composants existants (pastilles, bascules, filtres, encart du tableau de bord).

## Tâches
- [x] `SECTIONS` : valeur `iama`, entre `pionniers` et `staff` (ordre d'affichage) ; libellé « Iama », abréviation « IAM ».
- [x] Migration `0012_section_iama.sql` : `ALTER TYPE section ADD VALUE 'iama' BEFORE 'staff'` (aucune donnée existante modifiée).
- [x] Couleur `SECTION_COLORS.iama` = `#0E6B6B` (sarcelle, texte blanc ≥ 4,5:1) et variables CSS `--section-iama` / `--color-section-iama`.
- [x] Tests unitaires (pastille, ordre de `formatSections`) ; test E2E des pastilles multiples avec les 6 sections.

## Critères d'acceptation
- [x] « Iama » se choisit pour un membre, un produit et une activité (avec un pourcentage), et apparaît dans les filtres de produits et l'encart « gains par section » du tableau de bord.
- [x] Le contraste de la pastille respecte WCAG AA (test existant sur toutes les sections).
- [x] `make lint && make typecheck && make unittest` verts.

## Décisions et écarts
- Couleur choisie (sarcelle) pour rester distincte des cinq autres ; à remplacer si l'unité a une couleur officielle pour l'Iama.

## Points à confirmer
- [ ] Couleur officielle de la section Iama.
- [ ] Position dans l'ordre des sections (actuellement après Pionniers, avant Staff d'Unité).
