# Reprise de session — Scout Wallet

> À mettre à jour en fin de chaque session (voir `.claude/CLAUDE.md` › Fin de session).

**Dernière mise à jour** : 2026-11-28

## État actuel

- **Plans terminés** : 01 (setup + auth), 00 (design system responsive), 02 (modèle de données + services).
- **Plan en cours** : 03 (scanner NFC / USB) — à démarrer.
- Ordre suivi : 01 → 00 → 02 → 03 → 08 → 07 → 04 → 05 → 06 → 09 → 10 (08 avant 07, 07 avant 04 pour éviter le mock du sélecteur d'activité).
- Branches : une par plan (`feat/NN-…`), fusionnées localement dans `main` (`--no-ff`). Pas de remote configuré.

## Boucle de travail

Pour chaque plan : implémentation → tests Vitest (`make unittest`) + Playwright (`make e2e`, projets mobile 390 / tablette 820 / PC 1280) → diagnostic (`make diagnostic`) → corrections → plan dans `plans/done/`.

## En attente de validation

- **Schéma de base de données** (checkpoint du plan 02 non tenu, implémenté tel que proposé — voir les écarts en fin de `plans/done/02-modele-donnees-services.md`).
- Registry de prod par défaut : `registry.escarrie.eu/scout-wallet`.

## Points d'attention

- Décision 9 : tous les écrans responsive mobile + tablette/PC ; les maquettes `Tab*` du canvas font foi (ContextPanel 380 px + écran 680 px dès 1024 px).
- Conteneurs `sw-*`, Postgres sur le port 5433 (conflits avec d'autres projets locaux).
- Chromium force HTTPS sur l'hôte `app` (TLD `.app`) : utiliser `sw-app` / `app-e2e` dans les tests.
- Logo de l'unité à fournir (placeholder « TE018 »).
- Web NFC : Chrome Android + HTTPS uniquement ; iPad/PC → lecteur USB HID.
