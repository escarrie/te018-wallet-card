# 23 — Barre de navigation mobile et installation de la web app

**Objectif** : deux demandes du 07/12/2026.
1. **Revoir la navigation sur téléphone** : une barre d'onglets fixe en bas de l'écran, à la place de la navigation actuelle (aucune nav sous 768 px, seulement l'icône Paramètres de l'en-tête).
2. **Un bouton dans Paramètres pour installer la web app** (PWA) sur l'appareil.

**Dépendances** : 00 (design system, `SideNav`), 08 (Paramètres), 10 (PWA, manifeste, service worker).

**Maquettes** : aucune nouvelle. La barre reprend les couleurs de la [SideNav](../../design/SideNav.dc.html) (fond `primary-strong`, item actif blanc) et le design system (plan 00). Le bloc « Application » suit les sections de [Parametres](../../design/Parametres.dc.html).

## Règles retenues

### Barre de navigation du bas (< 768 px)
- 5 emplacements : **Caisse · Cartes · Activités · Tableau de bord · Plus**. « Plus » ouvre une feuille (bottom sheet) avec **Produits, Catégories, Historique, Paramètres** et **Se déconnecter**.
- Même source de liens que la SideNav : `NAV_LINKS` et `isActive` sortent de `side-nav.tsx` vers un module partagé (`src/components/nav-links.ts`). L'onglet « Plus » est actif quand la page courante est l'une de ses entrées.
- Badge de péremption sur « Tableau de bord », comme sur la SideNav.
- Hauteur 64 px + `env(safe-area-inset-bottom)` (iPhone avec barre d'accueil). Cibles ≥ 44 px, libellés courts sous les icônes.
- **Masquée sur les écrans de tâche**, qui ont déjà un bouton retour et souvent une barre d'action fixe en bas : vente de produits, recharge / débit, vente d'une carte (`/cards/new`), transfert, blocage, clôture, réattribution. La liste vit dans une fonction pure `shouldShowBottomNav(pathname)`, testée.
- Ailleurs, le contenu reçoit un `padding-bottom` égal à la hauteur de la barre, pour qu'aucun bouton ni aucune ligne ne reste caché dessous.
- À partir de 768 px, rien ne change : la SideNav reste (décision 9).
- L'icône « Paramètres » de l'en-tête mobile (`app-header.tsx`) disparaît sous 768 px quand la barre est affichée (doublon avec « Plus »).

### Installer la web app
- Bloc **« Application »** dans Paramètres, visible en mobile et en tablette :
  - **Chrome / Edge / Android** : bouton « Installer l'application », qui déclenche l'invite native mémorisée depuis l'évènement `beforeinstallprompt`.
  - **iPhone / iPad (Safari)** : pas d'invite possible. On affiche les étapes « Partager → Sur l'écran d'accueil », avec l'icône de partage.
  - **Déjà installée** (`display-mode: standalone` ou `navigator.standalone`) : « Application installée ✓ », sans bouton.
  - **Navigateur sans installation** (Firefox desktop…) : courte explication, sans bouton.
- `beforeinstallprompt` n'est émis qu'une fois, tôt dans la vie de la page : on l'écoute dans un fournisseur monté par le layout `(app)` (`InstallPromptProvider`), et non dans la page Paramètres. On écoute aussi `appinstalled` pour passer à l'état « installée ».
- La page publique `/s/` ne propose jamais l'installation (plan 20).

## Points à confirmer

- [ ] Les 4 onglets directs (Caisse, Cartes, Activités, Tableau de bord) : par défaut ceux-là, le reste dans « Plus ».
- [ ] Masquer la barre sur les écrans de tâche : par défaut oui (sinon elle se superpose au panier et au pavé numérique).

## Tâches

### Navigation
- [ ] `src/components/nav-links.ts` : `NAV_LINKS`, `isActive`, et la répartition onglets directs / « Plus ». `SideNav` l'importe sans changer de comportement
- [ ] `src/lib/navigation.ts` : `shouldShowBottomNav(pathname)` (pure), testée
- [ ] `src/components/bottom-nav.tsx` (client) : barre fixe `md:hidden`, `aria-label="Navigation principale"`, `aria-current="page"`, badge, safe area
- [ ] Feuille « Plus » (composant shadcn `Sheet` ou `Drawer`) : liens, déconnexion (`logoutAction`), fermeture au changement de page et à la touche Échap, focus piégé
- [ ] `src/app/(app)/layout.tsx` : monter `BottomNav` et le `padding-bottom` conditionnel
- [ ] `app-header.tsx` : retirer l'icône Paramètres sous 768 px quand la barre est visible
- [ ] Vérifier chaque écran en 390 px : rien ne passe sous la barre (listes, boutons « Enregistrer », pied de page des paramètres)

### Installation
- [ ] `src/components/install-prompt.tsx` : `InstallPromptProvider` (capte `beforeinstallprompt` et `appinstalled`) et le hook `useInstallPrompt()` → `{ state: "available" | "ios" | "installed" | "unsupported", install() }`
- [ ] Détection pure et testée (`src/lib/pwa.ts`) : `detectInstallState({ standalone, userAgent, hasPrompt })`
- [ ] `settings/page.tsx` : bloc « Application » avec les 4 états
- [ ] Vérifier que le manifeste (plan 10) remplit les critères d'installation de Chrome (icônes 192/512, `start_url`, service worker actif)

### Tests
- [ ] Unitaires : `shouldShowBottomNav`, `isActive` (onglets et « Plus »), `detectInstallState`
- [ ] E2E mobile 390 : naviguer par la barre vers chaque onglet, ouvrir « Plus » et aller dans Historique, vérifier que la barre est absente sur la vente de produits ; en tablette, vérifier qu'elle n'existe pas
- [ ] E2E : bloc « Application » visible dans Paramètres (état « non pris en charge » sous Playwright, simulation de `beforeinstallprompt` pour l'état « disponible »)
- [ ] `make lint && make typecheck && make unittest`

## Critères d'acceptation

- [ ] Sur téléphone, toutes les rubriques sont accessibles depuis la barre du bas en un ou deux gestes, l'onglet actif est visible et le badge de péremption s'affiche.
- [ ] La barre ne cache aucun contenu et disparaît sur les écrans de tâche.
- [ ] Rien ne change en tablette et sur PC.
- [ ] Le bouton de Paramètres installe la web app sur Android / Chrome, et iPhone affiche les instructions. Une fois installée, Paramètres l'indique.
