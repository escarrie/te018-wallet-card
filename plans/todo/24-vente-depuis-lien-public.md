# 24 — Vendre depuis le lien public de la carte (animateur connecté)

**Objectif** (demande du 07/12/2026) : quand un animateur **connecté** scanne une carte avec son téléphone et que le lien public s'ouvre (`/s/<jeton>`, plan 20), la page affiche un bouton **« Vendre »** qui ouvre la vente de produits sur cette carte, avec **l'activité en cours de l'appareil**. C'est le moyen le plus simple de vendre depuis un iPhone, qui ne peut pas lire l'UID en Web NFC.

**Dépendances** : 13 (le scan ouvre la vente, `scanHref`), 20 (page publique, jeton), 12 (activité de l'appareil).

**Maquettes** : aucune. Le bouton suit le design system (bouton primaire pleine largeur, 52 px), sous le bloc du solde.

## Règles retenues

- La page reste publique. Elle lit la session **facultativement** (`getSession()`, jamais `requireAdmin()`, qui redirigerait les familles vers la connexion).
- **Visiteur sans session** : la page reste strictement identique à aujourd'hui (aucun bouton, aucun indice qu'une interface admin existe).
- **Animateur connecté** (session valide, et pas en attente du changement d'identifiants en prod) :
  - carte **active** → bouton « Vendre » vers `scanHref(card)` (`/cards/<id>/sell`), avec en dessous « Activité : Bar Pionniers » ou « Tout le catalogue » (activité de l'appareil, cookie `activity_id`). Un lien secondaire « Changer » mène aux activités ;
  - lien secondaire **« Voir la fiche »** (`cardHref(card)`) ;
  - carte bloquée ou expirée → pas de « Vendre », seulement « Voir la fiche ».
- L'**id de la carte n'est jamais envoyé à un visiteur anonyme** : on le résout avec une query dédiée `getCardRefByPublicToken(token)`, appelée uniquement quand la session est valide. `getPublicCardView` ne change pas.
- La vente elle-même ne change pas : `sell` vérifie toujours l'activité ouverte, les produits autorisés et le solde côté serveur.
- La limite de débit et les en-têtes (`no-store`, `noindex`, `no-referrer`) restent appliqués. Comme la réponse dépend désormais de la session, on vérifie qu'aucun cache (Next, service worker, proxy) ne la partage.

### Contraintes à documenter
- **iPhone** : la carte ouvre le lien dans **Safari**. Une web app installée sur l'écran d'accueil a ses propres cookies : l'animateur doit donc être connecté **dans Safari**, sinon le bouton n'apparaît pas. À expliquer dans l'aide de Paramètres.
- **Android** : sans la PWA au premier plan, le lien s'ouvre dans Chrome, qui partage la session avec la PWA installée.

## Points à confirmer

- [ ] Un lien discret « Se connecter » en bas de la page publique, pour un animateur non connecté : par défaut **non** (les familles n'ont pas à voir d'accès admin).
- [ ] Ajouter aussi « Recharger » à côté de « Vendre » : par défaut non, la fiche y donne accès.

## Tâches

- [ ] `src/server/queries/public-card.ts` : `getCardRefByPublicToken(token)` → `{ id, status } | null` (carte en stock → null, comme la page neutre)
- [ ] `src/server/auth.ts` : petit helper `getAdminSessionOrNull()` (session valide et identifiants à jour, sinon null), testé
- [ ] `src/app/s/[token]/page.tsx` : bloc « Actions animateur » conditionnel (Vendre / Voir la fiche / activité courante)
- [ ] Vérifier que `src/proxy.ts` laisse passer `/s/` avec ou sans session, et que le service worker n'en met rien en cache
- [ ] Retour depuis la vente : le bouton retour mène à la fiche (comportement actuel de la vente), la confirmation de vente revient à l'accueil caisse
- [ ] Responsive : 390 px et tablette

### Tests
- [ ] Intégration : `getCardRefByPublicToken` (jeton inconnu, carte en stock, carte active)
- [ ] E2E : sans session, aucun bouton et aucun id de carte dans le HTML ; connecté avec une activité ouverte, « Vendre » ouvre la vente avec les produits de l'activité, puis la vente aboutit ; carte bloquée → seulement « Voir la fiche »
- [ ] `make lint && make typecheck && make unittest`

## Critères d'acceptation

- [ ] Un animateur connecté qui ouvre le lien d'une carte active vend en un geste, avec l'activité de son appareil.
- [ ] Une famille voit exactement la même page qu'avant, sans aucune donnée supplémentaire.
- [ ] Mobile 390 px et tablette vérifiés.
