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
- [ ] `scripts/backup.ts` (exécuté par `tsx`, comme `migrate.ts`) : `pg_dump`, export des photos depuis S3/MinIO **ou** le disque selon la configuration, `images.zip`, `manifest.json`, archive `.tar.gz` écrite de façon atomique (`.tmp` puis renommage), rotation `BACKUP_KEEP_DAYS`
- [ ] `scripts/backup-restore.ts <archive>` :
  - vérifie le manifeste et les sommes de contrôle ; refuse une archive plus récente que l'app (migration inconnue)
  - **demande confirmation** (taper le nom de la base) sauf `--yes` ; refuse de tourner en prod sans `--yes` explicite
  - fait d'abord une **sauvegarde de sécurité** de l'état actuel
  - restaure la base (`pg_restore --clean --if-exists --single-transaction`), puis applique les migrations manquantes (`db:migrate`)
  - restaure les photos (remplace le contenu du bucket / du dossier par celui de l'archive)
  - lance `verifyBalances()` et affiche le résultat (soldes cohérents avec le journal)
- [ ] `pg_dump` / `pg_restore` présents dans l'image de prod (client PostgreSQL 16 dans le Dockerfile)
- [ ] Le service `cron` de prod utilise `backup.ts` au lieu de `run-database-backup.sh` (même horaire, même rotation)

### Commandes
- [ ] `make backup` → archive dans `data/backups/`
- [ ] `make backup-restore FILE=data/backups/scout-wallet-….tar.gz` (confirmation interactive)
- [ ] `make backup-list` : sauvegardes disponibles (date, taille, version)
- [ ] Prod : `docker compose -f docker-compose.prod.yml exec cron pnpm backup` et `… pnpm backup:restore /backups/<archive> --yes` ; documenté dans le README

### Garde-fous
- [ ] Pendant la restauration, l'app répond « maintenance » (ou il faut arrêter le service `app` : à documenter)
- [ ] Jamais d'archive dans le dépôt (`data/` déjà ignoré) ; avertir que l'archive contient des données personnelles (contacts des parents)
- [ ] Option `BACKUP_ENCRYPTION_KEY` (chiffrement de l'archive) : **à trancher**

### Tests
- [ ] Intégration : sauvegarde → modification (vente, nouvelle photo) → restauration → base et photos identiques à l'état sauvegardé ; `verifyBalances()` sans écart
- [ ] Archive corrompue ou somme de contrôle fausse → refus sans rien modifier
- [ ] Archive d'une version future → refus
- [ ] Stockage disque **et** S3/MinIO

## Critères d'acceptation

- `make backup` produit une archive unique contenant la base et toutes les photos.
- `make backup-restore FILE=…` remet l'app exactement dans l'état de l'archive (cartes, soldes, journal, produits, photos), après confirmation et sauvegarde de sécurité.
- En prod, la sauvegarde quotidienne inclut les photos ; la restauration fonctionne avec la même image Docker.

## Questions à trancher

1. Chiffrer les archives (elles contiennent les contacts des parents) ? Si oui, clé dans `.env.prod`.
2. Copie hors serveur (S3 distant, rsync…) : dans ce plan ou plus tard ?
3. Durée de conservation : on garde 30 jours (`BACKUP_KEEP_DAYS`) ?
