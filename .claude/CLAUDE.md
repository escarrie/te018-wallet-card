# CLAUDE.md — Scout Wallet (TE018)

Ce fichier guide Claude Code (et tout contributeur) dans ce dépôt. **Langue du projet : français** (UI, commentaires, commits, docs). Les identifiants de code restent en anglais.

## Le projet

PWA de **porte-monnaie électronique sur cartes NFC en bois** pour l'unité scoute **TE018 — Les Scouts de Châtelineau**. Elle sert **uniquement aux animateurs**, via **un seul compte admin**. Les détenteurs de cartes n'ont aucune interface.

- La carte (puce NTAG213) ne stocke **que son UID**. Le solde et l'historique sont **en base**, et le serveur est la seule source de vérité. Il n'y a pas de mode hors-ligne.
- Chaque carte porte un **numéro gravé** (`#042`) qui sert de secours si le scan échoue.
- Une famille achète la carte (3 €, 5 € gravée), la garde d'année en année et la recharge en espèces auprès d'un animateur.
- Les **activités** (points de vente : bar d'une section, souper, camp…) ont chacune leur liste de produits, et l'appareil choisit l'activité où il vend.
- Objectif : générer des revenus pour l'unité (vente de cartes, gravure, marge produits, soldes reversés, péremption).

**Stack** : Next.js (App Router) · TypeScript strict · PostgreSQL 16 · Drizzle ORM · Better Auth (plugin username) · Tailwind + shadcn/ui · Zod · Vitest · Nodemailer · S3/MinIO · Docker + Makefile.

## Documents de référence (à lire avant de coder)

| Fichier | Rôle |
|---|---|
| [`project.md`](../project.md) | Spécification fonctionnelle d'origine |
| [`plans/README.md`](../plans/README.md) | Index des plans, correspondance maquettes ↔ plans, **décisions qui priment sur `project.md`** |
| `plans/todo/NN-*.md` | Un plan par lot livrable (tâches cochables, critères d'acceptation) |
| [`design/`](../design/) | Copie locale des maquettes (`*.dc.html`, lecture seule) |
| Canvas Design | https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3 (lien direct vers un écran : `#artboard-<Nom>`, prototype : `#play-<Nom>`) |
| [`.claude/RESUME.md`](RESUME.md) | État d'avancement et reprise de session |

Ordre de priorité en cas de conflit : **décisions de `plans/README.md` > maquettes > `project.md`**.

## Décisions structurantes (résumé)

- **Un seul compte admin**, pas de rôles et pas d'écran de gestion des utilisateurs. Le seed crée `admin` / `admin`. **En prod**, le changement de mot de passe et la saisie de l'email sont imposés à la première connexion. En local/dev, rien n'est forcé.
- **Mot de passe oublié** : un email envoie un lien de réinitialisation (Mailpit en dev).
- **Couleurs de l'unité** : bleu `#1B3A8F` / `#2647B5`, rouge `#C8102E`. Le bois/kraft est réservé aux visuels de carte. Les tokens sont dans `plans/todo/00-design-system-ui.md`.
- **Activités** : à implémenter comme sur le design (plan 07).

## Règles métier non négociables

- **Montants en centimes (`integer`)**, devise EUR. Aucun `float` pour de l'argent. Affichage via `formatCents` (`13,50 €`).
- **Le solde ne peut jamais être négatif** : contrainte `CHECK` en base **et** débit atomique `UPDATE … WHERE balance_cents >= $amount RETURNING`.
- **Une opération = une transaction SQL** : mise à jour du solde + insertion dans `transactions` (+ `transaction_items`).
- **`transactions` est un journal en ajout seul** : jamais d'`UPDATE` ni de `DELETE`. Une erreur se corrige par une transaction `adjustment`.
- **Idempotence** : le client génère un UUID par opération, qui sert d'`id` de transaction. Un rejeu ne crée pas de doublon.
- **Transfert** : on verrouille les deux cartes (`FOR UPDATE`) **dans l'ordre de leur id**.
- **Prix recalculés côté serveur** au moment de la vente, avec un snapshot `unit_price_cents` / `unit_cost_cents`. On ne fait jamais confiance aux prix envoyés par le client.
- `cards.balance_cents` est un **cache**. `verifyBalances()` le recalcule depuis le journal.
- Les paramètres (prix carte, gravure, montant rendu, péremption, alerte, argent dormant) se lisent **dans `settings`**. Ils ne sont jamais codés en dur.
- **UID normalisé** : hex minuscules sans séparateur, via `normalizeUid()` (`READER_UID_FORMAT`).

## Commandes

Tout passe par `make`. **L'application tourne dans Docker** et on ne lance pas `pnpm` sur la machine hôte. Pour exécuter une commande dans le conteneur : `make launch`, puis la commande.

```bash
make                 # aide (liste des cibles par section)
make init-project    # première installation : .env, build, start, hooks, migrations, seed
make start | stop | restart | logs | launch
make db-generate     # générer une migration Drizzle après modification du schéma
make db-migrate      # appliquer les migrations
make seed            # seed idempotent (compte admin, paramètres par défaut)
make db-studio
make init-test-db && make unittest     # tests (base scout_wallet_test)
make lint | lint-fix | format | typecheck
make pnpm-add PKG=nom-du-paquet
make build-push-prod TAG=production-N  # image de prod vers le registry
```

URL locales : app http://localhost:3000 · Mailpit http://localhost:8025 · MinIO http://localhost:9001.

> Tant que le plan 01 n'est pas livré, ces cibles n'existent pas encore : elles sont spécifiées dans `plans/todo/01-setup-projet-auth.md`.

## Architecture du code (cible)

```
src/
  app/                 routes App Router (pages, Route Handlers, Server Actions co-localisées)
  components/          composants UI (ui/ = shadcn, le reste = composants métier)
  db/                  schema.ts (Drizzle), index.ts, seed.ts
  server/
    services/          logique métier transactionnelle (topup, sell, transfer, closeCard…)
    queries/           lectures (dashboard, historique)
    auth.ts            Better Auth + requireAdmin()
    storage.ts         S3/MinIO ou disque local
    mail.ts            Nodemailer
  lib/                 fonctions pures (uid.ts, money.ts…) — testées
  hooks/               useCardScanner, useOnlineStatus…
drizzle/               migrations SQL générées (versionnées, jamais modifiées après merge)
tests/                 Vitest (services sur vraie base Postgres, fonctions pures)
design/                maquettes (lecture seule)
plans/                 plans d'implémentation
```

Conventions :
- **Server Actions minces** : `requireAdmin()` → validation Zod → appel d'un service → `revalidatePath`. La logique métier vit dans `src/server/services/`, jamais dans les composants.
- **Chaque Server Action / Route Handler appelle `requireAdmin()`**. Le middleware ne suffit pas.
- Les erreurs métier sont typées (`InsufficientBalance`, `CardNotActive`…) et traduites en messages FR côté UI.
- Les écrans suivent les maquettes : avant de construire un écran, ouvrir le fichier `design/<Nom>.dc.html` correspondant (le tableau est dans `plans/README.md`).
- Mobile-first (390 px) **et responsive tablette** (768–1023 px portrait, ≥ 1024 px paysage) pour chaque écran, même sans maquette tablette (décision 9 de `plans/README.md`). Cibles tactiles ≥ 44 px, montants en `tabular-nums`.

## Gérer le dépôt au quotidien

### Cycle de vie d'un plan
1. Choisir le prochain plan dans `plans/todo/` en respectant l'ordre et les dépendances de `plans/README.md`.
2. **Le déplacer** dans `plans/doing/` (`git mv`) au démarrage. Un seul plan à la fois dans `doing/`.
3. Cocher les tâches (`- [x]`) au fil de l'eau, et noter dans le plan tout écart ou décision prise en cours de route.
4. Quand tous les critères d'acceptation sont vérifiés, le déplacer dans `plans/done/`.
5. Toute nouvelle fonctionnalité ou tout changement de périmètre passe par un **nouveau plan** `plans/todo/NN-nom.md` (même structure : objectif, dépendances, maquettes liées, tâches, critères d'acceptation), référencé dans `plans/README.md`.
6. Une décision qui contredit `project.md` s'ajoute à la section **Décisions** de `plans/README.md`.

### Git
- Branche par plan ou par fonctionnalité : `feat/02-modele-donnees`, `fix/…`, `chore/…`. On ne commite jamais directement sur `main`.
- Commits en français, style Conventional Commits : `feat(cartes): vente d'une carte gravée`, `fix(vente): bloque le double clic`, `chore(docker): …`.
- PR vers `main`. La CI (`pipeline_pull-request.yml`) doit être verte : lint, typecheck, tests.
- Un merge sur `main` construit et pousse l'image de prod (`pipeline_production.yml`).
- Le hook pre-commit (`make hooks-install`) lance lint et typecheck. On ne le contourne pas.
- Ne jamais commiter `.env`, `data/` ni de secrets.

### Base de données
- On modifie `src/db/schema.ts`, puis `make db-generate`, puis on relit le SQL généré avant de le commiter.
- **Une migration mergée ne se modifie plus.** Pour corriger, on crée une nouvelle migration.
- Une migration qui touche `transactions` ne doit jamais réécrire l'historique.

### Tests
- Tout service qui touche un solde a des tests sur une vraie base Postgres : solde insuffisant, idempotence, concurrence, cas nominal.
- Les fonctions pures (`normalizeUid`, `formatCents`, `parseEuroToCents`…) ont des tests unitaires exhaustifs.
- Avant de déclarer une tâche finie : `make lint && make typecheck && make unittest`.

### Maquettes
- `design/` est une **copie en lecture seule** du canvas. Si le design évolue, on re-télécharge les fichiers depuis le canvas plutôt que de les éditer à la main, puis on met à jour le tableau de correspondance de `plans/README.md`.

### Fin de session
- Mettre à jour [`.claude/RESUME.md`](RESUME.md) : plan en cours, ce qui est fait, ce qui reste, points bloquants et décisions en attente.
