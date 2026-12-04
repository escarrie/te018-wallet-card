# Scout Wallet — Caisse TE018

Porte-monnaie électronique sur **cartes NFC en bois** pour l'unité scoute **TE018 — Les Scouts de Châtelineau**.
PWA réservée aux animateurs (un seul compte admin). La carte ne stocke que son UID : le solde et l'historique sont en base.

## Démarrage (Docker uniquement)

Prérequis : Docker (avec Compose v2) et `make`. **On ne lance pas `pnpm` sur la machine hôte.**

```bash
make init-project
```

Puis http://localhost:3000 → identifiant `admin`, mot de passe `admin`.
En local, aucun changement d'identifiants n'est imposé. En production (`NODE_ENV=production`), la première connexion
redirige vers `/setup-account` (nouveau mot de passe + email obligatoires).

| Service      | URL                                                        |
| ------------ | ---------------------------------------------------------- |
| Application  | http://localhost:3000                                      |
| Mailpit      | http://localhost:8025 (emails « mot de passe oublié »)     |
| MinIO        | http://localhost:9001 (`scout` / `scout-minio-123`)        |
| Postgres     | `localhost:5433` (`scout` / `scout`, base `scout_wallet`)  |

Les conteneurs sont préfixés `sw-` (`sw-app`, `sw-db`…) et Postgres est exposé sur le port **5433** pour ne pas entrer
en conflit avec d'autres projets locaux (variables `APP_HOST_PORT` / `DB_HOST_PORT` dans `.env`).

## Commandes utiles

```bash
make                  # aide (toutes les cibles, par section)
make start | stop | logs | launch
make db-generate      # migration Drizzle après modification de src/db/schema.ts
make db-migrate       # appliquer les migrations
make seed             # seed idempotent
make init-test-db && make unittest   # tests Vitest (base scout_wallet_test)
make e2e              # tests Playwright (instance + base scout_wallet_e2e dédiées)
make lint | typecheck | format
make diagnostic       # lint + typecheck + tests
make backup           # sauvegarde complète (base + photos) dans data/backups
make backup-list      # sauvegardes disponibles
make backup-restore FILE=data/backups/scout-wallet-….tar.gz   # restauration (confirmation demandée)
```

En production : `docker compose -f docker-compose.prod.yml exec cron node dist-scripts/backup.mjs`, et pour restaurer
`… stop app`, `… exec cron node dist-scripts/backup-restore.mjs /backups/<archive> --yes`, `… start app`
(détails dans [`docs/deploiement.md`](docs/deploiement.md#6-sauvegarde-et-restauration)). Les archives contiennent des
données personnelles : jamais dans le dépôt.

## Documentation

- [`project.md`](project.md) — spécification fonctionnelle
- [`plans/README.md`](plans/README.md) — plans d'implémentation, décisions, correspondance maquettes ↔ écrans
- [`.claude/CLAUDE.md`](.claude/CLAUDE.md) — conventions du dépôt et règles métier
- [`docs/deploiement.md`](docs/deploiement.md) — déploiement en production (plan 10)
