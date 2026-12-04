.DEFAULT_GOAL := help
.SILENT:
.PHONY: help init-project init-env init-db seed db-generate db-migrate db-studio db-reset db-backup \
	backup backup-restore backup-list \
	init-test-db unittest unittest-watch coverage tests e2e e2e-down pnpm-install pnpm-add \
	build build-no-cache start stop restart logs launch check-tag build-prod push-prod build-push-prod \
	lint lint-fix format typecheck hooks-install hooks-uninstall daily-jobs verify-balances diagnostic \
	nfc-bridge-build nfc-bridge nfc-bridge-check nfc-bridge-package

## Docker
APP_CONTAINER = sw-app
DB_CONTAINER = sw-db
COMPOSE = docker compose
DOCKER_REGISTRY ?= registry.escarrie.eu
DOCKER_IMAGE ?= scout-wallet
PROD_IMAGE_BASE = $(DOCKER_REGISTRY)/$(DOCKER_IMAGE)
PROD_IMAGE_LATEST = $(PROD_IMAGE_BASE):latest
PROD_IMAGE_TAGGED = $(PROD_IMAGE_BASE):$(TAG)

# `-it` uniquement si un terminal est attaché (CI, hooks, agents : `-i`)
TTY := $(shell [ -t 0 ] && echo "-it" || echo "-i")
EXEC = docker exec $(TTY) $(APP_CONTAINER)
EXEC_TEST = docker exec $(TTY) --env-file .env.test $(APP_CONTAINER)
PSQL = docker exec -i $(DB_CONTAINER) psql -U scout -d postgres -v ON_ERROR_STOP=1 -q

export USER_ID ?= $(shell id -u)
export GROUP_ID ?= $(shell id -g)

# Identifiants du registry (make push-prod) — depuis .env, surchargeables en ligne de commande
ifneq (,$(wildcard .env))
ESC_REGISTRY_USERNAME ?= $(shell grep -E '^ESC_REGISTRY_USERNAME=' .env 2>/dev/null | cut -d= -f2- | tr -d '\r')
ESC_REGISTRY_PASSWORD ?= $(shell grep -E '^ESC_REGISTRY_PASSWORD=' .env 2>/dev/null | cut -d= -f2- | tr -d '\r')
CRON_SECRET ?= $(shell grep -E '^CRON_SECRET=' .env 2>/dev/null | cut -d= -f2- | tr -d '\r')
endif
export ESC_REGISTRY_USERNAME ESC_REGISTRY_PASSWORD

# TAG= (recommandé) ou tag=
ifeq ($(origin TAG), undefined)
ifneq ($(tag),)
override TAG := $(tag)
export TAG
endif
endif

## 🎨 Couleurs
COLOR_RESET   = \033[0m
COLOR_INFO    = \033[32m
COLOR_COMMENT = \033[33m
COLOR_SECTION = \033[36m

## 🆘 Affiche cette aide
help:
	printf "${COLOR_COMMENT}Usage :${COLOR_RESET}\n"
	printf "  make [commande]\n\n"
	printf "${COLOR_COMMENT}Commandes disponibles :${COLOR_RESET}\n"
	awk ' \
		BEGIN { section = "" } \
		/^\#\# \[.*\]/ { \
			section = substr($$0, 5, length($$0) - 5); \
			printf "\n${COLOR_SECTION}🧩  %s${COLOR_RESET}\n", section; \
			next; \
		} \
		/^\#\# [^[]/ { \
			desc = substr($$0, 4); \
			next; \
		} \
		/^[a-zA-Z0-9][a-zA-Z0-9\-_\.@]*:/ { \
			cmd = substr($$1, 0, length($$1)-1); \
			if (desc != "") printf "  ${COLOR_INFO}%-20s${COLOR_RESET} %s\n", cmd, desc; \
			desc = ""; \
		} \
	' COLOR_SECTION=$(COLOR_SECTION) COLOR_RESET=$(COLOR_RESET) COLOR_INFO=$(COLOR_INFO) $(MAKEFILE_LIST)

## [Initialization]
## 🚀 Première installation : .env, build, démarrage, hooks, migrations, seed
init-project: init-env build start hooks-install init-db seed
	printf "${COLOR_INFO}Projet initialisé : http://localhost:3000 (admin / admin)${COLOR_RESET}\n"

## 📝 Crée .env depuis .env.example s'il n'existe pas
init-env:
	if [ ! -f .env ]; then \
		cp .env.example .env; \
		sed -i.bak "s/^USER_ID=.*/USER_ID=$$(id -u)/; s/^GROUP_ID=.*/GROUP_ID=$$(id -g)/" .env && rm -f .env.bak; \
		printf "${COLOR_INFO}.env créé. Vérifiez les variables.${COLOR_RESET}\n"; \
	else printf "${COLOR_INFO}.env existe déjà.${COLOR_RESET}\n"; fi

## 🛢️  Applique les migrations sur la base de dev (attend que l'app soit prête)
init-db:
	until docker exec $(APP_CONTAINER) test -d node_modules/drizzle-orm; do printf "."; sleep 2; done
	$(EXEC) pnpm db:migrate

## 🌱 Seed idempotent (compte admin, paramètres par défaut)
seed:
	$(EXEC) pnpm db:seed

## [Database]
## 🧬 Génère une migration Drizzle après modification du schéma
db-generate:
	$(EXEC) pnpm db:generate

## ⬆️  Applique les migrations
db-migrate:
	$(EXEC) pnpm db:migrate

## 🔎 Lance Drizzle Studio (https://local.drizzle.studio)
db-studio:
	$(EXEC) pnpm db:studio

## 💣 Réinitialise la base de dev (DEV UNIQUEMENT)
db-reset:
	printf "DROP DATABASE IF EXISTS scout_wallet WITH (FORCE);\nCREATE DATABASE scout_wallet;\n" | $(PSQL)
	$(EXEC) pnpm db:migrate
	$(EXEC) pnpm db:seed

## 💾 Sauvegarde la base de dev dans data/backups
db-backup:
	mkdir -p data/backups
	docker exec $(DB_CONTAINER) pg_dump -U scout -d scout_wallet -Fc > data/backups/scout_wallet-$$(date +%Y%m%d-%H%M%S).dump
	printf "${COLOR_INFO}Sauvegarde écrite dans data/backups${COLOR_RESET}\n"

## 🗄️  Sauvegarde complète (base + photos) dans data/backups
backup:
	$(EXEC) pnpm -s backup

## ♻️  Restaure une sauvegarde complète : make backup-restore FILE=data/backups/scout-wallet-….tar.gz
backup-restore:
	test -n "$(FILE)" || (printf "${COLOR_COMMENT}FILE requis : make backup-restore FILE=data/backups/…${COLOR_RESET}\n"; exit 1)
	docker exec -it $(APP_CONTAINER) pnpm -s backup:restore $(FILE) $(ARGS)

## 📋 Liste les sauvegardes disponibles
backup-list:
	$(EXEC) pnpm -s backup:list

## [Testing]
## 🛢️  (Re)crée la base de test scout_wallet_test et applique les migrations
init-test-db:
	printf "DROP DATABASE IF EXISTS scout_wallet_test WITH (FORCE);\nCREATE DATABASE scout_wallet_test;\n" | $(PSQL)
	$(EXEC_TEST) pnpm db:migrate

## 🧪 Lance les tests unitaires / intégration (Vitest)
unittest:
	$(EXEC_TEST) pnpm test

## 👀 Vitest en mode watch
unittest-watch:
	$(EXEC_TEST) pnpm test:watch

## 📊 Couverture de code
coverage:
	$(EXEC_TEST) pnpm test:coverage

## 🎭 Tests end-to-end Playwright (instance et base dédiées)
e2e:
	printf "DROP DATABASE IF EXISTS scout_wallet_e2e WITH (FORCE);\nCREATE DATABASE scout_wallet_e2e;\n" | $(PSQL)
	$(COMPOSE) --profile e2e up -d --force-recreate app-e2e
	printf "Attente de l'instance e2e"; until docker exec sw-app-e2e wget -qO- http://127.0.0.1:3000/login >/dev/null 2>&1; do printf "."; sleep 3; done; echo
	$(COMPOSE) --profile e2e run --rm e2e npx playwright test $(ARGS)

## 🛑 Arrête l'instance e2e
e2e-down:
	$(COMPOSE) --profile e2e stop app-e2e

## ✅ Lint + typecheck + tests unitaires + e2e
tests: lint typecheck init-test-db unittest e2e

## 🩺 Diagnostic complet (lint, typecheck, tests, vérification des soldes)
diagnostic: lint typecheck init-test-db unittest
	printf "${COLOR_INFO}Diagnostic OK${COLOR_RESET}\n"

## [Packages]
## 📦 Installe les dépendances dans le conteneur
pnpm-install:
	$(EXEC) pnpm install

## ➕ Ajoute un paquet : make pnpm-add PKG=nom [DEV=1]
pnpm-add:
	test -n "$(PKG)" || (printf "${COLOR_COMMENT}PKG est obligatoire${COLOR_RESET}\n" && exit 1)
	$(EXEC) pnpm add $(if $(DEV),-D,) $(PKG)

## [Docker]
## 🐳 Construit les images
build:
	$(COMPOSE) build

## Construit les images sans cache
build-no-cache:
	$(COMPOSE) build --no-cache

## ▶️  Démarre l'application en arrière-plan
start:
	$(COMPOSE) up -d

## ⏹️  Arrête l'application
stop:
	$(COMPOSE) down

## 🔁 Redémarre l'application
restart: stop start

## 📜 Suit les logs de l'application
logs:
	docker logs -f $(APP_CONTAINER)

## 💻 Ouvre un shell dans le conteneur de l'application
launch:
	docker exec -it $(APP_CONTAINER) sh

## [Docker Production]
## (interne) Vérifie que TAG est défini
check-tag:
ifndef TAG
	printf "${COLOR_COMMENT}TAG est obligatoire. Exemples :${COLOR_RESET}\n"; \
	printf "  make build-prod TAG=production-1\n"; \
	printf "  make build-push-prod TAG=production-1\n"; \
	exit 1
endif

## 🐳 Construit l'image de production sans cache (TAG requis)
build-prod: check-tag
	docker buildx build --no-cache --file Dockerfile --target prod --load --build-arg APP_VERSION=$(TAG) \
		-t $(PROD_IMAGE_LATEST) -t $(PROD_IMAGE_TAGGED) .

## 📤 Pousse l'image de production vers le registry (TAG requis, ESC_REGISTRY_*)
push-prod: check-tag
	test -n "$(ESC_REGISTRY_USERNAME)" || (printf "${COLOR_COMMENT}ESC_REGISTRY_USERNAME est requis (.env ou variable d'environnement).${COLOR_RESET}\n" && exit 1)
	test -n "$(ESC_REGISTRY_PASSWORD)" || (printf "${COLOR_COMMENT}ESC_REGISTRY_PASSWORD est requis (.env ou variable d'environnement).${COLOR_RESET}\n" && exit 1)
	echo "$(ESC_REGISTRY_PASSWORD)" | docker login $(DOCKER_REGISTRY) -u "$(ESC_REGISTRY_USERNAME)" --password-stdin
	docker push $(PROD_IMAGE_LATEST)
	docker push $(PROD_IMAGE_TAGGED)

## 🚀 Construit et pousse l'image de production (TAG requis)
build-push-prod: check-tag build-prod push-prod

## [Linting]
## 🧹 ESLint + Prettier (vérification)
lint:
	$(EXEC) pnpm lint
	$(EXEC) pnpm format:check

## 🔧 Corrige automatiquement (ESLint --fix + Prettier)
lint-fix:
	$(EXEC) pnpm lint --fix
	$(EXEC) pnpm format

## 💅 Formate le code (Prettier)
format:
	$(EXEC) pnpm format

## 🔠 Vérification des types (tsc --noEmit)
typecheck:
	$(EXEC) pnpm typecheck

## [Git Hooks]
## 🔗 Installe le hook pre-commit
hooks-install:
	if [ -d .git ]; then cp bin/git-hooks/pre-commit .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit; fi

## Supprime le hook pre-commit
hooks-uninstall:
	rm -f .git/hooks/pre-commit

## [Jobs]
## ⏰ Lance le job quotidien (péremption + alertes) à la main
daily-jobs:
	docker exec $(APP_CONTAINER) sh -c 'wget -qO- --header="Authorization: Bearer $$CRON_SECRET" --post-data="" http://127.0.0.1:3000/api/cron/daily'; echo

## ⚖️  Vérifie la cohérence des soldes (cache vs journal)
verify-balances:
	$(EXEC) pnpm verify-balances

## [NFC]
# Exécuté sur le Mac (hors Docker) : un conteneur n'a pas accès au lecteur USB. Nécessite `xcode-select --install`.
NFC_BRIDGE = data/nfc-bridge/nfc-bridge

$(NFC_BRIDGE): tools/nfc-bridge/main.swift tools/nfc-bridge/pcsc.c tools/nfc-bridge/pcsc.h
	mkdir -p $(dir $@)
	xcrun clang -O2 -Wall -c tools/nfc-bridge/pcsc.c -o $(dir $@)pcsc.o
	xcrun swiftc -O -import-objc-header tools/nfc-bridge/pcsc.h tools/nfc-bridge/main.swift $(dir $@)pcsc.o -framework PCSC -o $@

## 🔨 Compile la passerelle NFC (Mac, lecteur ACR122U)
nfc-bridge-build: $(NFC_BRIDGE)

## 📡 Lance la passerelle NFC : tape l'UID lu dans le navigateur (ARGS=--dry-run pour un essai)
nfc-bridge: $(NFC_BRIDGE)
	$(NFC_BRIDGE) $(ARGS)

## 🔎 Vérifie le lecteur NFC et l'autorisation Accessibilité
nfc-bridge-check: $(NFC_BRIDGE)
	$(NFC_BRIDGE) --check

## 📦 Construit les installateurs macOS / Windows (public/downloads, à commiter)
nfc-bridge-package:
	sh tools/nfc-bridge/package.sh
