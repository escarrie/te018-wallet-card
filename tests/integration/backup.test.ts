import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { CreateBucketCommand, DeleteBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { asc } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { freshDb, makeCard, op } from "../helpers/fixtures";
import { db } from "@/db";
import { cards, transactions } from "@/db/schema";
import { createBackup, inspectBackup, restoreBackup, type BackupOptions } from "@/server/backup/backup";
import { diskPhotoStore, s3PhotoStore, type PhotoStore } from "@/server/backup/photo-store";
import { topup } from "@/server/services/balance";

let admin: string;
let work: string;

beforeEach(async () => {
  admin = await freshDb();
  work = await mkdtemp(path.join(tmpdir(), "sw-backup-test-"));
});
afterEach(async () => {
  await rm(work, { recursive: true, force: true });
});

function options(store: PhotoStore, extra: Partial<BackupOptions> = {}): BackupOptions {
  return {
    databaseUrl: process.env.DATABASE_URL!,
    store,
    backupDir: path.join(work, "backups"),
    migrationsDir: "./drizzle",
    appVersion: "test",
    ...extra,
  };
}

async function snapshot() {
  const cardRows = await db
    .select({ id: cards.id, balance: cards.balanceCents, status: cards.status })
    .from(cards)
    .orderBy(asc(cards.number));
  const txRows = await db.select({ id: transactions.id }).from(transactions).orderBy(asc(transactions.id));
  return { cards: cardRows, transactions: txRows.map((t) => t.id) };
}

async function storeContent(store: PhotoStore) {
  const out: Record<string, string> = {};
  for (const key of await store.list()) out[key] = (await store.get(key)).toString("base64");
  return out;
}

/** Sauvegarde → modifications (opération, nouvelle carte, photos) → restauration → état identique. */
async function roundTrip(store: PhotoStore) {
  const card = await makeCard(admin, 1500);
  await store.put("products/a.webp", Buffer.from("photo-a"));
  await store.put("products/b.webp", Buffer.from("photo-b"));
  const before = await snapshot();
  const photosBefore = await storeContent(store);

  const { file, manifest } = await createBackup(options(store));
  expect(manifest.images.count).toBe(2);
  expect(manifest.database.tables.cards).toBe(1);
  expect(manifest.database.lastMigration?.tag).toBeTruthy();

  await topup({ cardId: card.cardId, amountCents: 500 }, op(admin));
  await makeCard(admin, 200);
  await store.put("products/c.webp", Buffer.from("photo-c"));
  await store.put("products/a.webp", Buffer.from("modifiée"));
  expect(await snapshot()).not.toEqual(before);

  const res = await restoreBackup(file, options(store));
  expect(await snapshot()).toEqual(before);
  expect(await storeContent(store)).toEqual(photosBefore);
  expect(res.balances.discrepancies).toEqual([]);
  expect(res.balances.checked).toBe(1);
  expect(res.images).toBe(2);
  expect(path.basename(res.safetyBackup)).toMatch(/^scout-wallet-avant-restauration-\d{8}-\d{6}\.tar\.gz$/);

  // La sauvegarde de sécurité contient bien l'état modifié (2 cartes, 3 photos).
  const safety = await inspectBackup(res.safetyBackup, { migrationsDir: "./drizzle" });
  expect(safety.manifest.database.tables.cards).toBe(2);
  expect(safety.manifest.images.count).toBe(3);
  await safety.cleanup();
}

/** Réécrit une archive après avoir modifié son contenu extrait. */
async function tamper(file: string, edit: (dir: string) => Promise<void>) {
  const dir = path.join(work, "tamper");
  await rm(dir, { recursive: true, force: true });
  execFileSync("mkdir", ["-p", dir]);
  execFileSync("tar", ["-xzf", file, "-C", dir]);
  await edit(dir);
  const out = path.join(work, "backups", "scout-wallet-20260101-000000.tar.gz");
  execFileSync("tar", ["-czf", out, "-C", dir, "."]);
  return out;
}

describe("sauvegarde complète et restauration", () => {
  it("stockage disque : la restauration remet base et photos dans l'état de l'archive", async () => {
    await roundTrip(diskPhotoStore(path.join(work, "uploads")));
  });

  const minio = process.env.MINIO_TEST_ENDPOINT;
  it.skipIf(!minio)("stockage S3/MinIO : même aller-retour", async () => {
    const bucket = `sw-backup-test-${Date.now()}`;
    const cfg = {
      endpoint: minio!,
      region: "us-east-1",
      bucket,
      accessKey: process.env.MINIO_TEST_ACCESS_KEY ?? "scout",
      secretKey: process.env.MINIO_TEST_SECRET_KEY ?? "scout-minio-123",
      pathStyle: true,
    };
    const client = new S3Client({
      endpoint: cfg.endpoint,
      region: cfg.region,
      forcePathStyle: true,
      credentials: { accessKeyId: cfg.accessKey, secretAccessKey: cfg.secretKey },
    });
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
    const store = s3PhotoStore(cfg);
    try {
      await roundTrip(store);
    } finally {
      await store.clear();
      await client.send(new DeleteBucketCommand({ Bucket: bucket }));
    }
  });

  it("archive corrompue (somme de contrôle fausse) → refus sans rien modifier", async () => {
    const store = diskPhotoStore(path.join(work, "uploads"));
    await makeCard(admin, 1000);
    await store.put("products/a.webp", Buffer.from("photo-a"));
    const { file } = await createBackup(options(store));
    const bad = await tamper(file, async (dir) => {
      await writeFile(path.join(dir, "images/products/a.webp"), "falsifiée");
    });
    await makeCard(admin, 300);
    const before = await snapshot();

    await expect(restoreBackup(bad, options(store))).rejects.toThrow(/somme de contrôle différente/);
    expect(await snapshot()).toEqual(before);
    expect(await storeContent(store)).toEqual({ "products/a.webp": Buffer.from("photo-a").toString("base64") });

    // Archive tronquée : extraction impossible.
    const truncated = path.join(work, "backups", "scout-wallet-20260101-000001.tar.gz");
    await writeFile(truncated, (await readFile(file)).subarray(0, 200));
    await expect(restoreBackup(truncated, options(store))).rejects.toThrow(/corrompue/);
    expect(await snapshot()).toEqual(before);
  });

  it("archive d'une version future (migration inconnue) → refus", async () => {
    const store = diskPhotoStore(path.join(work, "uploads"));
    const { file } = await createBackup(options(store));
    const future = await tamper(file, async (dir) => {
      const manifest = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8"));
      manifest.database.lastMigration = { tag: "9999_future", when: 4_102_444_800_000 };
      await writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest));
    });
    await expect(restoreBackup(future, options(store))).rejects.toThrow(/version plus récente/);
  });

  it("chiffrement : archive .enc restaurable avec la clé, refusée sans ou avec une mauvaise clé", async () => {
    const store = diskPhotoStore(path.join(work, "uploads"));
    await makeCard(admin, 700);
    const key = "une-phrase-secrète-assez-longue";
    const { file } = await createBackup(options(store, { encryptionKey: key }));
    expect(file).toMatch(/\.tar\.gz\.enc$/);
    expect((await readFile(file)).subarray(0, 4).toString()).toBe("SWBK");

    await expect(inspectBackup(file, { migrationsDir: "./drizzle" })).rejects.toThrow(/BACKUP_ENCRYPTION_KEY/);
    await expect(
      inspectBackup(file, { migrationsDir: "./drizzle", encryptionKey: "mauvaise-clé-123" }),
    ).rejects.toThrow(/Déchiffrement impossible/);
    const before = await snapshot();
    await makeCard(admin, 100);
    const res = await restoreBackup(file, options(store, { encryptionKey: key }));
    expect(await snapshot()).toEqual(before);
    expect(res.safetyBackup).toMatch(/\.enc$/);
  });
});
