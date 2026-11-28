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
- [ ] Layout 2 colonnes : gauche = activité en cours, zone de scan permanente (lecteur USB toujours à l'écoute), recherche par numéro, **cartes récentes** (3 dernières de l'appareil) ; droite = fiche carte (solde, actions, tableau des dernières transactions)
- [ ] Vente tablette : grille produits large + panier fixe à droite (total, solde restant, payer)
- [ ] Après une vente réussie : retour automatique en attente de scan
- [ ] Bouton « plein écran » (Fullscreen API) + verrouillage d'écran allumé (Wake Lock API)
- [ ] SideNav pour les écrans de gestion (dashboard, historique, produits, catégories, paramètres, activités)

### PWA
- [ ] `app/manifest.ts` : nom « Caisse TE018 », `display: "standalone"` (ou `fullscreen`), `orientation: any`, couleurs `#1B3A8F` / `#F5F6F8`, icônes 192/512 + maskable (logo de l'unité — **à fournir**, placeholder TE018 en attendant)
- [ ] Service worker minimal (Serwist ou SW maison) : cache **uniquement** du shell statique (JS/CSS/icônes), **aucun cache des données** ni des Server Actions ; page « hors connexion » de secours
- [ ] Bannière hors connexion déjà gérée (plan 00) — vérifier le comportement installé
- [ ] Apple touch icon + meta pour iPad (mode lecteur USB uniquement, pas de Web NFC sur iOS)

### Déploiement
Même fonctionnement que `pinggame/api-v2` (voir plan 01) :

- [ ] Finaliser les cibles `prod` / `staging` du Dockerfile (standalone, utilisateur non-root, `sharp` inclus, `dumb-init`)
- [ ] `init.sh prod|staging` : migrations Drizzle → seed idempotent → `node server.js`
- [ ] `make build-prod TAG=production-X` / `make push-prod` / `make build-push-prod` vers `$(DOCKER_REGISTRY)/scout-wallet` (par défaut `registry.escarrie.eu`, identifiants `ESC_REGISTRY_*`)
- [ ] `.github/workflows/pipeline_production.yml` : sur push `main`, buildx → push `:latest` + `:production-${run_number}` (secrets `ESC_REGISTRY_USERNAME/PASSWORD`) ; `pipeline_staging.yml` optionnel
- [ ] `docker-compose.prod.yml` d'exemple : `app` (image du registry), `db` (volume persistant), `minio` optionnel, healthchecks
- [ ] Volume `/data/uploads` si pas de S3
- [ ] Tâches planifiées comme dans pinggame : `scripts/run-daily-jobs.sh` (attend 02:00 Europe/Brussels puis appelle `/api/cron/daily`) et `scripts/run-database-backup.sh` (`pg_dump` quotidien) ; lancés par un service `cron` dans le compose de prod, ou par un cron externe (documenter les deux)
- [ ] Variables SMTP de prod documentées (mot de passe oublié) ; vérifier qu'au premier démarrage le seed crée `admin` / `admin` et que l'écran de changement obligatoire s'affiche
- [ ] HTTPS obligatoire (Web NFC et PWA l'exigent) — documenter reverse proxy (Caddy/Traefik)
- [ ] README de déploiement

## Critères d'acceptation

- L'app s'installe sur une tablette Android et s'ouvre en plein écran.
- Avec un lecteur USB branché, la caisse enchaîne scan → vente → scan sans toucher l'écran sauf pour les produits.
- `make build-push-prod TAG=production-1` publie l'image ; `docker compose -f docker-compose.prod.yml up -d` démarre une instance fonctionnelle à partir d'une base vide (migrations + seed `admin` / `admin`), puis force le changement des identifiants à la première connexion.
