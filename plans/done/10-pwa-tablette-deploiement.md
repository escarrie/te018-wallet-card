# 10 — Tablette caisse, PWA & déploiement

**Objectif** : la version tablette (caisse plein écran avec lecteur USB), l'installation PWA, et l'image Docker de production.

**Dépendances** : tous les plans précédents (la mise en page tablette peut démarrer dès 04).

## Maquettes liées

| Écran | Canvas | Fichier |
|---|---|---|
| T1 · Tablette — caisse (scan + fiche côte à côte) | [TabletCaisse](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabletCaisse) | [`design/TabletCaisse.dc.html`](../../design/TabletCaisse.dc.html) |
| T2 · Tablette — vente + panier | [TabletVente](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabletVente) | [`design/TabletVente.dc.html`](../../design/TabletVente.dc.html) |
| Navigation latérale | [SideNav](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-SideNav) | [`design/SideNav.dc.html`](../../design/SideNav.dc.html) |

Prototype : https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#play-TabletCaisse

## Tâches

### Mode caisse tablette (≥ 1024 px)
- [x] Layout 2 colonnes : gauche = activité en cours, zone de scan permanente (lecteur USB toujours à l'écoute), recherche par numéro, **cartes récentes** (3 dernières de l'appareil) ; droite = fiche carte (solde, actions, tableau des dernières transactions)
- [x] Vente tablette : grille produits large + panier fixe à droite (total, solde restant, payer)
- [x] Après une vente réussie : retour automatique en attente de scan
- [x] Bouton « plein écran » (Fullscreen API) + verrouillage d'écran allumé (Wake Lock API)
- [x] SideNav pour les écrans de gestion (dashboard, historique, produits, catégories, paramètres, activités)

### PWA
- [x] `app/manifest.ts` : nom « Caisse TE018 », `display: "standalone"` (ou `fullscreen`), `orientation: any`, couleurs `#1B3A8F` / `#F5F6F8`, icônes 192/512 + maskable (logo de l'unité — **à fournir**, placeholder TE018 en attendant)
- [x] Service worker minimal (Serwist ou SW maison) : cache **uniquement** du shell statique (JS/CSS/icônes), **aucun cache des données** ni des Server Actions ; page « hors connexion » de secours
- [x] Bannière hors connexion déjà gérée (plan 00) — vérifier le comportement installé
- [x] Apple touch icon + meta pour iPad (mode lecteur USB uniquement, pas de Web NFC sur iOS)

### Déploiement
Même fonctionnement que `pinggame/api-v2` (voir plan 01) :

- [x] Finaliser les cibles `prod` / `staging` du Dockerfile (standalone, utilisateur non-root, `sharp` inclus, `dumb-init`)
- [x] `init.sh prod|staging` : migrations Drizzle → seed idempotent → `node server.js`
- [x] `make build-prod TAG=production-X` / `make push-prod` / `make build-push-prod` vers `$(DOCKER_REGISTRY)/scout-wallet` (par défaut `registry.escarrie.eu`, identifiants `ESC_REGISTRY_*`)
- [x] `.github/workflows/pipeline_production.yml` : sur push `main`, buildx → push `:latest` + `:production-${run_number}` (secrets `ESC_REGISTRY_USERNAME/PASSWORD`) ; `pipeline_staging.yml` optionnel
- [x] `docker-compose.prod.yml` d'exemple : `app` (image du registry), `db` (volume persistant), `minio` optionnel, healthchecks
- [x] Volume `/data/uploads` si pas de S3
- [x] Tâches planifiées comme dans pinggame : `scripts/run-daily-jobs.sh` (attend 02:00 Europe/Brussels puis appelle `/api/cron/daily`) et `scripts/run-database-backup.sh` (`pg_dump` quotidien) ; lancés par un service `cron` dans le compose de prod, ou par un cron externe (documenter les deux)
- [x] Variables SMTP de prod documentées (mot de passe oublié) ; vérifier qu'au premier démarrage le seed crée `admin` / `admin` et que l'écran de changement obligatoire s'affiche
- [x] HTTPS obligatoire (Web NFC et PWA l'exigent) — documenter reverse proxy (Caddy/Traefik)
- [x] README de déploiement

## Critères d'acceptation

- L'app s'installe sur une tablette Android et s'ouvre en plein écran.
- Avec un lecteur USB branché, la caisse enchaîne scan → vente → scan sans toucher l'écran sauf pour les produits.
- `make build-push-prod TAG=production-1` publie l'image ; `docker compose -f docker-compose.prod.yml up -d` démarre une instance fonctionnelle à partir d'une base vide (migrations + seed `admin` / `admin`), puis force le changement des identifiants à la première connexion.

## Écarts et décisions prises en cours de route

- **Mode caisse tablette** : la mise en page 2 colonnes (caisse + fiche), la vente avec panier fixe et le retour automatique vers le scan étaient déjà livrés au plan 04 (`CaisseLayout`, maquettes TabletCaisse / TabletVente). Ajout du bouton **« Mode caisse »** (`KioskToggle`) : plein écran (Fullscreen API) + écran maintenu allumé (Wake Lock, repris au retour sur l'onglet). Il est placé en bas de la colonne caisse, et en icône dans l'en-tête mobile. Il est masqué si le navigateur ne gère pas le plein écran (iOS).
- **PWA** : `app/manifest.ts` (`display: standalone`, `display_override: fullscreen`). Service worker maison `public/sw.js`, enregistré en production uniquement : il met en cache le shell immuable (`/_next/static`, icônes) et la page `/offline`, **jamais** les pages, les données, les API ni les POST. La page `/offline` est statique et publique.
- **Icônes** : placeholder « TE018 » généré par `scripts/generate-icons.mjs` (rendu Chromium, car le conteneur de l'app n'a pas de polices). À relancer avec le vrai logo SVG.
- **Tâches planifiées** : `scripts/run-daily-jobs.sh` et `scripts/run-database-backup.sh` (mode `--loop` : attente de 02:00 / 03:00 Europe/Brussels via `scripts/lib-schedule.sh`), lancés par le service `cron` du compose de prod, qui réutilise l'image de l'app (pg_dump + wget déjà présents). Cron externe documenté. La cible `make daily-jobs` existait déjà.
- **Déploiement** : Dockerfile et cibles `make build-prod` / `push-prod` déjà en place (plan 01) ; ajout des scripts dans l'image. `docker-compose.prod.yml` (app, db, cron, minio optionnel, healthchecks, volumes `pgdata` / `uploads`), `.env.prod.example`, `.github/workflows/pipeline_production.yml` (buildx, `:latest` + `:production-<run>`, cache GHA), `docs/deploiement.md` (Caddy / Traefik, SMTP, sauvegardes, tablettes).
- **Vérifié en local** : image `prod` construite, puis `docker-compose.prod.yml` démarré sur une base vide → migrations, seed `admin` / `admin`, redirection vers `/setup-account` après connexion, manifeste / SW / icônes / `/offline` servis, route cron appelée par le service `cron`, sauvegarde `pg_dump` créée.
- **Reste à vérifier sur du vrai matériel** : installation sur une tablette Android (HTTPS requis), enchaînement scan → vente → scan avec un lecteur USB, premier `make build-push-prod` vers le registry (identifiants requis).
- **2026-11-30 — bouton « Mode caisse » retiré** à la demande de l'unité : `KioskToggle` est supprimé (colonne caisse et en-tête mobile), et avec lui le plein écran manuel et le Wake Lock. Le manifeste de la PWA est inchangé.
