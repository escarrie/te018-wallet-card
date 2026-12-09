# Reprise de session — Scout Wallet

> À mettre à jour en fin de chaque session (voir `.claude/CLAUDE.md` › Fin de session).

**Dernière mise à jour** : 2026-12-09

## État actuel

- **Tous les plans sont terminés** : 01 (setup + auth), 00 (design system), 02 (données + services), 03 (scanner), 08 (catalogue + paramètres), 07 (activités), 04 (caisse), 05 (vente de carte), 06 (blocage / transfert / clôture), 09 (tableau de bord / historique / péremption), 10 (PWA / tablette / déploiement), 11 (coût d'achat des cartes), 12 (retrait de l'activité en cours, Paramètres tablette), 13 (le scan ouvre la vente de produits), 14 (liste des cartes), fusionnés dans `main`.
- **Session du 07/12/2026** : plans **23 → 27** rédigés puis livrés un par un, chacun sur sa branche, **empilées** et **non fusionnées dans `main`** :
  `feat/22-sections-produits-couleurs` (plan 22, commité) → `feat/23-navigation-mobile-installation` → `feat/24-vente-depuis-lien-public` → `feat/25-gestion-stock` → `feat/26-gains-par-section` → `feat/27-mode-developpeur-fusion-produits`. Fusionner dans l'ordre (ou seulement la dernière, qui contient tout).
  - 23 : barre de navigation du bas (mobile), bouton « Installer l'application » dans Paramètres.
  - 24 : « Vendre » sur la page publique `/s/<jeton>` quand un animateur est connecté.
  - 25 : stock des produits (quantités), journal `stock_movements` en ajout seul (trigger), alerte stock bas.
  - 26 : gains par section (produit › parts de l'activité › Unité), activités multi-sections (`activity_sections`, `activities.section` supprimée), encart du tableau de bord.
  - 27 : mode développeur (`settings.developer_mode`) et fusion de produits (`products.merged_into_id`).
- **Plan 30** (07/12/2026, commité sur `main` (5aa214a)) : écran Produits en grille de cartes comme la caisse, avec un bouton pour revenir à la liste (choix mémorisé sur l'appareil).
- **Plan 31** (08/12/2026, fusionné dans `main` et poussé) : zones sûres iPhone (en-tête sous l'encoche), barre du bas harmonisée, spec E2E `safe-area.spec.ts`.
- **Plan 32** (09/12/2026, fusionné dans `main`) : icône de l'app et favicon = logo de l'unité (te018.be), cache du service worker en v3.
- **Plan 33** (09/12/2026, fusionné dans `main` et poussé, image `production-10`) : `UnitLogo` affiche le logo de l'unité partout à la place du rond « TE018 ».
- **Plan 34** (09/12/2026, fusionné dans `main` et poussé) : logo servi depuis `public/brand/` (l'ancien `icon-192.png` restait dans le cache du service worker). Déploiement prod manuel (`pull` + `up -d`).
- **Plan 35** (09/12/2026, branche `fix/35-icones-versionnees`) : icônes renommées `unite-*` et service worker v4 pour que favicon et icône d'écran d'accueil se rechargent. Sur iPhone/iPad, il faut supprimer l'app de l'écran d'accueil et la rajouter.
- **Plan en cours** : aucun, `plans/todo/` est vide.
- **Points à confirmer par l'unité** (implémentés avec la valeur par défaut) : section « Points à confirmer » de chaque plan 22 à 27. Les plus structurants : stock épuisé = vente bloquée (25) ; produit à plusieurs sections = parts égales, et changement de section / de pourcentage appliqué aux ventes passées (26) ; options du mode développeur autres que la fusion (27).
- **Questions tranchées par défaut, à confirmer par l'unité** : voir « Décisions et écarts » en fin de `plans/done/18-…`, `20-…` et `21-…` (chiffrement des sauvegardes facultatif, conservation 30 jours ; gravure par défaut = totem ; domaine du lien = `PUBLIC_CARD_BASE_URL` ; appairage par lien et par collage).
- Plan 19 (passerelle NFC) validé sur Mac ; **version Windows jamais exécutée**. Plan 20 : passerelles compilées (Mac + Windows) mais **écriture sur carte jamais essayée sur du matériel** (Android Web NFC, ACR122U, lecture par iPhone).
- Derniers résultats (07/12, plan 27) : `make unittest` OK (384 tests), `make e2e` OK (273 tests : mobile, tablette, PC).
- Ordre suivi : 01 → 00 → 02 → 03 → 08 → 07 → 04 → 05 → 06 → 09 → 10 (08 avant 07, 07 avant 04 pour éviter le mock du sélecteur d'activité).
- Branches : une par plan (`feat/NN-…`), fusionnées localement dans `main` (`--no-ff`) jusqu'au plan 21 ; 22 → 27 en attente de fusion. Pas de remote configuré.

## Boucle de travail

Pour chaque plan : implémentation → tests Vitest (`make unittest`) + Playwright (`make e2e`, projets mobile 390 / tablette 820 / PC 1280) → diagnostic (`make diagnostic`) → corrections → plan dans `plans/done/`.

## À faire hors code (matériel / comptes)

- Fixer `PUBLIC_CARD_BASE_URL` en prod **avant** de programmer les cartes ; essayer l'écriture du lien sur une NTAG213 (ACR122U Mac/Windows, Android), puis la lecture par un iPhone.
- Installer la nouvelle passerelle (1.2) sur les ordinateurs du lecteur et les appairer (Paramètres › Lecteur de cartes USB).
- Sauvegardes : décider du chiffrement (`BACKUP_ENCRYPTION_KEY`) et d'une copie hors serveur.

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
- Après un changement de `src/db/schema.ts`, redémarrer `sw-app` (le serveur dev garde l'ancien module de schéma).
- Sections : couleurs dans `SECTION_COLORS` (`src/lib/sections.ts`) **et** `--section-*` (`globals.css`), à garder égales (test). Afficher une section avec `SectionBadge(s)`, la choisir avec `SectionToggleGroup`.
- Membres : `first_name` / `last_name` nullables (totem seul possible) → toujours passer par `memberShortName` / `memberFullName` (`src/lib/member.ts`), jamais de concaténation directe.
- Messages d'erreur de champ hors du `<label>` (sinon ils changent le nom accessible du champ et cassent `getByLabel`).
- Migrations 0009 (stock), 0010 (activités multi-sections, avec copie des données) et 0011 (fusion) : à appliquer en prod par `make db-migrate`. La 0009 crée un trigger `stock_movements_append_only` (ajouté à la main en dev le 07/12 car la migration avait été appliquée avant son ajout).
- Un `submit` dans un dialogue Radix (portail) remonte quand même jusqu'au `<form>` React parent : `e.stopPropagation()` (voir `stock-panel.tsx`).
- Paramètre global `developer_mode` : les tests E2E qui l'activent le remettent à `false` (`afterEach`).

## 07/12/2026 — Section « Iama » (plan 28)
- Fusionnée dans `main` : valeur d'enum `iama` (migration `0012_section_iama`, `ADD VALUE … BEFORE 'staff'`), libellé « Iama », pastille « IAM », couleur `#0E6B6B`. Migration 0012 à appliquer en prod (`make db-migrate`).
- À confirmer : couleur officielle et position dans l'ordre des sections.

## 07/12/2026 — Export CSV par produit (plan 29)
- Fusionné dans `main` : `src/lib/history-export.ts` (`exportRows`, `EXPORT_HEADER`), `iterateHistoryExport` (articles + `stock_movements.quantity_after`), route `/api/history/export`.
- Si la base de test porte une migration d'une autre branche (ex. 0012 Iama), `backup.test.ts` échoue : `make init-test-db`.
