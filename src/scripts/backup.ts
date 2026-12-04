/** `make backup` / `node dist-scripts/backup.mjs` : archive complète (base + photos) dans BACKUP_DIR. */
import { formatBytes } from "@/lib/backup";
import { createBackup } from "@/server/backup/backup";
import { backupOptionsFromEnv } from "./backup-options";

createBackup(backupOptionsFromEnv())
  .then(({ file, manifest, bytes }) => {
    const rows = Object.values(manifest.database.tables).reduce((a, b) => a + b, 0);
    console.log(`✅ ${file} (${formatBytes(bytes)}) : ${rows} ligne(s), ${manifest.images.count} photo(s)`);
    console.log("⚠️  L'archive contient des données personnelles (contacts des parents) : à conserver en lieu sûr.");
    process.exit(0);
  })
  .catch((err) => {
    console.error(`❌ Sauvegarde impossible : ${(err as Error).message}`);
    process.exit(1);
  });
