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
- [ ] Récap carte (numéro, jeune, solde conservé)
- [ ] Motif (Perdue / Volée / Autre) + précision optionnelle, texte d'explication
- [ ] Service `blockCard` → statut `blocked`, `blocked_at`, `blocked_by`
- [ ] Après blocage : proposer directement « Remplacer la carte »

### Carte bloquée scannée
- [ ] Écran d'alerte rouge « Aucune vente n'est possible. Ne rendez pas la carte au jeune. »
- [ ] Infos : motif, date/heure, auteur, solde récupérable
- [ ] Actions : « Nouvelle carte + transfert », « Voir la fiche », « Fermer »
- [ ] Déclenché par `resolveCard` (plan 03) quand le statut est `blocked`

### Remplacement d'une carte perdue (7.3)
- [ ] Étapes visibles : 1 carte bloquée (solde conservé) → 2 vendre une nouvelle carte (standard / gravée, infos jeune et parent reprises) → 3 transfert gratuit du solde
- [ ] Total à encaisser = prix de la nouvelle carte uniquement
- [ ] « Scanner la nouvelle carte » → vente (service `sellCard`) puis `transfer(all)` — **dans une seule transaction SQL** (service composite `replaceLostCard`)
- [ ] L'ancienne carte reste `blocked`, solde à 0, `card_assignments` clôturé (`end_reason = lost`)

### Transfert
- [ ] Étape source (scan ou numéro), étape destination (scan ou numéro), indicateur 1/2/3
- [ ] Montant : « Tout le solde » ou « Autre montant » (pavé)
- [ ] Récap source avant/après, destination avant/après, mention transfert gratuit
- [ ] Règles : source `active` ou `blocked` ; destination `active` ; source ≠ destination ; montant ≤ solde
- [ ] Service `transfer` (verrous ordonnés par id), lignes `transfer_out` / `transfer_in` liées par `related_card_id` et `group_id`

### Rendre / clôturer
- [ ] Motif : « Carte rendue » (1 € rendu) / « Départ de l'unité »
- [ ] Destination du solde : « Rembourser au détenteur » / « Reverser à l'unité »
- [ ] Récap dynamique : reprise de la carte 1,00 €, solde remboursé, reversé à l'unité, **total à rendre en espèces**, destinataire (jeune ou parent)
- [ ] Message sur le sort de la carte : non gravée → retour en stock ; gravée → archivée
- [ ] Service `closeCard` ; si départ : `members.active = false`, `left_at`
- [ ] Succès → fiche de la carte dans son nouvel état (CarteRestituee si en stock)

## Critères d'acceptation

- Carte perdue avec 8,40 € → nouvelle carte vendue 3 €, solde 8,40 € transféré, ancienne carte bloquée à 0 €, un seul encaissement de 3 €.
- Clôture d'une carte non gravée rendue avec 13,50 € remboursés → 14,50 € à rendre, carte `in_stock`, réattribuable.
- Transferts concurrents croisés sans deadlock (test du plan 02).
