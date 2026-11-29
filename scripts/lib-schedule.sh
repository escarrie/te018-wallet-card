#!/bin/sh
# Utilitaires des tâches planifiées (sourcés par run-daily-jobs.sh et run-database-backup.sh).

# Attend la prochaine occurrence de HH:MM (fuseau $TZ, Europe/Brussels dans l'image).
sleep_until() {
  at="$1"
  now=$(date +%s)
  target=$(date -d "$(date +%Y-%m-%d) ${at}:00" +%s)
  [ "$target" -le "$now" ] && target=$((target + 86400))
  echo "⏳ Prochaine exécution à ${at} (dans $(((target - now) / 60)) min)"
  sleep $((target - now))
}

# Lance « $@ » une fois, ou chaque jour à $RUN_AT si le premier argument est --loop.
run_scheduled() {
  if [ "${LOOP:-0}" = "1" ]; then
    while true; do
      sleep_until "${RUN_AT}"
      "$@" || echo "⚠️  Échec de la tâche (nouvel essai demain)"
    done
  else
    "$@"
  fi
}
