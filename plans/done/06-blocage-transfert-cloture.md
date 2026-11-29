# 06 — Blocage, carte perdue, transfert, clôture

**Objectif** : gérer le cycle de fin de vie d'une carte : blocage, remplacement d'une carte perdue avec transfert gratuit, transfert libre entre cartes, restitution / départ.

**Dépendances** : 04, 05 (le remplacement réutilise la vente de carte).

## Maquettes liées

| Écran | Canvas | Fichier |
|---|---|---|
| 7.1 Blocage | [Blocage](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Blocage) | [`design/Blocage.dc.html`](../../design/Blocage.dc.html) |
| 7.2 Carte bloquée scannée | [CarteBloquee](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteBloquee) | [`design/CarteBloquee.dc.html`](../../design/CarteBloquee.dc.html) |
| 7.3 Nouvelle carte + transfert gratuit | [CartePerdue](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CartePerdue) | [`design/CartePerdue.dc.html`](../../design/CartePerdue.dc.html) |
| 7.4 Transfert : destination | [Transfert1](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Transfert1) | [`design/Transfert1.dc.html`](../../design/Transfert1.dc.html) |
| 7.5 Transfert : montant + récap | [Transfert2](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Transfert2) | [`design/Transfert2.dc.html`](../../design/Transfert2.dc.html) |
| 8 Rendre / clôturer | [Restitution](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Restitution) | [`design/Restitution.dc.html`](../../design/Restitution.dc.html) |
| Carte en stock (résultat d'un retour) | [CarteRestituee](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteRestituee) | [`design/CarteRestituee.dc.html`](../../design/CarteRestituee.dc.html) |

Prototype : https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#play-Blocage

## Routes

```
/cards/[id]/block
/cards/[id]/blocked        alerte carte bloquée (affichée aussi au scan)
/cards/[id]/replace        nouvelle carte + transfert gratuit
/transfer?from=&to=        transfert (étapes source → destination → montant)
/cards/[id]/close
```

## Tâches

### Blocage
- [x] Récap carte (numéro, jeune, solde conservé)
- [x] Motif (Perdue / Volée / Autre) + précision optionnelle, texte d'explication
- [x] Service `blockCard` → statut `blocked`, `blocked_at`, `blocked_by`
- [x] Après blocage : proposer directement « Remplacer la carte »

### Carte bloquée scannée
- [x] Écran d'alerte rouge « Aucune vente n'est possible. Ne rendez pas la carte au jeune. »
- [x] Infos : motif, date/heure, auteur, solde récupérable
- [x] Actions : « Nouvelle carte + transfert », « Voir la fiche », « Fermer »
- [x] Déclenché par `resolveCard` (plan 03) quand le statut est `blocked`

### Remplacement d'une carte perdue (7.3)
- [x] Étapes visibles : 1 carte bloquée (solde conservé) → 2 vendre une nouvelle carte (standard / gravée, infos jeune et parent reprises) → 3 transfert gratuit du solde
- [x] Total à encaisser = prix de la nouvelle carte uniquement
- [x] « Scanner la nouvelle carte » → vente (service `sellCard`) puis `transfer(all)` — **dans une seule transaction SQL** (service composite `replaceLostCard`)
- [x] L'ancienne carte reste `blocked`, solde à 0, `card_assignments` clôturé (`end_reason = lost`)

### Transfert
- [x] Étape source (scan ou numéro), étape destination (scan ou numéro), indicateur 1/2/3
- [x] Montant : « Tout le solde » ou « Autre montant » (pavé)
- [x] Récap source avant/après, destination avant/après, mention transfert gratuit
- [x] Règles : source `active` ou `blocked` ; destination `active` ; source ≠ destination ; montant ≤ solde
- [x] Service `transfer` (verrous ordonnés par id), lignes `transfer_out` / `transfer_in` liées par `related_card_id` et `group_id`

### Rendre / clôturer
- [x] Motif : « Carte rendue » (1 € rendu) / « Départ de l'unité »
- [x] Destination du solde : « Rembourser au détenteur » / « Reverser à l'unité »
- [x] Récap dynamique : reprise de la carte 1,00 €, solde remboursé, reversé à l'unité, **total à rendre en espèces**, destinataire (jeune ou parent)
- [x] Message sur le sort de la carte : non gravée → retour en stock ; gravée → archivée
- [x] Service `closeCard` ; si départ : `members.active = false`, `left_at`
- [x] Succès → fiche de la carte dans son nouvel état (CarteRestituee si en stock)

## Critères d'acceptation

- Carte perdue avec 8,40 € → nouvelle carte vendue 3 €, solde 8,40 € transféré, ancienne carte bloquée à 0 €, un seul encaissement de 3 €.
- Clôture d'une carte non gravée rendue avec 13,50 € remboursés → 14,50 € à rendre, carte `in_stock`, réattribuable.
- Transferts concurrents croisés sans deadlock (test du plan 02).

## Écarts et décisions prises en cours de route

- Service composite `replaceLostCard` (`src/server/services/replace.ts`) : `sellCardTx` + `transferTx(all)` + clôture de l'attribution (`lost`) dans **une** transaction SQL, même `group_id`, idempotent. L'ancienne carte garde `member_id` (son historique reste lisible) mais son attribution est terminée.
- Remplacement : choix standard / gravée (texte pré-rempli « Prénom Nom »), scan d'un **tag vierge** uniquement (un tag connu est refusé), numéro gravé suggéré + unicité en direct, case « J'ai reçu X € » obligatoire. Pas de recharge initiale dans ce parcours.
- Carte bloquée : `/cards/[id]` redirige vers l'alerte `/cards/[id]/blocked` ; le lien « Voir la fiche » utilise `/cards/[id]?fiche=1`. La fiche d'une carte bloquée propose « Nouvelle carte + transfert » et « Transférer le solde ».
- Transfert : écran unique à 3 étapes (`/transfer?from=&to=`), source / destination par scan ou numéro gravé, validations côté client (source active ou bloquée avec solde, destination active, cartes différentes) **et** côté service.
- Clôture : montants calculés par `closeTotals()` (pur, testé) ; reprise lue dans `settings.return_refund_cents`. Après validation : retour à la fiche (CarteRestituee si en stock) avec un toast « X € à rendre ».
- Panneau tablette / PC : parcours « Carte perdue » en 4 étapes (`LOST_STEPS`), maquettes TabBlocage / TabTransfert* / TabRestitution.
- `AppHeader` accepte `onBack` (retour d'étape côté client).
