# Spec — App de cartes NFC prépayées pour l'unité scoute

## Contexte

Webapp (PWA) **réservée aux animateurs/admins** d'une unité scoute pour gérer un porte-monnaie électronique sur des **cartes NFC en bois gravées**. Aucune interface pour les détenteurs de cartes.

- Chaque carte contient une puce **NXP NTAG213** (ISO 14443-3A). La carte ne stocke **que son UID** (numéro de série 7 octets, ex. `04:A3:5F:2B:7C:61:80`). Toute la logique (solde, historique) est **en base de données**.
- Chaque carte porte aussi un **numéro gravé lisible** (`#042`) qui sert de secours si le scan échoue.
- Les familles **gardent la carte d'année en année** et la rechargent en donnant de l'argent **en main propre** à un animateur, qui crédite la carte dans l'app.
- Objectif : **générer des revenus pour l'unité** (vente de cartes, gravure, marge sur produits, soldes reversés).
- **Connexion internet supposée disponible** (pas de mode hors-ligne). Le serveur est l'unique source de vérité.

## Stack imposée

- **Next.js** (App Router) + **TypeScript**, projet unique full-stack (Route Handlers / Server Actions)
- **PostgreSQL** + **Drizzle ORM** (ou Prisma)
- **Auth** : Better Auth (ou Auth.js), comptes email/mot de passe, rôles
- **UI** : Tailwind CSS + shadcn/ui, mobile-first
- **PWA** : manifest + service worker (installable en plein écran sur tablette caisse), **pas** de cache offline des données
- **Photos produits** : stockage S3-compatible (MinIO) via variable d'env, fallback disque local
- **Déploiement** : Dockerfile (Next.js `output: "standalone"`) + `docker-compose.yml` (app + Postgres)
- Validation : Zod. Tests : Vitest sur la logique métier (transactions, règles).

## Appareils & lecture NFC

| Appareil | Méthode |
|---|---|
| Téléphone / tablette Android avec NFC | **Web NFC** (`NDEFReader`, `event.serialNumber`) dans Chrome |
| PC, iPad, tablette sans NFC, ou caisse (recommandé) | **Lecteur USB 13,56 MHz en mode clavier (HID)** : il « tape » l'UID suivi d'Entrée |

À implémenter :
- Un composant/hook unique `useCardScanner()` qui :
  - utilise Web NFC si `"NDEFReader" in window`, sinon
  - écoute une saisie clavier rapide se terminant par Entrée (champ caché focalisé ou listener global, détection par vitesse de frappe pour distinguer d'une saisie humaine).
- **Normalisation de l'UID** dans une fonction pure testée : hex minuscules sans séparateurs. Gérer les variantes des lecteurs USB (séparateurs `:`/espaces, majuscules, **ordre d'octets inversé**, format **décimal**) — prévoir une option de config `READER_UID_FORMAT` (hex | hex-reversed | decimal | decimal-reversed).
- Fallback toujours disponible : **recherche manuelle par numéro gravé**.
- Message clair si NFC indisponible.

## Rôles

- **caisse** : scanner, consulter une carte, vendre des produits, recharger.
- **admin** : tout (création/vente de cartes, débit manuel, transfert, blocage, clôture, produits, catégories, paramètres, utilisateurs, tableau de bord, historique global).

## Règles métier

- Les cartes sont **vendues** (pas de caution) :
  - Prix de base : **3 €**
  - Option **gravure personnalisée** (nom et/ou totem) : **+2 €** → 5 €
- **Carte rendue** : **1 €** est rendu au détenteur. Le solde restant est **remboursé** ou **reversé à l'unité** (choix enregistré). Carte non gravée → retourne **en stock** (réattribuable). Carte gravée → **archivée**.
- **Départ d'un jeune de l'unité** : solde remboursé ou reversé à l'unité (choix enregistré).
- **Carte perdue** : blocage, puis vente d'une nouvelle carte au prix normal et **transfert gratuit** du solde de l'ancienne.
- **Péremption** : carte sans **aucune transaction pendant 2 ans** → statut `expired`, solde **reversé à l'unité**. Alerte aux admins **2 mois avant** l'échéance. Job planifié quotidien (cron interne ou route protégée appelée par un cron externe).
- **Le solde ne peut jamais être négatif.**
- Tous les montants en **centimes (integer)**, devise EUR.
- Tous les paramètres ci-dessus sont **réglables** dans un écran Paramètres (prix carte, prix gravure, montant rendu au retour, durée de péremption, délai d'alerte).

## Modèle de données (indicatif)

```
users            id, email, name, role (caisse|admin), active, created_at

members          id, first_name, last_name, totem?, section?,
                 parent_name?, parent_phone?, parent_email?,
                 active, left_at?, created_at
                 -- le « jeune » ; une carte lui est rattachée

cards            id (uuid), uid (unique, normalisé), number (unique, ex. 42),
                 status (in_stock|active|blocked|returned|expired),
                 engraved (bool), member_id?, balance_cents (cache),
                 last_used_at?, created_at

categories       id, name, color?, icon?, sort_order, active

products         id, category_id, name, cost_cents, price_cents,
                 image_url?, active, sort_order

transactions     id (uuid), card_id?, type, amount_cents (signé),
                 balance_after_cents?, user_id, related_card_id?,
                 payment_method? (cash|...), note?, created_at
                 -- journal en ajout seul, jamais modifié/supprimé

transaction_items  id, transaction_id, product_id, quantity,
                   unit_price_cents, unit_cost_cents   -- snapshot des prix

settings         key, value (json)
```

Types de transaction : `card_sale`, `engraving`, `topup`, `sale`, `manual_debit`, `transfer_out`, `transfer_in`, `card_return_refund` (le 1 €), `balance_refund`, `balance_to_unit`, `expiry_to_unit`, `adjustment`.

> Les revenus de l'unité (`card_sale`, `engraving`, `balance_to_unit`, `expiry_to_unit`) peuvent ne pas impacter le solde carte mais doivent être tracés pour la comptabilité.

## Intégrité des transactions (critique)

- Chaque opération qui touche un solde = **une transaction SQL** : mise à jour atomique du solde + insertion dans `transactions` (+ items).
- Débit atomique :
  ```sql
  UPDATE cards SET balance_cents = balance_cents - $amount, last_used_at = now()
  WHERE id = $id AND status = 'active' AND balance_cents >= $amount
  RETURNING balance_cents;
  -- 0 ligne → solde insuffisant ou carte inactive → rollback + erreur explicite
  ```
- **Transfert** : verrouiller les deux cartes dans un ordre déterministe (par id) pour éviter les deadlocks.
- **Idempotence** : le client génère un `id` (UUID) par opération ; un renvoi avec le même id ne crée pas de doublon (anti double-clic / retry réseau).
- `balance_cents` est un cache ; prévoir une commande/admin route de **vérification** qui recalcule depuis le journal et signale les écarts.
- Détection de suspicion : même carte débitée 2× en quelques secondes → flag visible dans l'historique.

## Écrans / fonctionnalités

1. **Connexion** admin.
2. **Accueil / scan** : gros bouton « Scanner une carte » (animation d'attente), recherche manuelle par numéro, raccourcis (Nouvelle carte, Transfert, Produits, Tableau de bord, Historique). Mode **caisse** plein écran sur tablette.
3. **Fiche carte** : numéro gravé en grand, UID en petit, statut, gravée oui/non, jeune rattaché (nom, totem, section), contact parent, solde en très grand, dernière utilisation, indicateur « expire dans X mois » si inactif. Actions selon rôle : Vendre, Recharger, Débiter, Transférer, Bloquer, Rendre/Clôturer. Historique des transactions de la carte.
4. **Recharge / débit manuel** : pavé numérique, montants rapides (5/10/20 €), motif optionnel, aperçu solde avant → après.
5. **Vente de produits** : filtres par catégorie, grille de produits (photo, nom, prix), tap pour ajouter / retirer, panier avec total et solde restant, blocage si solde insuffisant.
6. **Création / vente d'une carte** (étapes) : scanner tag vierge → UID + numéro gravé → infos du jeune + contact parent (ou sélection d'un membre existant) → option gravure (récap 3 € / 5 €) → recharge initiale optionnelle → total à encaisser → succès. Gérer « carte inconnue » depuis le scan → proposer la création. Gérer aussi la réattribution d'une carte `in_stock`.
7. **Transfert** : scanner source → scanner destination → montant ou « tout le solde » → récap → confirmation.
8. **Blocage** : motif (perdue, volée, autre). Une carte bloquée scannée → écran d'alerte + proposer le transfert vers une nouvelle carte.
9. **Rendre / clôturer une carte** : motif (carte rendue / départ de l'unité), récap (1 € si rendue + solde) ou option « reverser le solde à l'unité », confirmation, statut mis à jour.
10. **Catégories** : CRUD, couleur/icône, ordre (drag & drop).
11. **Produits** : liste filtrable (photo, nom, catégorie, coût, prix, marge calculée), CRUD avec upload photo, désactivation sans suppression.
12. **Paramètres** : prix carte, prix gravure, montant rendu au retour, durée de péremption, délai d'alerte.
13. **Utilisateurs** (admin) : CRUD, rôle, activation.
14. **Tableau de bord** : argent en circulation, cartes (actives / bloquées / en stock / expirées), cartes vendues, revenus cartes + gravures, ventes et marge (jour / période), top produits, répartition par catégorie, soldes reversés à l'unité, cartes proches de l'expiration, argent dormant (> 12 mois), transactions suspectes.
15. **Historique global** : liste filtrable (type, date, admin, carte), export CSV.

États à gérer partout : scan en cours, carte inconnue, carte bloquée / rendue / expirée, NFC indisponible, solde insuffisant, chargement, liste vide, succès (retour visuel fort), **hors connexion** (bannière visible, actions de vente/recharge désactivées tant que la connexion n'est pas revenue).

## Design

Les maquettes seront fournies séparément. En attendant : mobile-first, gros boutons tactiles, bon contraste (usage en extérieur), montants très lisibles, ambiance scoute moderne (verts forêt, beige/kraft). Versions tablette/desktop pour dashboard, historique, produits et catégories.

## Plan de livraison suggéré

1. Setup projet (Next.js, Drizzle, Postgres, Docker Compose, auth + rôles, seed admin).
2. Modèle de données + migrations + logique transactionnelle (services testés : vente, recharge, débit, transfert, clôture, péremption).
3. Scanner (`useCardScanner` Web NFC + lecteur USB clavier) + normalisation UID testée.
4. Flux carte : scan, fiche, création/vente, recharge, vente produits.
5. Transfert, blocage, clôture, réattribution.
6. Catégories, produits (upload photo), paramètres, utilisateurs.
7. Dashboard, historique + export CSV, job de péremption + alertes.
8. PWA (manifest, icônes, mode caisse plein écran) + Dockerfile de prod.

Commencer par l'étape 1–2 et me montrer le schéma de base de données avant d'aller plus loin.
