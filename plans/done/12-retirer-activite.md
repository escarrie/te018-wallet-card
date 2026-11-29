# 12 — Retirer l'activité en cours (+ Paramètres tablette / PC)

**Objectif** : pouvoir **retirer l'activité en cours** de l'appareil (fin du bar, appareil prêté…) sans en choisir une autre, via un petit badge **X rouge** sur le bandeau « Activité en cours ». Corriger aussi l'écran **Paramètres** en tablette / PC, qui affichait la version téléphone au lieu de la maquette `TabParametres`.

**Dépendances** : 07 (activités, cookie `activity_id`), 04 (accueil caisse), 08 (paramètres).

## Maquettes liées

- Bandeau « Activité en cours » des maquettes [Main](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Main) et [TabletCaisse](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabletCaisse) (pas de maquette pour le badge).
- [TabParametres](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabParametres) — [`design/TabParametres.dc.html`](../../design/TabParametres.dc.html)

## Tâches

- [x] Server Action `clearActivityAction` (`requireAdmin()` → suppression du cookie → `revalidatePath`)
- [x] Badge rond rouge « X » en haut à droite du bandeau (cible tactile ≥ 44 px, `aria-label` « Retirer l'activité en cours »), fonctionne sans JS (`<form action>`)
- [x] Après retrait : bandeau « Aucune activité choisie · Où vendez-vous ? » ; la vente de produits redemande l'activité
- [x] Paramètres ≥ 1024 px : panneau de contexte « Administration · Paramètres » + colonne de 680 px ; champs montant à largeur fixe (104 px) quel que soit le navigateur
- [x] Tests e2e (mobile, tablette, PC)

## Critères d'acceptation

- Avec une activité choisie, un appui sur le X la retire : l'accueil affiche « Aucune activité choisie », sans quitter la page.
- Les autres appareils (cookies différents) ne sont pas concernés.
- Sur PC, l'écran Paramètres suit `TabParametres` (panneau de contexte + colonne de 680 px).

## Écarts et décisions prises en cours de route

- Badge X : un `<form action={clearActivityAction}>` (Server Action) placé dans le coin du bandeau, avec un rond rouge de 22 px et une cible tactile de 44 px. Il fonctionne sans JS, on reste sur la page et le bandeau repasse à « Aucune activité choisie ». Seul le cookie de l'appareil est supprimé.
- Paramètres : page enveloppée dans `ScreenLayout` (panneau « Administration · Paramètres », note « Une modification ne s'applique qu'aux ventes et échéances futures. » en ton avertissement) et colonne `Page` de 680 px, au lieu de la colonne téléphone centrée. Champs montant : `w-[104px] max-w-[104px] shrink-0` + `size` sur l'input, pour qu'aucun navigateur ne les étire.
