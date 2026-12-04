/**
 * Sauvegarde complète et restauration (plan 18).
 *
 * Archive `scout-wallet-AAAAMMJJ-HHMMSS.tar.gz` (option `.enc` si `BACKUP_ENCRYPTION_KEY`) :
 *   manifest.json   version du format, app, dernière migration, lignes par table, photos, SHA-256
 *   database.dump   pg_dump --format=custom --no-owner --no-privileges
 *   images/<clé>    photos produits (clé S3 ou chemin relatif à UPLOADS_DIR)
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "@/db/schema";
import {
  BACKUP_FORMAT_VERSION,
  BACKUP_PREFIX,
  backupFileName,
  checksumMismatches,
  databaseNameFromUrl,
  expiredBackups,
  isBackupFile,
  isEncryptedBackup,
  migrationCompatibility,
  parseManifest,
  type BackupManifest,
  type JournalEntry,
} from "@/lib/backup";
import { verifyBalances, type BalanceDiscrepancy } from "@/server/services/verify";
import { decryptBuffer, encryptBuffer } from "./crypto";
import type { PhotoStore } from "./photo-store";

export interface BackupOptions {
  databaseUrl: string;
  store: PhotoStore;
  backupDir: string;
  migrationsDir: string;
  appVersion: string;
  encryptionKey?: string;
  keepDays?: number;
  now?: Date;
  /** Préfixe du nom d'archive (sauvegarde de sécurité avant restauration). */
  prefix?: string;
  log?: (msg: string) => void;
}

const sha256 = (buf: Buffer) => createHash("sha256").update(buf).digest("hex");
const noop = () => {};

/** Lance une commande ; `stdoutFile` reçoit la sortie standard. Rejette avec stderr si le code ≠ 0. */
function run(cmd: string, args: string[], opts: { stdoutFile?: string } = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", opts.stdoutFile ? "pipe" : "ignore", "pipe"] });
    let stderr = "";
    child.stderr?.on("data", (d) => (stderr += d));
    let out: Promise<void> = Promise.resolve();
    if (opts.stdoutFile && child.stdout) {
      const chunks: Buffer[] = [];
      child.stdout.on("data", (d: Buffer) => chunks.push(d));
      out = new Promise((r) => child.stdout!.on("end", () => r()));
      out = out.then(() => writeFile(opts.stdoutFile!, Buffer.concat(chunks)));
    }
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`${cmd} a échoué (code ${code}) : ${stderr.trim()}`));
      out.then(resolve, reject);
    });
  });
}

export async function readJournal(migrationsDir: string): Promise<JournalEntry[]> {
  const raw = await readFile(path.join(migrationsDir, "meta", "_journal.json"), "utf8");
  const journal = JSON.parse(raw) as { entries: JournalEntry[] };
  return journal.entries.map(({ tag, when }) => ({ tag, when })).sort((a, b) => a.when - b.when);
}

async function databaseStats(databaseUrl: string, journal: JournalEntry[]) {
  const client = postgres(databaseUrl, { max: 1, onnotice: noop });
  try {
    const tables = await client<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`;
    const counts: Record<string, number> = {};
    for (const { tablename } of tables) {
      const [{ n }] = await client<
        { n: number }[]
      >`SELECT count(*)::int AS n FROM ${client("public")}.${client(tablename)}`;
      counts[tablename] = n;
    }
    const [migrationsTable] = await client`SELECT to_regclass('drizzle.__drizzle_migrations') AS t`;
    let lastMigration: BackupManifest["database"]["lastMigration"] = null;
    if (migrationsTable.t) {
      const [last] = await client<{ when: string }[]>`
        SELECT created_at::text AS when FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1`;
      if (last) {
        const when = Number(last.when);
        lastMigration = { when, tag: journal.find((e) => e.when === when)?.tag ?? null };
      }
    }
    return { tables: counts, lastMigration };
  } finally {
    await client.end();
  }
}

/** Fichiers d'un dossier, relatifs, avec des `/`. */
async function walk(root: string, dir = root): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(root, full)));
    else if (e.isFile()) out.push(path.relative(root, full).split(path.sep).join("/"));
  }
  return out;
}

/** Supprime les archives de plus de `keepDays` jours. */
export async function rotateBackups(backupDir: string, keepDays: number, now = new Date()): Promise<string[]> {
  const names = (await readdir(backupDir).catch(() => [] as string[])).filter(isBackupFile);
  const files = await Promise.all(
    names.map(async (name) => ({ name, mtimeMs: (await stat(path.join(backupDir, name))).mtimeMs })),
  );
  const expired = expiredBackups(files, keepDays, now);
  await Promise.all(expired.map((name) => unlink(path.join(backupDir, name))));
  return expired;
}

/** Crée l'archive complète (base + photos) et applique la rotation. */
export async function createBackup(
  opts: BackupOptions,
): Promise<{ file: string; manifest: BackupManifest; bytes: number }> {
  const log = opts.log ?? noop;
  const now = opts.now ?? new Date();
  const work = await mkdtemp(path.join(tmpdir(), "sw-backup-"));
  try {
    const checksums: Record<string, string> = {};

    log("▶ Base de données (pg_dump)");
    const dumpPath = path.join(work, "database.dump");
    await run("pg_dump", ["--format=custom", "--no-owner", "--no-privileges", `--dbname=${opts.databaseUrl}`], {
      stdoutFile: dumpPath,
    });
    checksums["database.dump"] = sha256(await readFile(dumpPath));

    log(`▶ Photos (${opts.store.kind === "s3" ? "S3/MinIO" : "disque"})`);
    const keys = await opts.store.list();
    for (const key of keys) {
      const body = await opts.store.get(key);
      const target = path.join(work, "images", key);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, body);
      checksums[`images/${key}`] = sha256(body);
    }

    const journal = await readJournal(opts.migrationsDir);
    const stats = await databaseStats(opts.databaseUrl, journal);
    const manifest: BackupManifest = {
      format: BACKUP_FORMAT_VERSION,
      createdAt: now.toISOString(),
      app: { version: opts.appVersion },
      database: { name: databaseNameFromUrl(opts.databaseUrl), ...stats },
      images: { storage: opts.store.kind, count: keys.length },
      checksums,
    };
    await writeFile(path.join(work, "manifest.json"), JSON.stringify(manifest, null, 2));

    await mkdir(opts.backupDir, { recursive: true });
    const name = backupFileName(now, { prefix: opts.prefix, encrypted: !!opts.encryptionKey });
    const file = path.join(opts.backupDir, name);
    const tarPath = path.join(work, "archive.tar.gz");
    const entries = ["manifest.json", "database.dump", ...(keys.length ? ["images"] : [])];
    await run("tar", ["-czf", tarPath, "-C", work, ...entries]);
    let archive: Buffer = await readFile(tarPath);
    if (opts.encryptionKey) archive = encryptBuffer(archive, opts.encryptionKey);
    // Écriture atomique : jamais d'archive à moitié écrite sous son nom définitif.
    await writeFile(`${file}.tmp`, archive);
    await rename(`${file}.tmp`, file);

    const removed = await rotateBackups(opts.backupDir, opts.keepDays ?? 30, now);
    if (removed.length) log(`▶ Rotation : ${removed.length} archive(s) supprimée(s)`);
    return { file, manifest, bytes: archive.length };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export interface InspectedBackup {
  dir: string;
  manifest: BackupManifest;
  pendingMigrations: string[];
  cleanup: () => Promise<void>;
}

/**
 * Déchiffre (si besoin), extrait et contrôle une archive : manifeste, sommes de contrôle,
 * compatibilité des migrations. Ne modifie rien. Lève une erreur FR en cas de problème.
 */
export async function inspectBackup(
  file: string,
  opts: Pick<BackupOptions, "migrationsDir" | "encryptionKey">,
): Promise<InspectedBackup> {
  const dir = await mkdtemp(path.join(tmpdir(), "sw-restore-"));
  const cleanup = () => rm(dir, { recursive: true, force: true });
  try {
    let archive: Buffer = await readFile(file).catch(() => {
      throw new Error(`Archive introuvable : ${file}`);
    });
    if (isEncryptedBackup(file)) {
      if (!opts.encryptionKey) throw new Error("Archive chiffrée : BACKUP_ENCRYPTION_KEY est requis");
      archive = decryptBuffer(archive, opts.encryptionKey);
    }
    const tarPath = path.join(dir, "archive.tar.gz");
    await writeFile(tarPath, archive);
    const content = path.join(dir, "content");
    await mkdir(content);
    await run("tar", ["-xzf", tarPath, "-C", content]).catch(() => {
      throw new Error("Archive corrompue (extraction impossible)");
    });
    const manifest = parseManifest(
      await readFile(path.join(content, "manifest.json"), "utf8").catch(() => {
        throw new Error("Archive invalide : manifest.json manquant");
      }),
    );
    const actual: Record<string, string> = {};
    for (const rel of await walk(content)) {
      if (rel === "manifest.json") continue;
      actual[rel] = sha256(await readFile(path.join(content, rel)));
    }
    const problems = checksumMismatches(manifest.checksums, actual);
    if (problems.length) throw new Error(`Archive corrompue :\n  - ${problems.join("\n  - ")}`);

    const compat = migrationCompatibility(manifest.database.lastMigration, await readJournal(opts.migrationsDir));
    if (!compat.ok) throw new Error(compat.reason);
    return { dir: content, manifest, pendingMigrations: compat.pending, cleanup };
  } catch (err) {
    await cleanup();
    throw err;
  }
}

/** Remplace tout le contenu de la base par le dump, en une seule transaction (rien n'est modifié en cas d'erreur). */
async function restoreDatabase(databaseUrl: string, dumpPath: string): Promise<void> {
  const prelude = [
    "DROP SCHEMA IF EXISTS drizzle CASCADE;",
    "DROP SCHEMA IF EXISTS public CASCADE;",
    "CREATE SCHEMA public;",
    "",
  ].join("\n");
  await new Promise<void>((resolve, reject) => {
    const psql = spawn("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", "--single-transaction", "-f", "-", databaseUrl], {
      stdio: ["pipe", "ignore", "pipe"],
    });
    const restore = spawn("pg_restore", ["--no-owner", "--no-privileges", "-f", "-", dumpPath], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    psql.stderr.on("data", (d) => (stderr += d));
    restore.stderr.on("data", (d) => (stderr += d));
    psql.stdin.write(prelude);
    restore.stdout.pipe(psql.stdin);
    let restoreCode: number | null = null;
    restore.on("close", (code) => (restoreCode = code));
    restore.on("error", reject);
    psql.on("error", reject);
    psql.on("close", (code) => {
      if (code !== 0 || restoreCode !== 0) {
        reject(new Error(`Restauration de la base impossible (aucune modification) : ${stderr.trim()}`));
      } else resolve();
    });
  });
}

export interface RestoreResult {
  safetyBackup: string;
  manifest: BackupManifest;
  appliedMigrations: string[];
  images: number;
  balances: { checked: number; discrepancies: BalanceDiscrepancy[] };
}

/**
 * Restaure une archive : contrôle → sauvegarde de sécurité de l'état actuel → base (transaction unique)
 * → migrations manquantes → photos → `verifyBalances()`.
 * La confirmation de l'utilisateur est à la charge de l'appelant (script CLI).
 */
export async function restoreBackup(file: string, opts: BackupOptions): Promise<RestoreResult> {
  const log = opts.log ?? noop;
  log(`▶ Contrôle de l'archive ${path.basename(file)}`);
  const inspected = await inspectBackup(file, opts);
  try {
    log("▶ Sauvegarde de sécurité de l'état actuel");
    const safety = await createBackup({ ...opts, prefix: `${BACKUP_PREFIX}-avant-restauration`, log: noop });
    log(`  ${safety.file}`);

    log("▶ Restauration de la base");
    await restoreDatabase(opts.databaseUrl, path.join(inspected.dir, "database.dump"));

    const client = postgres(opts.databaseUrl, { max: 1, onnotice: noop });
    try {
      if (inspected.pendingMigrations.length) log(`▶ Migrations : ${inspected.pendingMigrations.join(", ")}`);
      await migrate(drizzle(client), { migrationsFolder: opts.migrationsDir });

      log("▶ Restauration des photos");
      const keys = Object.keys(inspected.manifest.checksums)
        .filter((k) => k.startsWith("images/"))
        .map((k) => k.slice("images/".length));
      await opts.store.clear();
      for (const key of keys) await opts.store.put(key, await readFile(path.join(inspected.dir, "images", key)));

      log("▶ Vérification des soldes");
      const balances = await verifyBalances(drizzle(client, { schema }));
      return {
        safetyBackup: safety.file,
        manifest: inspected.manifest,
        appliedMigrations: inspected.pendingMigrations,
        images: keys.length,
        balances,
      };
    } finally {
      await client.end();
    }
  } finally {
    await inspected.cleanup();
  }
}

export interface BackupListEntry {
  name: string;
  bytes: number;
  createdAt: string | null;
  appVersion: string | null;
  error?: string;
}

/** Archives disponibles (plus récentes d'abord), avec la date et la version lues dans le manifeste. */
export async function listBackups(backupDir: string, encryptionKey?: string): Promise<BackupListEntry[]> {
  const names = (await readdir(backupDir).catch(() => [] as string[])).filter(isBackupFile).sort().reverse();
  const out: BackupListEntry[] = [];
  for (const name of names) {
    const file = path.join(backupDir, name);
    const { size } = await stat(file);
    const work = await mkdtemp(path.join(tmpdir(), "sw-list-"));
    try {
      let archive: Buffer = await readFile(file);
      if (isEncryptedBackup(name)) {
        if (!encryptionKey) throw new Error("chiffrée (clé absente)");
        archive = decryptBuffer(archive, encryptionKey);
      }
      await writeFile(path.join(work, "a.tar.gz"), archive);
      await run("tar", ["-xzf", path.join(work, "a.tar.gz"), "-C", work, "manifest.json"]);
      const manifest = parseManifest(await readFile(path.join(work, "manifest.json"), "utf8"));
      out.push({ name, bytes: size, createdAt: manifest.createdAt, appVersion: manifest.app.version });
    } catch (err) {
      out.push({ name, bytes: size, createdAt: null, appVersion: null, error: (err as Error).message });
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  }
  return out;
}
