// Garde-fou : les tests d'intégration ne doivent jamais tourner sur la base de dev.
const url = process.env.DATABASE_URL ?? "";
if (!url.includes("_test")) {
  throw new Error(`Les tests doivent utiliser une base *_test (DATABASE_URL=${url}). Lancez \`make unittest\`.`);
}
