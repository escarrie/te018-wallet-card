#!/bin/sh
# Tâches quotidiennes (péremption des cartes) via POST /api/cron/daily.
#   ./scripts/run-daily-jobs.sh            → une exécution immédiate (cron externe : `0 2 * * * …/run-daily-jobs.sh`)
#   ./scripts/run-daily-jobs.sh --loop     → attend 02:00 (Europe/Brussels) chaque jour (service `cron` du compose de prod)
# Variables : APP_URL (défaut http://localhost:3000), CRON_SECRET (obligatoire, lu dans .env s'il existe), RUN_AT (défaut 02:00).
set -eu
DIR="$(cd "$(dirname "$0")/.." && pwd)"
. "$DIR/scripts/lib-schedule.sh"
if [ -z "${CRON_SECRET:-}" ] && [ -f "$DIR/.env" ]; then
  CRON_SECRET="$(grep -E '^CRON_SECRET=' "$DIR/.env" | tail -1 | cut -d= -f2-)"
fi
: "${CRON_SECRET:?CRON_SECRET manquant}"
APP_URL="${APP_URL:-http://localhost:3000}"
RUN_AT="${RUN_AT:-02:00}"
[ "${1:-}" = "--loop" ] && LOOP=1

call_daily() {
  echo "▶ $(date '+%F %T') POST ${APP_URL}/api/cron/daily"
  if command -v curl >/dev/null 2>&1; then
    curl -fsS -X POST -H "Authorization: Bearer ${CRON_SECRET}" "${APP_URL}/api/cron/daily"
  else
    wget -qO- --header="Authorization: Bearer ${CRON_SECRET}" --post-data="" "${APP_URL}/api/cron/daily"
  fi
  echo
}
run_scheduled call_daily
