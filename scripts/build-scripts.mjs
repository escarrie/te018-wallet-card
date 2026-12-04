// Compile les scripts de l'image de prod (migrations, seed, sauvegardes) en ESM autonomes.
import { build } from "esbuild";

await build({
  entryPoints: {
    migrate: "src/db/migrate.ts",
    seed: "src/db/seed.ts",
    backup: "src/scripts/backup.ts",
    "backup-restore": "src/scripts/backup-restore.ts",
    "backup-list": "src/scripts/backup-list.ts",
  },
  // `server-only` : export vide sous la condition react-server (comme `tsx --conditions=react-server`).
  conditions: ["react-server"],
  outdir: "dist-scripts",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: false,
  logLevel: "info",
  banner: {
    js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
  },
});
