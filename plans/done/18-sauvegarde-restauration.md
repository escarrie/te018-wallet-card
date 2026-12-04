# 18 — Sauvegarde complète et restauration

**Objectif** : une commande **`backup`** qui sauvegarde tout l'état de l'application en **une seule archive** (base de données + photos des produits), et une commande **`backup-restore`** qui remet l'application dans l'état d'une archive. En dev (`make`) comme en prod (même image Docker, service `cron` existant).

**Dépendances** : 01 (Docker, Makefile), 08 (photos produits : S3/MinIO ou disque local), 10 (compose de prod, `scripts/run-database-backup.sh`).

## Existant

- `make db-backup` (dev) : `pg_dump -Fc` de la base seule dans `data/backups/`.
- Prod : `scripts/run-database-backup.sh --loop` (service `cron`, 03:00) → `pg_dump | gzip` dans `/backups`, rotation `BACKUP_KEEP_DAYS`. **Pas de photos, pas de restauration.**
- Photos : bucket S3/MinIO (`S3_ENDPOINT`) **ou** disque local (`UPLOADS_DIR`, volume `uploads`). `products.image_url` contient l'URL publique.

## Format de l'archive

`scout-wallet-AAAAMMJJ-HHMMSS.tar.gz` contenant :

| Fichier | Contenu |
|---|---|
| `manifest.json` | version du format, date, version de l'app (tag d'image / commit), dernière migration Drizzle appliquée, nombre de lignes par table, nombre de photos, sommes de contrôle SHA-256 |
| `database.dump` | `pg_dump --format=custom --no-owner --no-privileges` (schéma + données, journal `transactions` compris) |
| `images.zip` | toutes les photos produits (clé S3 ou chemin relatif à `UPLOADS_DIR` conservés) |

## Tâches

### Script commun (dans l'image)
- [x] `scripts/backup.ts` (exécuté par `tsx`, comme `migrate.ts`) : `pg_dump`, export des photos depuis S3/MinIO **ou** le disque selon la configuration, `images.zip`, `manifest.json`, archive `.tar.gz` écrite de façon atomique (`.tmp` puis renommage), rotation `BACKUP_KEEP_DAYS`
- [x] `scripts/backup-restore.ts <archive>` :
  - vérifie le manifeste et les sommes de contrôle ; refuse une archive plus récente que l'app (migration inconnue)
  - **demande confirmation** (taper le nom de la base) sauf `--yes` ; refuse de tourner en prod sans `--yes` explicite
  - fait d'abord une **sauvegarde de sécurité** de l'état actuel
  - restaure la base (`pg_restore --clean --if-exists --single-transaction`), puis applique les migrations manquantes (`db:migrate`)
  - restaure les photos (remplace le contenu du bucket / du dossier par celui de l'archive)
  - lance `verifyBalances()` et affiche le résultat (soldes cohérents avec le journal)
- [x] `pg_dump` / `pg_restore` présents dans l'image de prod (client PostgreSQL 16 dans le Dockerfile)
- [x] Le service `cron` de prod utilise `backup.ts` au lieu de `run-database-backup.sh` (même horaire, même rotation)

### Commandes
- [x] `make backup` → archive dans `data/backups/`
- [x] `make backup-restore FILE=data/backups/scout-wallet-….tar.gz` (confirmation interactive)
- [x] `make backup-list` : sauvegardes disponibles (date, taille, version)
- [x] Prod : `docker compose -f docker-compose.prod.yml exec cron pnpm backup` et `… pnpm backup:restore /backups/<archive> --yes` ; documenté dans le README

### Garde-fous
- [x] Pendant la restauration, l'app répond « maintenance » (ou il faut arrêter le service `app` : à documenter)
- [x] Jamais d'archive dans le dépôt (`data/` déjà ignoré) ; avertir que l'archive contient des données personnelles (contacts des parents)
- [x] Option `BACKUP_ENCRYPTION_KEY` (chiffrement de l'archive) : facultative, désactivée par défaut

### Tests
- [x] Intégration : sauvegarde → modification (vente, nouvelle photo) → restauration → base et photos identiques à l'état sauvegardé ; `verifyBalances()` sans écart
- [x] Archive corrompue ou somme de contrôle fausse → refus sans rien modifier
- [x] Archive d'une version future → refus
- [x] Stockage disque **et** S3/MinIO

## Critères d'acceptation

- `make backup` produit une archive unique contenant la base et toutes les photos.
- `make backup-restore FILE=…` remet l'app exactement dans l'état de l'archive (cartes, soldes, journal, produits, photos), après confirmation et sauvegarde de sécurité.
- En prod, la sauvegarde quotidienne inclut les photos ; la restauration fonctionne avec la même image Docker.

## Questions à trancher

1. Chiffrer les archives (elles contiennent les contacts des parents) ? Si oui, clé dans `.env.prod`.
2. Copie hors serveur (S3 distant, rsync…) : dans ce plan ou plus tard ?
3. Durée de conservation : on garde 30 jours (`BACKUP_KEEP_DAYS`) ?

## Décisions et écarts (2026-12-04)

Questions tranchées par défaut pendant l'implémentation (à confirmer par l'unité) :
1. **Chiffrement** : facultatif. Si `BACKUP_ENCRYPTION_KEY` (≥ 12 caractères) est défini, l'archive est chiffrée en AES-256-GCM (clé dérivée par scrypt, suffixe `.tar.gz.enc`). Sans la clé, une archive `.enc` est irrécupérable.
2. **Copie hors serveur** : reportée (documentée comme manuelle, `rsync` de `./backups`).
3. **Conservation** : 30 jours (`BACKUP_KEEP_DAYS`), sauvegardes de sécurité comprises.

Écarts avec le plan :
- **Photos** : dossier `images/<clé>` dans le `.tar.gz` au lieu d'un `images.zip` (pas de dépendance zip ; `tar` est dans l'image). Une somme SHA-256 par fichier.
- **Commandes de prod** : `node dist-scripts/backup.mjs`, `backup-restore.mjs`, `backup-list.mjs` (l'image d'exécution n'a pas `pnpm` ni les sources). En dev : `pnpm backup`, `pnpm backup:restore`, `pnpm backup:list` (tsx), via `make`.
- **Restauration de la base** : pas `pg_restore --clean` (qui laisserait en place les tables d'une migration plus récente), mais `DROP SCHEMA public, drizzle CASCADE` + `CREATE SCHEMA public` + le SQL de `pg_restore`, le tout dans **une seule transaction `psql`** (`--single-transaction`, `ON_ERROR_STOP`).
- **Maintenance** : pas de mode « maintenance » dans l'app. La doc impose d'arrêter le service `app` pendant la restauration en prod (`stop app` → restore → `start app`).
- `scripts/run-database-backup.sh` est conservé (même nom, même horaire) mais appelle `dist-scripts/backup.mjs`. Le service `cron` monte désormais le volume `uploads`.
- Version de l'app dans le manifeste : `APP_VERSION` (argument de build : `TAG` pour `make build-prod`, `production-<run>` en CI), `dev` sinon.
- CI : installation du client PostgreSQL sur le runner (`ubuntu-24.04`) pour `pg_dump` / `pg_restore`. Le test MinIO ne tourne que si `MINIO_TEST_ENDPOINT` est défini (`.env.test` en local).

Vérifications : `make diagnostic` OK (246 tests, dont `tests/unit/backup.test.ts` et `tests/integration/backup.test.ts` : disque, MinIO, archive corrompue ou tronquée, version future, chiffrement). Image de prod construite localement : sauvegarde (`run-database-backup.sh`), liste, refus sans `--yes`, restauration avec sauvegarde de sécurité et soldes cohérents.
