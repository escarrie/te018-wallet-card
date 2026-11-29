# 11 — Coût d'achat des cartes

**Objectif** : pouvoir saisir dans les Paramètres le **coût d'achat d'une carte** (carte en bois vierge + puce NFC), pour suivre la **marge réelle sur la vente des cartes** dans le tableau de bord.

**Dépendances** : 02 (services), 05 (vente de carte), 08 (paramètres), 09 (tableau de bord).

## Maquettes liées

Pas de maquette dédiée : ligne ajoutée à la section « Vente des cartes » de l'écran [Parametres](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Parametres), dans le même style que « Prix de la carte ».

## Tâches

- [x] Paramètre `card_cost_cents` (défaut 0, 0–100 €) dans `src/lib/settings.ts` ; seed idempotent
- [x] Colonne nullable `transactions.cost_cents` (snapshot du coût au moment de la vente, comme `transaction_items.unit_cost_cents`) ; migration sans réécriture de l'historique
- [x] Vente d'une carte neuve (`sellCardTx`, donc aussi le remplacement d'une carte perdue) : `cost_cents = card_cost_cents` sur la ligne `card_sale`
- [x] Revente d'une carte en stock (`reassignCard`) : `cost_cents = 0` (la carte physique a déjà été achetée)
- [x] Paramètres : ligne « Coût d'achat d'une carte » + aperçu « Marge par carte vendue »
- [x] Tableau de bord : coût des cartes et marge cartes dans la tuile « Revenus cartes »
- [x] Tests : snapshot (changer le coût ne modifie pas les ventes passées), revente à coût 0, dashboard, e2e paramètres

## Critères d'acceptation

- Coût 1,20 €, une carte standard vendue 3 € et une carte gravée 5 € → coût des cartes 2,40 €, marge cartes 5,60 €.
- Passer ensuite le coût à 1,50 € ne change pas la marge des cartes déjà vendues.

## Écarts et décisions prises en cours de route

- Le coût est **figé à la vente** dans `transactions.cost_cents`, sur la ligne `card_sale` (migration `0003` : une colonne nullable, aucune ligne existante modifiée). Les ventes antérieures à ce plan ont `cost_cents = null` et comptent pour 0.
- Une carte physique n'est comptée qu'une fois : coût appliqué à la vente d'une carte neuve (remplacement d'une carte perdue compris), **0** pour la revente d'une carte en stock.
- Pas de coût pour la gravure (non demandé) : à ajouter sur le même modèle si besoin (`engraving_cost_cents` sur la ligne `engraving`).
- Tableau de bord : « Marge X € · coût Y € » dans la tuile « Revenus cartes », avec les mêmes filtres de période et d'activité.
- Paramètres : ligne « Coût d'achat d'une carte » sous l'option gravure, avec l'aperçu « Marge par carte vendue » (standard et gravée).
