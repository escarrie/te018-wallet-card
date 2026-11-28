// Compile les scripts exécutés au démarrage de l'image de prod (migrations, seed) en ESM autonomes.
import { build } from "esbuild";

await build({
  entryPoints: { migrate: "src/db/migrate.ts", seed: "src/db/seed.ts" },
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
