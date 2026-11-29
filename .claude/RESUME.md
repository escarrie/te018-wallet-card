# Reprise de session — Scout Wallet

> À mettre à jour en fin de chaque session (voir `.claude/CLAUDE.md` › Fin de session).

**Dernière mise à jour** : 2026-11-29

## État actuel

- **Plans terminés** : 01 (setup + auth), 00 (design system), 02 (données + services), 03 (scanner), 08 (catalogue + paramètres), 07 (activités), 04 (caisse : accueil, fiche, recharge, vente).
- **Plan en cours** : 05 (création / vente de carte).
- Ordre suivi : 01 → 00 → 02 → 03 → 08 → 07 → 04 → 05 → 06 → 09 → 10 (08 avant 07, 07 avant 04 pour éviter le mock du sélecteur d'activité).
- Branches : une par plan (`feat/NN-…`), fusionnées localement dans `main` (`--no-ff`). Pas de remote configuré.

## Boucle de travail

Pour chaque plan : implémentation → tests Vitest (`make unittest`) + Playwright (`make e2e`, projets mobile 390 / tablette 820 / PC 1280) → diagnostic (`make diagnostic`) → corrections → plan dans `plans/done/`.

## En attente de validation

- **Schéma de base de données** (checkpoint du plan 02 non tenu, implémenté tel que proposé — voir les écarts en fin de `plans/done/02-modele-donnees-services.md`).
- Registry de prod par défaut : `registry.escarrie.eu/scout-wallet`.

## Points d'attention

- Drizzle : dans une requête mono-table, `${table.col}` est rendu sans le nom de la table → qualifier en dur dans les sous-requêtes (`"cards"."id"`).
- `crypto.randomUUID()` indisponible en HTTP (réseau local) : utiliser `uuidv4()` (`src/lib/uuid.ts`).
- Tests e2e : client Postgres partagé (`tests/e2e/db.ts`), ne jamais appeler `sql.end()` dans une spec ; Prettier convertit `\u00a0` en vraie espace insécable dans les specs.

- Décision 9 : tous les écrans responsive mobile + tablette/PC ; les maquettes `Tab*` du canvas font foi (ContextPanel 380 px + écran 680 px dès 1024 px).
- Conteneurs `sw-*`, Postgres sur le port 5433 (conflits avec d'autres projets locaux).
- Chromium force HTTPS sur l'hôte `app` (TLD `.app`) : utiliser `sw-app` / `app-e2e` dans les tests.
- Logo de l'unité à fournir (placeholder « TE018 »).
- Web NFC : Chrome Android + HTTPS uniquement ; iPad/PC → lecteur USB HID.
