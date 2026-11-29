// Génère les icônes PWA (placeholder « TE018 ») dans public/icons, rendues par Chromium (polices disponibles).
// Relancer après avoir fourni le vrai logo (SVG) :
//   docker compose --profile e2e run --rm --no-deps e2e node scripts/generate-icons.mjs [chemin/vers/logo.svg]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const BLUE = "#1B3A8F";
const RED = "#C8102E";

/** Logo rond : disque blanc, anneau bleu, liseré rouge intérieur, « TE018 ». `pad` = marge (icônes maskable). */
function placeholderSvg(size, { pad = 0, background = "none" } = {}) {
  const r = size / 2 - pad;
  const c = size / 2;
  const ring = r * 0.125;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="100%" height="100%" fill="${background}"/>
  <circle cx="${c}" cy="${c}" r="${r - ring / 2}" fill="#FFFFFF" stroke="${BLUE}" stroke-width="${ring}"/>
  <circle cx="${c}" cy="${c}" r="${r - ring - r * 0.054}" fill="none" stroke="${RED}" stroke-width="${r * 0.108}"/>
  <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-weight="800" font-size="${r * 0.43}" fill="${BLUE}">TE018</text>
</svg>`;
}

const source = process.argv[2] ? await readFile(process.argv[2], "utf8") : null;
const browser = await chromium.launch();
const page = await browser.newPage();
await mkdir("public/icons", { recursive: true });
const targets = [
  { file: "icon-192.png", size: 192, pad: 0, background: "none" },
  { file: "icon-512.png", size: 512, pad: 0, background: "none" },
  // Zone de sécurité maskable : 80 % centraux → marge de 10 %, fond bleu de l'unité.
  { file: "maskable-512.png", size: 512, pad: 51, background: BLUE },
  { file: "apple-touch-icon.png", size: 180, pad: 12, background: BLUE },
];
for (const t of targets) {
  const svg = source ?? placeholderSvg(t.size, t);
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${t.size}px;height:${t.size}px}</style>${svg}`,
  );
  await writeFile(`public/icons/${t.file}`, await page.screenshot({ omitBackground: true }));
  console.log(`public/icons/${t.file}`);
}
await browser.close();
