/** Fonctions pures des sauvegardes complètes (plan 18) : nom d'archive, rotation, manifeste, contrôles. */
import { z } from "zod";

export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_PREFIX = "scout-wallet";
const ARCHIVE_RE = /^([a-z-]+)-(\d{8})-(\d{6})\.tar\.gz(\.enc)?$/;

const pad = (n: number) => String(n).padStart(2, "0");

/** `scout-wallet-AAAAMMJJ-HHMMSS.tar.gz` (heure locale du conteneur, Europe/Brussels). */
export function backupFileName(now: Date, opts: { prefix?: string; encrypted?: boolean } = {}): string {
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${opts.prefix ?? BACKUP_PREFIX}-${date}-${time}.tar.gz${opts.encrypted ? ".enc" : ""}`;
}

/** Nom d'une archive produite par `backup` (sauvegarde normale ou de sécurité avant restauration). */
export function isBackupFile(name: string): boolean {
  const m = ARCHIVE_RE.exec(name);
  return !!m && m[1].startsWith(BACKUP_PREFIX);
}

export function isEncryptedBackup(name: string): boolean {
  return name.endsWith(".enc");
}

/** Archives plus anciennes que `keepDays` jours (rotation). Les fichiers étrangers sont ignorés. */
export function expiredBackups(files: { name: string; mtimeMs: number }[], keepDays: number, now: Date): string[] {
  const limit = now.getTime() - keepDays * 86_400_000;
  return files.filter((f) => isBackupFile(f.name) && f.mtimeMs < limit).map((f) => f.name);
}

export const manifestSchema = z.object({
  format: z.number().int(),
  createdAt: z.string(),
  app: z.object({ version: z.string() }),
  database: z.object({
    name: z.string(),
    lastMigration: z.object({ tag: z.string().nullable(), when: z.number() }).nullable(),
    tables: z.record(z.string(), z.number()),
  }),
  images: z.object({ storage: z.enum(["s3", "disk"]), count: z.number().int() }),
  /** Chemin dans l'archive → SHA-256 hexadécimal. */
  checksums: z.record(z.string(), z.string()),
});
export type BackupManifest = z.infer<typeof manifestSchema>;

/** Valide le JSON d'un manifeste. Lève une erreur FR si le format est inconnu. */
export function parseManifest(raw: string): BackupManifest {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error("Manifeste illisible (JSON invalide)");
  }
  const parsed = manifestSchema.safeParse(json);
  if (!parsed.success) throw new Error("Manifeste invalide");
  if (parsed.data.format > BACKUP_FORMAT_VERSION) {
    throw new Error(`Format d'archive ${parsed.data.format} inconnu : mettez l'application à jour`);
  }
  return parsed.data;
}

/** Écarts entre les sommes de contrôle attendues (manifeste) et celles des fichiers extraits. */
export function checksumMismatches(expected: Record<string, string>, actual: Record<string, string>): string[] {
  const problems: string[] = [];
  for (const [file, sum] of Object.entries(expected)) {
    if (!(file in actual)) problems.push(`${file} : manquant`);
    else if (actual[file] !== sum) problems.push(`${file} : somme de contrôle différente`);
  }
  for (const file of Object.keys(actual)) {
    if (!(file in expected)) problems.push(`${file} : absent du manifeste`);
  }
  return problems.sort();
}

export interface JournalEntry {
  tag: string;
  when: number;
}

/**
 * Une archive est restaurable si sa dernière migration est connue de l'application.
 * Sinon elle vient d'une version plus récente (migration inconnue) : refus.
 */
export function migrationCompatibility(
  archive: BackupManifest["database"]["lastMigration"],
  journal: JournalEntry[],
): { ok: true; pending: string[] } | { ok: false; reason: string } {
  if (!archive) return { ok: true, pending: journal.map((e) => e.tag) };
  const known = journal.find((e) => e.when === archive.when);
  if (!known) {
    return {
      ok: false,
      reason: `Archive d'une version plus récente de l'application (migration ${archive.tag ?? archive.when} inconnue)`,
    };
  }
  return { ok: true, pending: journal.filter((e) => e.when > archive.when).map((e) => e.tag) };
}

/** Nom de la base dans une URL PostgreSQL (sert de confirmation avant restauration). */
export function databaseNameFromUrl(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
}

/** Taille lisible (`1,2 Mo`). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  const units = ["Ko", "Mo", "Go"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString("fr-BE", { maximumFractionDigits: 1 })} ${units[i]}`;
}
