# 01 — Setup projet & authentification (compte admin unique)

**Objectif** : un projet Next.js qui démarre en local via Docker Compose, avec **un seul compte admin** (`admin` / `admin`), changement obligatoire des identifiants à la première connexion **en production uniquement**, et « Mot de passe oublié » par email.

**Dépendances** : aucune.

## Décisions

- **Un seul compte, pas de rôles, pas d'écran de gestion des utilisateurs.** Toutes les fonctionnalités sont accessibles une fois connecté.
- Compte créé par le seed : identifiant `admin`, mot de passe `admin`.
- **Production** (`NODE_ENV=production`) : à la première connexion, l'admin est redirigé de force vers `/setup-account` et doit changer son mot de passe et renseigner son **email** (utilisé par « Mot de passe oublié »). Il peut aussi changer son identifiant s'il le souhaite. Tant que ce n'est pas fait, toutes les autres routes redirigent vers cet écran.
- **Local / dev** : pas de changement forcé, `admin` / `admin` fonctionne tel quel.
- **Mot de passe oublié** : envoi d'un email avec un lien de réinitialisation à usage unique (expiration 1 h) vers l'email du compte.

## Maquettes liées

- [1 · Connexion admin](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Login) — [`design/Login.dc.html`](../../design/Login.dc.html)
  - Fond bleu `#1B3A8F`, logo rond TE018, titre « Les Scouts de Châtelineau », sous-titre « Caisse & cartes NFC · espace animateurs »
  - Bande bleu/rouge puis formulaire sur fond clair arrondi : identifiant, mot de passe (bouton afficher/masquer), « Se connecter », « Mot de passe oublié ? »
  - Le champ « Adresse email » de la maquette devient **« Identifiant »** (accepte `admin` ou l'email du compte)
- Pas de maquette pour `/setup-account`, `/forgot-password`, `/reset-password` : même gabarit que la connexion (en-tête bleu + formulaire clair).

## Choix techniques

- Next.js (App Router) + TypeScript strict, `src/` layout, `output: "standalone"`
- pnpm
- **Drizzle ORM** + `postgres` (driver) + drizzle-kit pour les migrations
- **Better Auth** avec adaptateur Drizzle : email/mot de passe + **plugin `username`** (connexion par `admin`), `sendResetPassword` pour l'oubli de mot de passe
- Envoi d'emails : **Nodemailer** (SMTP configurable) ; en dev, **Mailpit** dans le docker-compose pour voir les emails
- Zod pour la validation (env + entrées), Vitest pour les tests
- ESLint + Prettier

## Organisation du projet (calquée sur `~/workspace/pinggame/api-v2`)

Tout tourne **dans Docker**, piloté par un **Makefile** : on ne lance pas `pnpm` sur la machine hôte.

```
Dockerfile               multi-stage : base → deps → dev | build → prod (+ staging)
docker-compose.yml       db, app, minio + createbuckets, mailpit
init.sh                  point d'entrée du conteneur : `sh init.sh dev|staging|prod`
Makefile                 aide auto-générée par sections (## [Section] / ## description)
.env.example             modèle commenté → copié en .env par `make init-env`
.env.test                variables pour la base de test
.dockerignore
bin/git-hooks/pre-commit lint + typecheck des fichiers indexés
scripts/                 tâches planifiées (run-daily-jobs.sh, run-database-backup.sh)
.github/workflows/       pipeline_pull-request.yml, pipeline_production.yml
```

**Dockerfile** :
- `base` : `node:22-alpine`, `ARG USER_ID/GROUP_ID` (utilisateur `app` aligné sur l'hôte pour les volumes), `tzdata` + `TZ=Europe/Brussels`, `dumb-init`, pnpm via corepack, `WORKDIR /home/app`, `USER app`
- `deps` : `pnpm install --frozen-lockfile`
- `dev` : sources montées en volume, `CMD ["sh", "init.sh", "dev"]` (`next dev`)
- `build` : `pnpm build` (`output: "standalone"`)
- `prod` / `staging` : image minimale avec `.next/standalone`, `.next/static`, `public`, migrations Drizzle ; `CMD ["sh", "init.sh", "prod"]`

**init.sh** : `dev` → `pnpm dev` ; `staging` / `prod` → migrations, seed idempotent (crée `admin` s'il n'y a aucun compte), puis `dumb-init node server.js`.

**docker-compose.yml** (dev) :
- `db` : `postgres:16-alpine`, `container_name: db`, port 5432, volume `db-data`, healthcheck
- `app` : `build.target: dev`, args `USER_ID` / `GROUP_ID`, `container_name: app`, port 3000, `TZ=Europe/Brussels`, `env_file: .env`, volumes `./src`, `./public`, `./drizzle`, `./tests`, fichiers de config ; `depends_on: db (healthy)`
- `minio` (ports 9000/9001, `./data/minio`) + `createbuckets` (`mc mb` du bucket photos)
- `mailpit` (SMTP 1025, UI 8025) pour les emails « Mot de passe oublié »

**Makefile** (mêmes conventions : `.DEFAULT_GOAL := help`, `.SILENT:`, couleurs, emojis, sections `## [..]`) :

| Section | Cibles |
|---|---|
| Initialization | `init-project` (init-env → build → start → hooks-install → init-db → seed), `init-env`, `init-db` (migrations), `seed` |
| Database | `db-generate`, `db-migrate`, `db-studio`, `db-reset` (dev uniquement), `db-backup` |
| Testing | `init-test-db` (drop/create `scout_wallet_test` + migrations), `unittest`, `unittest-watch`, `tests` |
| Packages | `pnpm-install`, `pnpm-add PKG=…` (exécutés dans le conteneur) |
| Docker | `build`, `build-no-cache`, `start`, `stop`, `restart`, `logs`, `launch` (shell dans `app`) |
| Docker Production | `check-tag`, `build-prod TAG=…`, `push-prod TAG=…`, `build-push-prod TAG=…` (registry `$(DOCKER_REGISTRY)`, identifiants `ESC_REGISTRY_*` lus dans `.env`) |
| Linting | `lint`, `lint-fix`, `format`, `typecheck` |
| Git Hooks | `hooks-install`, `hooks-uninstall` |
| Jobs | `daily-jobs` (lance péremption + alertes à la main) |

## Tâches

- [x] `create-next-app` (TS, Tailwind, App Router, src/), init shadcn/ui
- [x] `src/env.ts` : validation Zod des variables (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `READER_UID_FORMAT`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET_NAME`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_PATH_STYLE` optionnelles, `CRON_SECRET`, `ESC_REGISTRY_*` hors app)
- [x] `Dockerfile` multi-stage, `init.sh`, `.dockerignore` (`.git`, `.github`, `node_modules`, `.next`, `tests`, `data/`, `docs/`, `Makefile`, `docker-compose.yml`, `*.md`)
- [x] `docker-compose.yml` dev (db, app, minio, createbuckets, mailpit)
- [x] `Makefile` avec toutes les cibles ci-dessus et l'aide auto-générée
- [x] `.env.example` commenté + `.env.test`
- [x] `bin/git-hooks/pre-commit` : ESLint + Prettier sur les fichiers indexés, `tsc --noEmit`
- [x] Drizzle : `drizzle.config.ts`, `src/db/index.ts`, dossier `drizzle/` pour les migrations ; scripts `package.json` appelés par le Makefile
- [x] Better Auth : tables générées + champ `must_change_credentials` (bool) sur `users`
- [x] Inscription publique **désactivée** (aucune création de compte possible depuis l'app)
- [x] Seed idempotent : crée le compte `admin` / `admin` s'il n'existe aucun utilisateur ; `must_change_credentials = true` ; email vide
- [x] `middleware.ts` :
  - non connecté → `/login` (sauf `/login`, `/forgot-password`, `/reset-password`, assets, manifest)
  - connecté + `must_change_credentials` + `NODE_ENV=production` → `/setup-account`
- [x] Helper serveur `requireAdmin()` appelé dans **chaque** Server Action / Route Handler (le middleware ne suffit pas), qui applique aussi la règle du changement obligatoire en prod
- [x] Page `/login` fidèle à la maquette (erreurs inline, état chargement du bouton, limitation des tentatives)
- [x] Page `/setup-account` (prod) : nouvel identifiant (optionnel), email (obligatoire), nouveau mot de passe + confirmation (≥ 10 caractères, différent de `admin`) → met `must_change_credentials = false`, invalide les autres sessions
- [x] Page `/forgot-password` : saisie de l'identifiant ou de l'email → email avec lien ; message neutre dans tous les cas (« Si un compte existe, un email a été envoyé ») ; si aucun email n'est encore configuré, message expliquant de relancer le seed / contacter le responsable technique
- [x] Page `/reset-password?token=…` : nouveau mot de passe + confirmation → connexion
- [x] Template d'email (FR, couleurs de l'unité, texte brut + HTML)
- [ ] Section « Mon compte » dans Paramètres (plan 08) : changer email et mot de passe — **reporté au plan 08** (service `updateAccount` déjà prêt et testé)
- [x] Déconnexion (menu dans le header / SideNav)
- [x] Vitest configuré (`vitest.config.ts`), base `scout_wallet_test` sur le même conteneur `db`, `make init-test-db` / `make unittest`
- [x] `.github/workflows/pipeline_pull-request.yml` : lint, typecheck, tests (service Postgres)
- [x] README : `make init-project` puis http://localhost:3000

## Critères d'acceptation

- Dev : `make init-project` sur une machine vierge (Docker seul) → http://localhost:3000, connexion directe avec `admin` / `admin`, sans écran de changement.
- `make` sans argument affiche l'aide par sections.
- Prod : première connexion `admin` / `admin` → impossible d'accéder à autre chose que `/setup-account` tant que mot de passe + email ne sont pas définis (test).
- « Mot de passe oublié » → email reçu (visible dans Mailpit en dev) → lien valide une seule fois, expiré après 1 h.
- Une Server Action appelée sans session est refusée (test).

## Écarts et décisions prises en cours de route

- **Next.js 16.4** : `middleware.ts` est renommé `proxy.ts` (`src/proxy.ts`, runtime Node). Le proxy vérifie la session complète ; `requireAdmin()` reste la vraie garde.
- **`cacheComponents` désactivé** : application entièrement dynamique derrière authentification.
- **Conteneurs préfixés `sw-`** (`sw-app`, `sw-db`, `sw-minio`, `sw-mailpit`) et Postgres exposé sur **5433** : les noms `db` / `app` et le port 5432 sont déjà pris sur le poste de dev (autres projets). Le code est monté dans `/app` (HOME de l'utilisateur dans `/home/app`), `node_modules` et `.next` dans des volumes nommés.
- **Email requis par Better Auth** : le seed crée `admin@scout-wallet.invalid` (domaine réservé). Tant que l'email vaut `…@scout-wallet.invalid`, il est considéré comme « non configuré » (`isPlaceholderEmail`) : « Mot de passe oublié » l'explique, et `/setup-account` impose un vrai email.
- **Variable `ENFORCE_CREDENTIALS_CHANGE`** : vide = forcé seulement si `NODE_ENV=production`. Elle permet de tester le comportement prod (l'instance e2e la met à `true`, et le setup global Playwright passe réellement par `/setup-account`).
- **Limitation des tentatives** : limiteur mémoire maison (`src/server/rate-limit.ts`, 8 essais / 10 min par IP + identifiant), car les appels `auth.api.*` côté serveur ne passent pas par le rate limit HTTP de Better Auth.
- **Réinitialisation** : le lien pointe vers `/reset-password?token=…` (page maison). Better Auth consomme le jeton (usage unique, 1 h) et révoque toutes les sessions ; la page reconnecte ensuite automatiquement l'admin.
- **Tests e2e** : Playwright dans un conteneur dédié (`make e2e`), contre une instance `sw-app-e2e` et une base `scout_wallet_e2e` séparées de la base de dev.
- `make diagnostic` ajouté (lint + typecheck + tests).
