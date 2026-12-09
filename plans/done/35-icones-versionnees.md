# 35 — Favicon et icône d'écran d'accueil : noms versionnés

## Objectif
En prod, la favicon et l'icône de l'app sur l'écran d'accueil montraient encore l'ancien rond « TE018 » au lieu du logo de l'unité (plan 32).

## Dépendances
32, 34.

## Diagnostic
- Les fichiers du dépôt sont corrects (logo de l'unité). Le problème vient des caches côté appareil, car les noms de fichiers n'ont pas changé :
  - `/icons/icon-192.png`, `icon-512.png`, `maskable-512.png` et `apple-touch-icon.png` gardent les noms des anciennes icônes. Navigateur, cache « cache d'abord » du service worker et écran d'accueil réutilisent l'ancienne image.
  - La favicon avait **deux** liens : celui de Next avec une empreinte (`/favicon.ico?favicon.<hash>.ico`) et un `/favicon.ico` sans version ajouté dans `metadata.icons`. Ce dernier peut rester servi depuis le cache de favicons du navigateur.
- iOS fige l'icône d'écran d'accueil au moment de l'ajout. Seule une réinstallation (supprimer l'app de l'écran d'accueil puis « Ajouter à l'écran d'accueil ») la met à jour. Android (WebAPK Chrome) met l'icône à jour de lui-même quand l'URL des icônes du manifeste change, dans un délai qui peut aller jusqu'à un jour ou deux.

## Tâches
- [x] Icônes renommées : `public/icons/unite-192.png`, `unite-512.png`, `unite-maskable-512.png`, `unite-apple-180.png` (manifeste, `layout.tsx`, précache du service worker).
- [x] Service worker `v4` : purge des caches `shell-v3` et antérieurs.
- [x] Un seul lien favicon (celui de Next, versionné par empreinte du contenu).
- [x] `public/apple-touch-icon.png` : adresse interrogée par défaut par Safari.
- [x] E2E PWA : un seul lien favicon versionné, anciens noms en 404, icône Apple racine servie.

## Critères d'acceptation
- [x] Lint, typecheck, E2E PWA verts.

## Points à confirmer
- [ ] En prod (image `production-12` ou plus) : favicon correcte après rechargement ; icône d'écran d'accueil correcte après réinstallation sur iPhone/iPad, et après mise à jour automatique sur Android.
