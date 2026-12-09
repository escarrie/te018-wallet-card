# 33 — Logo de l'unité dans les écrans

## Objectif
Remplacer partout dans l'app le rond provisoire « TE018 » par le logo de l'unité (celui de te018.be, déjà utilisé pour l'icône au plan 32).

## Dépendances
32 (icône locale dans `public/icons/`).

## Maquettes liées
Aucune nouvelle. Le logo était un placeholder dans toutes les maquettes.

## Tâches
- [x] `UnitLogo` (`src/components/brand.tsx`) affiche `/icons/icon-192.png` (≤ 96 px) ou `/icons/icon-512.png`, sur un disque blanc : l'intérieur du logo est transparent et il apparaît sur des blocs bleus.
- [x] Écrans concernés (tous via `UnitLogo`) : connexion / mot de passe oublié / réinitialisation / configuration du compte, en-tête de la caisse, menu latéral (tablette / PC), page publique du solde, page hors connexion.
- [x] Texte alternatif conservé : « Logo de l'unité TE018 ».

## Critères d'acceptation
- [x] Lint, typecheck, E2E auth / design system / navigation / PWA / lien carte / caisse / zones sûres verts sur mobile, tablette et PC.

## Décisions et écarts
- Le nom « Caisse TE018 » (titres, emails, manifeste) n'est pas un logo et reste inchangé.
- Le liseré bleu / rouge (`BrandStripe`) reste : c'est une couleur d'unité, pas le logo.
