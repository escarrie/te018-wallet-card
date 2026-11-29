#!/bin/sh
# Sauvegarde PostgreSQL (pg_dump compressé), rotation des anciennes sauvegardes.
#   ./scripts/run-database-backup.sh          → une sauvegarde immédiate
#   ./scripts/run-database-backup.sh --loop   → chaque jour à 03:00 (service `cron` du compose de prod)
# Variables : DATABASE_URL (obligatoire), BACKUP_DIR (défaut /backups), BACKUP_KEEP_DAYS (défaut 30), RUN_AT (défaut 03:00).
set -eu
DIR="$(cd "$(dirname "$0")/.." && pwd)"
. "$DIR/scripts/lib-schedule.sh"
: "${DATABASE_URL:?DATABASE_URL manquant}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
RUN_AT="${RUN_AT:-03:00}"
[ "${1:-}" = "--loop" ] && LOOP=1

backup() {
  mkdir -p "$BACKUP_DIR"
  file="$BACKUP_DIR/scout_wallet-$(date +%Y%m%d-%H%M%S).sql.gz"
  echo "▶ $(date '+%F %T') pg_dump → $file"
  pg_dump --no-owner --no-privileges "$DATABASE_URL" | gzip -9 > "$file.tmp"
  mv "$file.tmp" "$file"
  find "$BACKUP_DIR" -name 'scout_wallet-*.sql.gz' -mtime +"$BACKUP_KEEP_DAYS" -delete
  echo "✔ $(du -h "$file" | cut -f1)"
}
run_scheduled backup
