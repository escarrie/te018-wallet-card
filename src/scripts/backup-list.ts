/** `make backup-list` : archives disponibles (date, taille, version). */
import { env } from "@/env";
import { formatBytes } from "@/lib/backup";
import { listBackups } from "@/server/backup/backup";

listBackups(env.BACKUP_DIR, env.BACKUP_ENCRYPTION_KEY)
  .then((list) => {
    if (!list.length) console.log(`Aucune sauvegarde dans ${env.BACKUP_DIR}`);
    for (const b of list) {
      const date = b.createdAt
        ? new Date(b.createdAt).toLocaleString("fr-BE", { timeZone: "Europe/Brussels" })
        : "date inconnue";
      const info = b.error ? `⚠️  ${b.error}` : `version ${b.appVersion}`;
      console.log(`${b.name}  ${date}  ${formatBytes(b.bytes).padStart(9)}  ${info}`);
    }
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
