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
- [ ] Header (logo, « Caisse de l'unité », compte connecté, accès Paramètres)
- [ ] Bandeau « Activité en cours » + « Changer » (activité mémorisée par appareil, cf. plan 07)
- [ ] Gros bouton « Scanner une carte » animé → `/scan`
- [ ] Recherche par numéro gravé (`#042`) → fiche ou message « carte introuvable »
- [ ] Raccourcis : Vendre une carte, Transfert, Produits, Tableau de bord, Historique, Activités

### Fiche carte
- [ ] Carte en bois + numéro XXL + UID en petit, badges statut et gravure
- [ ] Solde 60 px, dernière utilisation
- [ ] Bandeaux d'alerte : expire dans X mois (si dernière transaction + durée − alerte ≤ maintenant), expirée, hors connexion
- [ ] Actions selon le statut : Vendre, Recharger, Débiter, Transférer, Perdue, Clôturer ; désactivées hors ligne ; absentes si carte non active
- [ ] Bloc jeune (nom, totem, section, « Modifier ») + contact parent (lien `tel:`)
- [ ] 5 dernières transactions + « Tout voir » (historique filtré sur la carte)
- [ ] Redirections : bloquée → écran alerte (plan 06), en stock → plan 05

### Recharge / débit
- [ ] Onglets Recharger / Débiter, pavé numérique, montants rapides, motif optionnel (chips)
- [ ] Aperçu Avant → Après ; erreur « le solde ne peut pas devenir négatif » sur débit
- [ ] `opId` (UUID) généré à l'ouverture de l'écran, bouton désactivé pendant l'envoi
- [ ] Écran de succès puis retour fiche

### Vente de produits
- [ ] En-tête carte + solde + activité courante
- [ ] Onglets catégories (ordre `sort_order`, couleur) filtrant les **produits de l'activité courante**
- [ ] Grille produits (photo ou initiale, nom, prix), tap = +1, bouton − et compteur
- [ ] Panier : total, nombre d'articles, solde restant ; si insuffisant : message « il manque X € », bouton « Recharger », paiement bloqué
- [ ] Validation → service `sell` (prix recalculés côté serveur, jamais ceux du client)
- [ ] Succès (VenteOK) avec nouveau solde, retour auto vers l'accueil/scan après quelques secondes

### Carte inconnue
- [ ] Affiche l'UID, « Vendre une carte avec ce tag » (→ plan 05 pré-rempli) / « Scanner à nouveau »

## Critères d'acceptation

- Parcours scan → fiche → vente → succès en < 5 taps.
- Double-tap sur « Payer » = une seule transaction.
- Hors ligne : bannière visible, boutons Vendre/Recharger désactivés.
- Une carte bloquée / expirée / rendue n'affiche aucune action de vente ou recharge (et le serveur refuse).
