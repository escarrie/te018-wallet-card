#!/bin/sh
# Sauvegarde complète (base + photos produits) en une archive, rotation des anciennes (plan 18).
#   ./scripts/run-database-backup.sh          → une sauvegarde immédiate
#   ./scripts/run-database-backup.sh --loop   → chaque jour à 03:00 (service `cron` du compose de prod)
# Variables : DATABASE_URL (obligatoire), BACKUP_DIR (défaut /backups), BACKUP_KEEP_DAYS (défaut 30),
#             BACKUP_ENCRYPTION_KEY (facultatif), RUN_AT (défaut 03:00).
set -eu
DIR="$(cd "$(dirname "$0")/.." && pwd)"
. "$DIR/scripts/lib-schedule.sh"
: "${DATABASE_URL:?DATABASE_URL manquant}"
export BACKUP_DIR="${BACKUP_DIR:-/backups}"
export BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
RUN_AT="${RUN_AT:-03:00}"
[ "${1:-}" = "--loop" ] && LOOP=1

backup() {
  echo "▶ $(date '+%F %T') sauvegarde complète → $BACKUP_DIR"
  node "$DIR/dist-scripts/backup.mjs"
}
run_scheduled backup
