#!/bin/sh
# Point d'entrée du conteneur : sh init.sh dev|staging|prod
set -e

env=$1

if [ "$env" = "dev" ]; then
    echo "▶ Installation des dépendances (si le lockfile a changé)"
    pnpm install --frozen-lockfile --prefer-offline
    echo "▶ Serveur de développement"
    exec pnpm dev
elif [ "$env" = "staging" ] || [ "$env" = "prod" ]; then
    echo "▶ Migrations"
    node dist-scripts/migrate.mjs
    echo "▶ Seed (idempotent)"
    node dist-scripts/seed.mjs
    echo "▶ Démarrage du serveur ($env)"
    exec /usr/bin/dumb-init -- node server.js
else
    echo "Environnement invalide : $env (attendu : dev | staging | prod)"
    exit 1
fi
