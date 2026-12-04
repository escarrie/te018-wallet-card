/** Options des sauvegardes lues dans l'environnement (scripts `backup`, `backup:restore`, `backup:list`). */
import { env } from "@/env";
import type { BackupOptions } from "@/server/backup/backup";
import { configuredPhotoStore } from "@/server/backup/photo-store";

export function backupOptionsFromEnv(): BackupOptions {
  return {
    databaseUrl: env.DATABASE_URL,
    store: configuredPhotoStore(),
    backupDir: env.BACKUP_DIR,
    migrationsDir: process.env.MIGRATIONS_DIR ?? "./drizzle",
    appVersion: env.APP_VERSION,
    encryptionKey: env.BACKUP_ENCRYPTION_KEY,
    keepDays: env.BACKUP_KEEP_DAYS,
    log: (msg) => console.log(msg),
  };
}
