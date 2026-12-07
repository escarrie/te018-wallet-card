/**
 * Options ouvertes par le mode développeur (plan 27). Toute nouvelle option s'ajoute ici (liste affichée dans
 * Paramètres › Avancé) et dans le tableau du plan 27 ; son service appelle `requireDeveloperMode()`.
 */
export const DEVELOPER_OPTIONS = [
  {
    id: "product-merge",
    label: "Fusion de produits",
    where: "bouton « Fusionner dans un autre produit… » sur la fiche d'un produit.",
  },
] as const;
