# 34 — Logo : contourner le cache des anciennes icônes

## Objectif
En production, le rond « TE018 » restait visible à la place du logo de l'unité (plan 33) sur les appareils qui avaient déjà l'app.

## Dépendances
32, 33.

## Diagnostic
- `UnitLogo` (plan 33) affichait `/icons/icon-192.png`, le même nom que l'**ancienne** icône (le rond « TE018 »).
- Le service worker sert `/icons/` en « cache d'abord ». Les appareils qui avaient l'app ont l'ancien fichier dans le cache `shell-v2`, qui reste servi tant que le service worker `v3` (plan 32) n'a pas pris la main. Sur iPhone en mode app, la mise à jour du service worker peut tarder.
- Le déploiement reste manuel : le serveur doit aussi tirer la nouvelle image (`production-11` ou plus).

## Tâches
- [x] Logo servi depuis `public/brand/logo-te018-192.png` et `-512.png`, hors du dossier mis en cache par le service worker.
- [x] E2E PWA : le logo vient de `/brand/` et l'image se charge.

## Critères d'acceptation
- [x] Lint, typecheck, E2E PWA / design system / navigation verts (le test email d'`auth.spec` dépend de Mailpit, indisponible localement à cause d'un conflit de port).

## Points à confirmer
- [ ] En prod, après déploiement : le logo s'affiche sans vider le cache ni réinstaller l'app.
