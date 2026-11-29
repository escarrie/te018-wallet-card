# 08 — Catégories, produits, paramètres

**Objectif** : les écrans d'administration du catalogue et de l'application. **Pas d'écran de gestion des utilisateurs** (compte admin unique, cf. plan 01).

**Dépendances** : 00, 02.

## Maquettes liées

| Écran | Mobile | Tablette / desktop |
|---|---|---|
| Catégories | [Categories](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Categories) — [`design/Categories.dc.html`](../../design/Categories.dc.html) | [CategoriesDesk](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CategoriesDesk) — [`design/CategoriesDesk.dc.html`](../../design/CategoriesDesk.dc.html) |
| Produits | [Produits](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Produits) — [`design/Produits.dc.html`](../../design/Produits.dc.html) | [ProduitsDesk](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-ProduitsDesk) — [`design/ProduitsDesk.dc.html`](../../design/ProduitsDesk.dc.html) |
| Formulaire produit | [ProduitForm](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-ProduitForm) — [`design/ProduitForm.dc.html`](../../design/ProduitForm.dc.html) | (panneau latéral dans ProduitsDesk) |
| Paramètres | [Parametres](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Parametres) — [`design/Parametres.dc.html`](../../design/Parametres.dc.html) | idem, dans le layout SideNav |
| Liste vide | [ListeVide](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-ListeVide) | |

## Tâches

### Catégories
- [x] Liste ordonnée (pastille couleur + initiale, nom, nb produits), « + Nouvelle catégorie »
- [x] Réordonnancement drag & drop (`@dnd-kit/sortable`, compatible tactile) → `sort_order` en une action
- [x] Panneau d'édition : nom, couleur (palette prédéfinie de tokens), aperçu de l'onglet, Enregistrer / Supprimer
- [x] Suppression interdite si produits rattachés → proposer désactivation

### Produits
- [x] Liste filtrable (catégorie, actif/inactif, recherche), colonnes : photo, nom, catégorie, coût, prix, **marge calculée** (€ et %)
- [x] Formulaire : photo (changer, carrée, depuis l'appareil photo ou import), nom, catégorie, coût d'achat, prix de vente, marge en direct, interrupteur « Disponible à la vente »
- [x] « Supprimer » uniquement si jamais vendu ; sinon désactivation (historique conservé)
- [x] Upload : module `src/server/storage.ts` — S3/MinIO si `S3_ENDPOINT` défini, sinon disque local (`/data/uploads`, servi par une route) ; redimensionnement 512×512 WebP (`sharp`) ; validation type/taille
- [x] Saisie des montants en euros, stockage en centimes (`parseEuroToCents` testé : `1,50`, `1.5`, `2`)

### Paramètres
- [x] Prix de la carte, option gravure (+ affichage « Carte gravée X € au total »), montant rendu au retour
- [x] Péremption : durée en années (− / +), alerte en mois (− / +), texte explicatif
- [x] Argent dormant : seuil en mois (dashboard)
- [x] Validation Zod, `settings` versionnés (`updated_by`, `updated_at`)

### Mon compte (section en bas de Paramètres, sans maquette)
- [x] Modifier l'email (utilisé pour « Mot de passe oublié ») et l'identifiant
- [x] Changer le mot de passe (ancien + nouveau + confirmation)
- [x] Déconnexion

## Critères d'acceptation

- Réordonner les catégories change l'ordre des onglets dans l'écran Vente.
- Un produit désactivé disparaît de la vente mais reste dans l'historique et les stats.
- Changer le prix de la carte se reflète immédiatement dans le parcours de vente de carte.

## Écarts et décisions prises en cours de route

- **Couleurs des catégories** : clé de palette stockée en base (`blue`, `red`, `slate`, `amber`, `green`, `violet`), libellés et teintes dans `src/lib/catalog.ts` (palette de la maquette CategoriesDesk).
- **Mise en page** : < 1024 px = maquettes mobiles (édition de catégorie en feuille du bas, produit sur `/products/new` et `/products/[id]`) ; ≥ 1024 px = maquettes *Desk (liste + panneau d'édition latéral).
- **Produits** : filtre « Inactifs » et recherche ajoutés à la barre de catégories ; « Vendu dans les activités » (maquette ProduitsDesk) gère `activity_products` dès maintenant.
- **Supprimer un produit déjà vendu** : le bouton devient « Désactiver » (historique conservé) ; suppression définitive seulement s'il n'a jamais été vendu.
- **Photos** : `src/server/storage.ts` (S3/MinIO si `S3_ENDPOINT`, sinon disque `UPLOADS_DIR` servi par `/api/uploads/…` derrière `requireAdmin()`), recadrage 512×512 WebP avec `sharp`, 5 Mo max.
- **Paramètres** : « Argent dormant » réglable (− / +) alors que la maquette l'affiche en lecture seule ; la péremption se règle en années (stockée en mois).
- **Mon compte** : identifiant + email, changement de mot de passe (ancien vérifié, autres sessions fermées), déconnexion.
- `adminAction()` (`src/server/action-result.ts`) : enveloppe des Server Actions « RPC » (requireAdmin + erreurs métier/Zod traduites en FR).
- 🐞 **Bug corrigé (plan 02)** : sur une requête mono-table, Drizzle écrit `"id"` sans le nom de la table ; dans une sous-requête, la colonne visée devenait celle de la sous-requête. Conséquences : compteur de produits par catégorie toujours à 0, et **péremption calculée sur la date de création** au lieu de la dernière transaction. Colonnes qualifiées en dur + tests de non-régression.
- Tests e2e : client Postgres partagé entre specs (ne plus appeler `sql.end()` dans une spec).
- Le critère « l'ordre des catégories change les onglets de la Vente » est couvert côté service (`sellableProducts`) ; l'écran Vente arrive au plan 04.
