# 17 — Sections multiples et caution des cartes gravées

**Objectif** :
1. Une carte vendue peut être liée à **plusieurs sections** (fratrie, animateur de plusieurs sections…), dès la vente.
2. Une carte **gravée** est personnelle : on ne la « reprend » pas, donc **la caution n'est jamais rendue**. Son **solde** peut toujours être remboursé (ou reversé à l'unité).

**Dépendances** : 02, 05 (vente de carte), 06 (clôture), 14 (liste des cartes).

## Maquettes liées

- [Creation3](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Creation3) (jeune + contact parent) : les boutons de section deviennent des bascules multiples.
- [Restitution](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Restitution) : texte adapté pour une carte gravée.

## Tâches

- [x] Schéma : `members.section` → `members.sections section[] NOT NULL DEFAULT '{}'` ; migration `0005_member_sections.sql` qui recopie la section existante avant de supprimer l'ancienne colonne
- [x] `formatSections()` / `toggleSection()` (`src/lib/domain.ts`), ordre des sections de l'unité
- [x] Vente de carte (étape 6.3) et modification du jeune : sélection de **une ou plusieurs** sections
- [x] Affichage : fiche carte, en-tête de carte, liste des cartes, recherche de membre, récapitulatif de vente
- [x] `closeCard()` : `card_return_refund` seulement pour une carte **non gravée** rendue ; `closeTotals()` idem
- [x] Formulaire de clôture : pour une carte gravée, « Carte rendue » indique « la caution n'est pas rendue, seul le solde peut être remboursé », pas de ligne « Reprise de la carte »
- [x] Tests : unitaires (`formatSections`, `toggleSection`, `closeTotals` gravée), intégration (clôture gravée rendue, membre à deux sections), e2e (vente avec deux sections)

## Critères d'acceptation

- À la vente, on peut cocher plusieurs sections ; elles s'affichent toutes sur la fiche et dans la liste des cartes.
- Clôturer une carte gravée rendue avec un solde de 13,50 € rend 13,50 € (pas de caution) ; une carte non gravée rend 14,50 €.

## Écarts et décisions prises en cours de route

- Les **activités** gardent une section unique (une activité appartient à une section ou à toute l'unité).
