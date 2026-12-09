# 32 — Icône de l'app et du site : logo de l'unité

## Objectif
Utiliser le logo officiel de l'unité (celui de te018.be) comme icône de l'app installée et du site (favicon), à la place du rond « TE018 » provisoire.

## Dépendances
10 (PWA).

## Maquettes liées
Aucune.

## Tâches
- [x] Logo téléchargé depuis `https://te018.be/wp-content/uploads/2018/01/cropped-512x512460-192x192.png` (192 px) et sa version d'origine 512 px (`cropped-512x512460.png`), stockés en local dans `public/icons/`.
- [x] `icon-192.png` = fichier 192 px d'origine ; `icon-512.png` = fichier 512 px d'origine (fond transparent).
- [x] `apple-touch-icon.png` (180 px) sur fond blanc : iOS remplit la transparence en noir.
- [x] `maskable-512.png` : logo réduit à 400 px (zone sûre de 80 %) sur fond blanc, pour les icônes rondes / carrées d'Android.
- [x] `src/app/favicon.ico` : 16, 32 et 48 px.
- [x] Service worker : `VERSION` passe à `v3` pour vider le cache des anciennes icônes (`/icons/` est servi en cache d'abord).

## Critères d'acceptation
- [x] Manifeste et `apple-touch-icon` inchangés (mêmes chemins), E2E PWA verts.

## Décisions et écarts
- Le logo de l'en-tête dans l'app (`UnitLogo`, rond bleu / rouge « TE018 ») n'est pas modifié : la demande porte sur l'icône.
- Une app déjà installée sur l'écran d'accueil d'un iPhone garde l'ancienne icône tant qu'on ne la réinstalle pas.
