import { describe, expect, it } from "vitest";
import {
  backupFileName,
  checksumMismatches,
  databaseNameFromUrl,
  expiredBackups,
  formatBytes,
  isBackupFile,
  migrationCompatibility,
  parseManifest,
} from "@/lib/backup";
import { decryptBuffer, encryptBuffer } from "@/server/backup/crypto";

const manifest = {
  format: 1,
  createdAt: "2026-12-04T12:00:00.000Z",
  app: { version: "production-3" },
  database: { name: "scout_wallet", lastMigration: { tag: "0005_x", when: 5 }, tables: { cards: 2 } },
  images: { storage: "disk", count: 0 },
  checksums: { "database.dump": "abc" },
};

describe("noms d'archive", () => {
  it("format AAAAMMJJ-HHMMSS, préfixe et suffixe .enc", () => {
    const d = new Date(2026, 0, 5, 3, 4, 9);
    expect(backupFileName(d)).toBe("scout-wallet-20260105-030409.tar.gz");
    expect(backupFileName(d, { encrypted: true })).toBe("scout-wallet-20260105-030409.tar.gz.enc");
    expect(backupFileName(d, { prefix: "scout-wallet-avant-restauration" })).toBe(
      "scout-wallet-avant-restauration-20260105-030409.tar.gz",
    );
  });

  it("reconnaît les archives et ignore le reste", () => {
    expect(isBackupFile("scout-wallet-20260105-030409.tar.gz")).toBe(true);
    expect(isBackupFile("scout-wallet-20260105-030409.tar.gz.enc")).toBe(true);
    expect(isBackupFile("scout-wallet-avant-restauration-20260105-030409.tar.gz")).toBe(true);
    expect(isBackupFile("scout-wallet-20260105-030409.tar.gz.tmp")).toBe(false);
    expect(isBackupFile("scout_wallet-20260105-030409.sql.gz")).toBe(false);
    expect(isBackupFile("autre-20260105-030409.tar.gz")).toBe(false);
  });
});

describe("rotation", () => {
  it("supprime les archives plus vieilles que la durée de conservation", () => {
    const now = new Date("2026-12-31T12:00:00Z");
    const day = 86_400_000;
    const files = [
      { name: "scout-wallet-20261101-030000.tar.gz", mtimeMs: now.getTime() - 31 * day },
      { name: "scout-wallet-20261202-030000.tar.gz", mtimeMs: now.getTime() - 29 * day },
      { name: "notes.txt", mtimeMs: now.getTime() - 90 * day },
    ];
    expect(expiredBackups(files, 30, now)).toEqual(["scout-wallet-20261101-030000.tar.gz"]);
  });
});

describe("manifeste", () => {
  it("valide un manifeste correct", () => {
    expect(parseManifest(JSON.stringify(manifest)).app.version).toBe("production-3");
  });
  it("refuse un JSON invalide, un schéma faux ou un format futur", () => {
    expect(() => parseManifest("{")).toThrow(/illisible/);
    expect(() => parseManifest(JSON.stringify({ format: 1 }))).toThrow(/invalide/);
    expect(() => parseManifest(JSON.stringify({ ...manifest, format: 2 }))).toThrow(/mettez l'application à jour/);
  });
});

describe("sommes de contrôle", () => {
  it("signale fichier manquant, en trop ou différent", () => {
    expect(checksumMismatches({ a: "1", b: "2" }, { a: "1", b: "2" })).toEqual([]);
    expect(checksumMismatches({ a: "1", b: "2" }, { a: "x", c: "3" })).toEqual([
      "a : somme de contrôle différente",
      "b : manquant",
      "c : absent du manifeste",
    ]);
  });
});

describe("compatibilité des migrations", () => {
  const journal = [
    { tag: "0000_a", when: 1 },
    { tag: "0001_b", when: 2 },
    { tag: "0002_c", when: 3 },
  ];
  it("archive à jour : rien à appliquer", () => {
    expect(migrationCompatibility({ tag: "0002_c", when: 3 }, journal)).toEqual({ ok: true, pending: [] });
  });
  it("archive plus ancienne : migrations manquantes listées", () => {
    expect(migrationCompatibility({ tag: "0000_a", when: 1 }, journal)).toEqual({
      ok: true,
      pending: ["0001_b", "0002_c"],
    });
    expect(migrationCompatibility(null, journal)).toEqual({ ok: true, pending: ["0000_a", "0001_b", "0002_c"] });
  });
  it("archive d'une version future : refus", () => {
    const res = migrationCompatibility({ tag: "0003_d", when: 4 }, journal);
    expect(res.ok).toBe(false);
  });
});

describe("divers", () => {
  it("nom de la base depuis l'URL", () => {
    expect(databaseNameFromUrl("postgres://u:p@db:5432/scout_wallet")).toBe("scout_wallet");
    expect(databaseNameFromUrl("postgres://u:p@db/scout_wallet_test?sslmode=disable")).toBe("scout_wallet_test");
  });
  it("taille lisible", () => {
    expect(formatBytes(512)).toBe("512 o");
    expect(formatBytes(30_377)).toBe("29,7 Ko");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5 Mo");
  });
  it("chiffrement aller-retour, clé fausse et données altérées refusées", () => {
    const plain = Buffer.from("données personnelles");
    const enc = encryptBuffer(plain, "clé-secrète-123");
    expect(decryptBuffer(enc, "clé-secrète-123")).toEqual(plain);
    expect(() => decryptBuffer(enc, "autre-clé-1234")).toThrow(/Déchiffrement impossible/);
    const altered = Buffer.from(enc);
    altered[altered.length - 1] ^= 1;
    expect(() => decryptBuffer(altered, "clé-secrète-123")).toThrow(/Déchiffrement impossible/);
    expect(() => decryptBuffer(Buffer.from("nimporte quoi"), "x")).toThrow(/invalide/);
  });
});
