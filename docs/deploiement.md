# Déploiement en production

L'application tourne dans **une image Docker** (Next.js standalone, utilisateur non-root, `sharp`, `dumb-init`, client PostgreSQL).
Au démarrage, `init.sh prod` applique les **migrations Drizzle**, lance le **seed idempotent** (compte `admin` / `admin`,
paramètres par défaut) puis démarre `node server.js`.

## 1. Construire et publier l'image

**Automatique** : chaque merge sur `main` lance `.github/workflows/pipeline_production.yml`, qui pousse
`registry.escarrie.eu/scout-wallet:latest` et `:production-<n° de run>`.
Secrets GitHub requis : `ESC_REGISTRY_USERNAME`, `ESC_REGISTRY_PASSWORD`.

**À la main** (identifiants `ESC_REGISTRY_*` dans `.env`) :

```bash
make build-push-prod TAG=production-1
```

## 2. Démarrer une instance

Sur le serveur, copier `docker-compose.prod.yml` et `.env.prod.example`, puis :

```bash
cp .env.prod.example .env.prod      # remplir POSTGRES_PASSWORD, BETTER_AUTH_SECRET, BETTER_AUTH_URL, CRON_SECRET, SMTP…
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d
docker compose -f docker-compose.prod.yml --env-file .env.prod logs -f app
```

| Service | Rôle |
|---|---|
| `app` | l'application (port 3000 exposé sur `127.0.0.1` uniquement, derrière le reverse proxy) |
| `db` | PostgreSQL 16, volume `pgdata` |
| `cron` | même image : péremption quotidienne à **02:00** et sauvegarde complète (base + photos) à **03:00** (Europe/Brussels), archives dans `./backups` (30 jours) |
| `minio` | optionnel (`--profile minio`) : stockage S3 des photos ; sinon volume `uploads` |

**Première connexion** : `admin` / `admin`. En production, l'application impose ensuite un nouveau mot de passe et une adresse email
(écran `/setup-account`) avant tout autre écran.

Mettre à jour : `APP_TAG=production-N` dans `.env.prod`, puis `docker compose … pull && docker compose … up -d`
(les migrations s'appliquent au démarrage).

## 3. HTTPS (obligatoire)

Web NFC, l'installation PWA et le service worker exigent **HTTPS**. Exemple avec **Caddy** (certificat automatique) :

```caddyfile
caisse.example.be {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000
}
```

Avec **Traefik**, retirer `ports:` du service `app`, le brancher sur le réseau de Traefik et ajouter les labels
`traefik.http.routers.scout.rule=Host(\`caisse.example.be\`)`, `traefik.http.routers.scout.tls.certresolver=…`,
`traefik.http.services.scout.loadbalancer.server.port=3000`.

`BETTER_AUTH_URL` doit être l'URL publique exacte (`https://caisse.example.be`).

## 4. Emails (mot de passe oublié)

Renseigner `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE` (`true` pour le port 465) et `MAIL_FROM`.
Le lien de réinitialisation est envoyé à l'adresse saisie à la première connexion.

## 5. Tâches planifiées

Deux façons, au choix :

- **Service `cron` du compose** (par défaut) : `scripts/run-daily-jobs.sh --loop` et `scripts/run-database-backup.sh --loop`.
- **Cron externe** (supprimer le service `cron`) :

  ```cron
  0 2 * * *  cd /opt/scout-wallet && APP_URL=https://caisse.example.be CRON_SECRET=… ./scripts/run-daily-jobs.sh
  0 3 * * *  docker compose -f /opt/scout-wallet/docker-compose.prod.yml --env-file /opt/scout-wallet/.env.prod run --rm -T cron node dist-scripts/backup.mjs
  ```

Le job de péremption est **idempotent** : le relancer le même jour ne crée aucune ligne en double. Il se lance aussi à la main :
`curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://caisse.example.be/api/cron/daily`.

## 6. Sauvegarde et restauration

Une archive unique `scout-wallet-AAAAMMJJ-HHMMSS.tar.gz` contient **toute** l'application : `manifest.json` (version, dernière
migration, lignes par table, sommes SHA-256), `database.dump` (`pg_dump`, journal compris) et `images/` (photos produits, S3/MinIO
ou volume `uploads`). Si `BACKUP_ENCRYPTION_KEY` est défini, l'archive est chiffrée (AES-256-GCM, suffixe `.enc`) : gardez la
phrase secrète **hors du serveur**, sans elle l'archive est irrécupérable.

> ⚠️ Les archives contiennent des données personnelles (noms des jeunes, contacts des parents). Ne les copiez que vers un
> stockage de confiance, et jamais dans le dépôt Git.

```bash
DC="docker compose -f docker-compose.prod.yml --env-file .env.prod"
$DC exec cron node dist-scripts/backup.mjs           # sauvegarde immédiate
$DC exec cron node dist-scripts/backup-list.mjs      # archives disponibles (date, taille, version)

# Restauration : arrêter l'app (pas de vente pendant l'opération), restaurer, redémarrer.
$DC stop app
$DC exec cron node dist-scripts/backup-restore.mjs /backups/scout-wallet-….tar.gz --yes
$DC start app
```

La restauration contrôle d'abord l'archive (sommes de contrôle, version : une archive d'une version **plus récente** de l'app est
refusée), fait une **sauvegarde de sécurité** de l'état actuel (`scout-wallet-avant-restauration-….tar.gz`), remplace la base en
**une seule transaction**, applique les migrations manquantes, remplace les photos puis vérifie les soldes (`verifyBalances`).
En production, `--yes` est obligatoire.

En dev : `make backup`, `make backup-list`, `make backup-restore FILE=data/backups/scout-wallet-….tar.gz` (confirmation en tapant
le nom de la base).

Copie hors serveur : non automatisée pour l'instant (à faire à la main, par exemple `rsync` du dossier `./backups`).

## 7. Lien de consultation du solde (cartes NFC)

Chaque carte peut porter un lien `PUBLIC_CARD_BASE_URL/s/<jeton>` (NDEF) : une famille approche son téléphone (iPhone ou
Android, sans application) et voit le solde, le statut et les dernières opérations, **sans nom, contact ni UID**. Le jeton
est aléatoire ; une carte remise en stock reçoit un nouveau jeton (l'ancien lien mène à « Carte introuvable »).

- **Fixez `PUBLIC_CARD_BASE_URL` avant de programmer des cartes** (défaut : `BETTER_AUTH_URL`). Changer de domaine impose
  de reprogrammer les cartes (elles le sont automatiquement au scan suivant).
- **Programmer** : depuis la fiche carte sur Android (Chrome, Web NFC) avec « Programmer le lien », ou automatiquement par la
  passerelle ACR122U appairée (Paramètres › Lecteur de cartes USB › « Appairer un ordinateur », puis ouvrir le lien
  d'appairage sur l'ordinateur du lecteur ou le coller dans le menu de la passerelle). Un iPhone ne fait que lire le lien.
- La carte n'est **pas verrouillée** : la caisse relit le lien à chaque scan et le reprogramme s'il a été modifié. Le
  paiement ne dépend que de l'UID. La liste des cartes a un filtre « Lien non programmé ».
- La page `/s/…` est publique : limitée à 30 consultations par minute et par IP, non indexée, sans cache.
  Derrière le reverse proxy, transmettez l'IP du client (`X-Forwarded-For`, fait par défaut par Caddy et Traefik).

## 8. Tablettes et lecteurs

- Ouvrir `https://caisse.example.be` dans Chrome (Android) → menu → **Installer l'application** : elle s'ouvre en plein écran.
- **Lecteur USB** (mode clavier) : régler `READER_UID_FORMAT` (`hex`, `hex-reversed`, `decimal`, `decimal-reversed`) selon le lecteur ;
  pour vérifier, scanner une carte connue depuis l'écran **Scan** : sa fiche doit s'ouvrir (sinon essayer un autre format).
- **iPad / iPhone** : pas de Web NFC sur iOS, lecteur USB uniquement (Safari → Partager → **Sur l'écran d'accueil**).
- Icônes PWA : placeholder « TE018 » dans `public/icons`. Pour le vrai logo (SVG) :
  `docker compose --profile e2e run --rm --no-deps e2e node scripts/generate-icons.mjs chemin/logo.svg`.

## 9. Variables d'environnement

Voir `.env.prod.example` (commentée). Aucun paramètre métier (prix des cartes, péremption…) ne passe par l'environnement :
ils se règlent dans l'écran **Paramètres** (table `settings`).
