# Reprise de session — Scout Wallet

> À mettre à jour en fin de chaque session (voir `.claude/CLAUDE.md` › Fin de session).

**Dernière mise à jour** : 2026-11-30

## État actuel

- **Tous les plans sont terminés** : 01 (setup + auth), 00 (design system), 02 (données + services), 03 (scanner), 08 (catalogue + paramètres), 07 (activités), 04 (caisse), 05 (vente de carte), 06 (blocage / transfert / clôture), 09 (tableau de bord / historique / péremption), 10 (PWA / tablette / déploiement), 11 (coût d'achat des cartes), 12 (retrait de l'activité en cours, Paramètres tablette), 13 (le scan ouvre la vente de produits), 14 (liste des cartes), fusionnés dans `main`.
- **Plan en cours** : aucun. Plan 19 (passerelle NFC ACR122U + installateurs) fusionné dans `main`, validé sur Mac ; **version Windows jamais exécutée**. Plans 16 (actualisation en direct, SSE + LISTEN/NOTIFY) et 17 (sections multiples, caution des cartes gravées) livrés et fusionnés dans `main` (POC : suite e2e complète et image de prod non vérifiées pour le 16). À faire ensuite : 15 (utilisateurs) et 18 (sauvegarde / restauration), chacun en attente des « Questions à trancher » de son plan.
- **Scan depuis la fiche** (`fix/scan-depuis-fiche`, fusionné dans `main`) : l'écoute du lecteur est aussi active sur la fiche carte, l'alerte « carte bloquée » et l'écran « Carte vendue » (`ScannerListener`). Pas sur les écrans de saisie (vente, recharge, transfert…).
- **Bouton « Mode caisse » (plein écran + Wake Lock) retiré** (`fix/retirer-plein-ecran`, non commité).
- Derniers résultats : `make diagnostic` OK (unitaires + intégration), `make e2e` OK (mobile, tablette, PC).
- Ordre suivi : 01 → 00 → 02 → 03 → 08 → 07 → 04 → 05 → 06 → 09 → 10 (08 avant 07, 07 avant 04 pour éviter le mock du sélecteur d'activité).
- Branches : une par plan (`feat/NN-…`), fusionnées localement dans `main` (`--no-ff`). Pas de remote configuré.

## Boucle de travail

Pour chaque plan : implémentation → tests Vitest (`make unittest`) + Playwright (`make e2e`, projets mobile 390 / tablette 820 / PC 1280) → diagnostic (`make diagnostic`) → corrections → plan dans `plans/done/`.

## À faire hors code (matériel / comptes)

- Installer la PWA sur une tablette Android en HTTPS et tester un lecteur USB réel (régler `READER_UID_FORMAT`).
- Premier `make build-push-prod TAG=production-1` (identifiants `ESC_REGISTRY_*`), puis secrets GitHub `ESC_REGISTRY_USERNAME/PASSWORD` pour la CI de prod.
- Fournir le logo de l'unité (SVG), puis `scripts/generate-icons.mjs logo.svg`.
- Email récapitulatif des cartes qui expirent : prévu en V2 (non implémenté).

## En attente de validation

- **Schéma de base de données** (checkpoint du plan 02 non tenu, implémenté tel que proposé — voir les écarts en fin de `plans/done/02-modele-donnees-services.md`).
- Registry de prod par défaut : `registry.escarrie.eu/scout-wallet`.

## Points d'attention

- Drizzle : dans une requête mono-table, `${table.col}` est rendu sans le nom de la table → qualifier en dur dans les sous-requêtes (`"cards"."id"`).
- `crypto.randomUUID()` indisponible en HTTP (réseau local) : utiliser `uuidv4()` (`src/lib/uuid.ts`).
- Journal `transactions` protégé par un trigger, même en test : pour simuler le temps, passer `now` aux services et requêtes (`expireCards(now)`, `getDashboard(f, now)`).
- Pages Next.js : n'exporter que le composant et les métadonnées (constantes et fonctions dans `src/lib`).
- Contrôles liés à l'URL avant hydratation : préférer des liens (`role="checkbox"`, chips) aux inputs contrôlés.
- Tests e2e : client Postgres partagé (`tests/e2e/db.ts`), ne jamais appeler `sql.end()` dans une spec ; Prettier convertit `\u00a0` en vraie espace insécable dans les specs.

- Décision 9 : tous les écrans responsive mobile + tablette/PC ; les maquettes `Tab*` du canvas font foi (ContextPanel 380 px + écran 680 px dès 1024 px).
- Conteneurs `sw-*`, Postgres sur le port 5433 (conflits avec d'autres projets locaux).
- Chromium force HTTPS sur l'hôte `app` (TLD `.app`) : utiliser `sw-app` / `app-e2e` dans les tests.
- Logo de l'unité à fournir (placeholder « TE018 »).
- Web NFC : Chrome Android + HTTPS uniquement ; iPad/PC → lecteur USB HID.
