/**
 * `make backup-restore FILE=…` / `node dist-scripts/backup-restore.mjs <archive> [--yes]`
 * Remet l'application dans l'état de l'archive (base + photos), après confirmation et sauvegarde de sécurité.
 */
import { createInterface } from "node:readline/promises";
import { formatCents } from "@/lib/money";
import { databaseNameFromUrl } from "@/lib/backup";
import { inspectBackup, restoreBackup } from "@/server/backup/backup";
import { backupOptionsFromEnv } from "./backup-options";

async function main() {
  const args = process.argv.slice(2);
  const yes = args.includes("--yes");
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("Usage : backup-restore <archive.tar.gz> [--yes]");
  const opts = backupOptionsFromEnv();
  const dbName = databaseNameFromUrl(opts.databaseUrl);

  // Contrôle préalable (rien n'est modifié) pour afficher le contenu avant de demander confirmation.
  const inspected = await inspectBackup(file, opts);
  const { manifest } = inspected;
  await inspected.cleanup();
  const rows = Object.values(manifest.database.tables).reduce((a, b) => a + b, 0);
  console.log(`Archive du ${new Date(manifest.createdAt).toLocaleString("fr-BE", { timeZone: "Europe/Brussels" })}`);
  console.log(`  version ${manifest.app.version}, ${rows} ligne(s), ${manifest.images.count} photo(s)`);
  console.log(
    `  cartes : ${manifest.database.tables.cards ?? 0}, opérations : ${manifest.database.tables.transactions ?? 0}`,
  );

  if (!yes) {
    if (process.env.NODE_ENV === "production" || !process.stdin.isTTY) {
      throw new Error("Restauration refusée sans --yes (production ou terminal non interactif)");
    }
    console.log(`\n⚠️  TOUT le contenu actuel de « ${dbName} » et des photos sera remplacé.`);
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`Tapez le nom de la base (${dbName}) pour confirmer : `);
    rl.close();
    if (answer.trim() !== dbName) throw new Error("Confirmation incorrecte : restauration annulée");
  }

  const res = await restoreBackup(file, opts);
  console.log(`✅ Restauration terminée : ${res.images} photo(s)`);
  if (res.appliedMigrations.length) console.log(`   migrations appliquées : ${res.appliedMigrations.join(", ")}`);
  console.log(`   sauvegarde de sécurité : ${res.safetyBackup}`);
  const { checked, discrepancies } = res.balances;
  if (!discrepancies.length) console.log(`✅ Soldes cohérents avec le journal (${checked} carte(s))`);
  for (const d of discrepancies) {
    console.log(`⚠️  #${d.number} : cache ${formatCents(d.cachedCents)} ≠ journal ${formatCents(d.journalCents)}`);
  }
  console.log("ℹ️  Redémarrez l'application (service `app`) pour repartir sur des connexions propres.");
  return discrepancies.length ? 3 : 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`❌ ${(err as Error).message}`);
    process.exit(1);
  });
