#!/bin/sh
# Tâches quotidiennes (péremption des cartes) : à lancer par cron, ex. `5 3 * * * /opt/scout-wallet/scripts/run-daily-jobs.sh`.
# Variables : APP_URL (défaut http://localhost:3000), CRON_SECRET (obligatoire, lu dans .env s'il existe).
set -eu
DIR="$(cd "$(dirname "$0")/.." && pwd)"
if [ -z "${CRON_SECRET:-}" ] && [ -f "$DIR/.env" ]; then
  CRON_SECRET="$(grep -E '^CRON_SECRET=' "$DIR/.env" | tail -1 | cut -d= -f2-)"
fi
: "${CRON_SECRET:?CRON_SECRET manquant}"
APP_URL="${APP_URL:-http://localhost:3000}"
curl -fsS -X POST -H "Authorization: Bearer ${CRON_SECRET}" "${APP_URL}/api/cron/daily"
echo
