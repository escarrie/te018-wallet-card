# 04 — Accueil, fiche carte, recharge / débit, vente de produits

**Objectif** : le parcours quotidien de la caisse — scanner une carte, voir sa fiche, la recharger, vendre des produits.

**Dépendances** : 00, 02, 03 (et 07 pour le sélecteur d'activité — prévoir un mock si 07 n'est pas prêt).

## Maquettes liées

| Écran | Canvas | Fichier |
|---|---|---|
| 2 · Accueil / scan | [Main](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Main) | [`design/Main.dc.html`](../../design/Main.dc.html) |
| 3 · Fiche carte | [Carte](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Carte) | [`design/Carte.dc.html`](../../design/Carte.dc.html) |
| 4 · Recharge / débit | [Recharge](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Recharge) | [`design/Recharge.dc.html`](../../design/Recharge.dc.html) |
| 5 · Vente | [Vente](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Vente) | [`design/Vente.dc.html`](../../design/Vente.dc.html) |
| Carte inconnue | [CarteInconnue](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteInconnue) | [`design/CarteInconnue.dc.html`](../../design/CarteInconnue.dc.html) |
| Solde insuffisant | [SoldeInsuffisant](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-SoldeInsuffisant) | Vente, scénario `insuffisant` |
| Expire bientôt / expirée / hors ligne | [CarteBientot](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteBientot), [CarteExpiree](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteExpiree), [HorsConnexion](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-HorsConnexion) | Carte, scénarios `bientot` / `expiree` / `horsligne` |
| Succès | [VenteOK](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-VenteOK) | [`design/VenteOK.dc.html`](../../design/VenteOK.dc.html) |

Prototype jouable : https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#play-Main

## Routes

```
/                      accueil (Main)
/scan                  scan en cours
/cards/[id]            fiche carte
/cards/[id]/topup      recharge   (?mode=debit pour débit manuel)
/cards/[id]/sell       vente de produits
/cards/unknown?uid=…   carte inconnue
```

## Tâches

### Accueil
- [x] Header (logo, « Caisse de l'unité », compte connecté, accès Paramètres)
- [x] Bandeau « Activité en cours » + « Changer » (activité mémorisée par appareil, cf. plan 07)
- [x] Gros bouton « Scanner une carte » animé → `/scan`
- [x] Recherche par numéro gravé (`#042`) → fiche ou message « carte introuvable »
- [x] Raccourcis : Vendre une carte, Transfert, Produits, Tableau de bord, Historique, Activités

### Fiche carte
- [x] Carte en bois + numéro XXL + UID en petit, badges statut et gravure
- [x] Solde 60 px, dernière utilisation
- [x] Bandeaux d'alerte : expire dans X mois (si dernière transaction + durée − alerte ≤ maintenant), expirée, hors connexion
- [x] Actions selon le statut : Vendre, Recharger, Débiter, Transférer, Perdue, Clôturer ; désactivées hors ligne ; absentes si carte non active
- [x] Bloc jeune (nom, totem, section, « Modifier ») + contact parent (lien `tel:`)
- [x] 5 dernières transactions + « Tout voir » (historique filtré sur la carte)
- [x] Redirections : bloquée → écran alerte (plan 06), en stock → plan 05

### Recharge / débit
- [x] Onglets Recharger / Débiter, pavé numérique, montants rapides, motif optionnel (chips)
- [x] Aperçu Avant → Après ; erreur « le solde ne peut pas devenir négatif » sur débit
- [x] `opId` (UUID) généré à l'ouverture de l'écran, bouton désactivé pendant l'envoi
- [x] Écran de succès puis retour fiche

### Vente de produits
- [x] En-tête carte + solde + activité courante
- [x] Onglets catégories (ordre `sort_order`, couleur) filtrant les **produits de l'activité courante**
- [x] Grille produits (photo ou initiale, nom, prix), tap = +1, bouton − et compteur
- [x] Panier : total, nombre d'articles, solde restant ; si insuffisant : message « il manque X € », bouton « Recharger », paiement bloqué
- [x] Validation → service `sell` (prix recalculés côté serveur, jamais ceux du client)
- [x] Succès (VenteOK) avec nouveau solde, retour auto vers l'accueil/scan après quelques secondes

### Carte inconnue
- [x] Affiche l'UID, « Vendre une carte avec ce tag » (→ plan 05 pré-rempli) / « Scanner à nouveau »

## Critères d'acceptation

- Parcours scan → fiche → vente → succès en < 5 taps.
- Double-tap sur « Payer » = une seule transaction.
- Hors ligne : bannière visible, boutons Vendre/Recharger désactivés.
- Une carte bloquée / expirée / rendue n'affiche aucune action de vente ou recharge (et le serveur refuse).

## Écarts et décisions prises en cours de route

- **Tablette paysage / PC** (maquette TabletCaisse) : colonne « caisse » de 380 px (activité, scan, recherche, cartes récentes) à côté de l'accueil et de la fiche carte (`CaisseLayout`). À droite, l'accueil affiche les **opérations du jour** (la maquette montre directement une fiche, qui n'a de sens qu'après un scan).
- **Vente sur PC** (maquette TabletVente) : grille de produits + panier de 400 px ; la SideNav reste affichée (cohérence de navigation).
- **Sans activité choisie** : l'écran Vente demande d'en choisir une s'il existe des activités ouvertes ; sinon il propose tout le catalogue actif (vente sans `activity_id`).
- **Recharge / débit** : l'activité courante est aussi enregistrée (`transactions.activity_id`) pour la traçabilité de la caisse.
- **Idempotence côté client** : `opId` généré à l'ouverture de l'écran (`uuidv4()`), bouton désactivé pendant l'envoi ; le serveur déduplique (table `operations`).
- 🐞 **`crypto.randomUUID()` indisponible hors contexte sécurisé** (HTTP sur le réseau local) : repli `src/lib/uuid.ts` basé sur `crypto.getRandomValues`.
- **Bandeau hors connexion** : le bandeau global (layout) suffit ; les actions de la fiche, la recharge et la vente sont désactivées hors ligne.
- **Expire bientôt** : affiché si dernière transaction + durée − alerte ≤ maintenant (`computeExpiry`, paramètres lus dans `settings`), mois restants arrondis au supérieur.
- **Carte bloquée** : `/cards/[id]/blocked` affiche pour l'instant la fiche sans aucune action ; l'écran d'alerte complet (maquette CarteBloquee) arrive au plan 06. **Carte en stock** : fiche avec lien « Revendre cette carte » (plan 05).
- Liens préparés pour les plans suivants : `/cards/new` (05), `/cards/[id]/member` (05), `/transfer`, `/cards/[id]/block`, `/cards/[id]/close` (06), `/history?card=` (09).
- Libellés des transactions (`src/lib/transaction-label.ts`) réutilisables par l'historique (plan 09).
- Accueil : le bouton « Se déconnecter » provisoire est retiré (déconnexion dans Paramètres › Mon compte et dans la SideNav).
