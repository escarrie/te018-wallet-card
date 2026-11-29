# 05 — Création / vente / réattribution d'une carte

**Objectif** : le parcours en 6 étapes pour vendre une carte (3 € / 5 € gravée) avec recharge initiale optionnelle, et la revente d'une carte `in_stock`.

**Dépendances** : 04 (scanner, fiche), service `sellCard` / `reassignCard` (02).

## Maquettes liées

| Étape | Canvas | Fichier |
|---|---|---|
| 6.1 Scanner le tag | [Creation1](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Creation1) | [`design/Creation1.dc.html`](../../design/Creation1.dc.html) |
| 6.2 UID + numéro gravé | [Creation2](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Creation2) | [`design/Creation2.dc.html`](../../design/Creation2.dc.html) |
| 6.3 Jeune + contact parent | [Creation3](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Creation3) | [`design/Creation3.dc.html`](../../design/Creation3.dc.html) |
| 6.4 Option gravure | [Creation4](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Creation4) | [`design/Creation4.dc.html`](../../design/Creation4.dc.html) |
| 6.5 Recharge initiale | [Creation5](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Creation5) | [`design/Creation5.dc.html`](../../design/Creation5.dc.html) |
| 6.6 Total à encaisser | [Creation6](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Creation6) | [`design/Creation6.dc.html`](../../design/Creation6.dc.html) |
| 6.7 Succès | [CreationOK](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CreationOK) | [`design/CreationOK.dc.html`](../../design/CreationOK.dc.html) |
| Carte en stock (revente) | [CarteRestituee](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteRestituee) | [`design/CarteRestituee.dc.html`](../../design/CarteRestituee.dc.html) |
| Carte inconnue (entrée) | [CarteInconnue](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteInconnue) | [`design/CarteInconnue.dc.html`](../../design/CarteInconnue.dc.html) |

Prototype : https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#play-Creation1

## Route & état

`/cards/new` (wizard client, état dans un reducer + `sessionStorage` pour survivre à un rechargement), `?uid=` pour arriver depuis « carte inconnue », `?cardId=` pour revendre une carte en stock (étapes 1–2 sautées).

## Tâches

- [x] Composant `Stepper` « Étape N sur 6 » + retour arrière entre étapes
- [x] **6.1** Scan du tag vierge (réutilise `useCardScanner`). Si UID déjà connu : actif → message + lien fiche ; `in_stock` → bascule en mode revente ; bloqué/archivé → refus
- [x] **6.2** Affiche l'UID (« Tag détecté, jamais utilisé »), saisie du numéro gravé, suggestion du prochain numéro libre, vérif d'unicité en direct
- [x] **6.3** Jeune (prénom, nom, totem, section en chips) + parent (nom, téléphone, email optionnel) **ou** recherche/sélection d'un membre existant ; validation Zod (téléphone BE)
- [x] **6.4** Choix standard (3 €) / gravée (5 €) avec texte à graver (20 car. max, pré-rempli « #057 Prénom Nom »), rappel « une carte gravée est archivée si rendue » ; prix lus depuis `settings`
- [x] **6.5** Recharge initiale : chips Aucune / 5 / 10 / 15 / 20 / 30 € + montant libre
- [x] **6.6** Récap (carte, gravure, recharge), total à encaisser, solde après vente, case « J'ai reçu X € en espèces » obligatoire avant « Valider la vente »
- [x] **6.7** Succès : carte en bois, solde, actions « Ouvrir la fiche » / « Vendre une autre carte »
- [x] Appel unique `sellCard(…, opId)` (toutes les lignes en une transaction SQL, même `group_id`)
- [x] **Revente d'une carte en stock** : écran CarteRestituee (ancienne détentrice, date de retour, « Revendre cette carte ») → wizard à partir de 6.3 ; `engraved` peut passer à true (la carte sera alors archivée au prochain retour)
- [ ] Création d'une carte en stock sans vente (enregistrer un lot de tags vierges) — optionnel, **non retenu en V1** (à confirmer)

## Critères d'acceptation

- Vente d'une carte gravée + 10 € → 3 transactions (`card_sale` 300, `engraving` 200, `topup` 1000), solde 10,00 €.
- Impossible d'enregistrer deux cartes avec le même UID ou le même numéro.
- Rejouer la validation (double clic, retry) ne crée pas de doublon.

## Écarts et décisions prises en cours de route

- Route : `/cards/new` ; `?uid=` (depuis « carte inconnue », démarre à l'étape 2) ; **`?reassign=<cardId>`** (au lieu de `?cardId=`) pour revendre une carte en stock (démarre à l'étape 3).
- État : réducteur pur testé (`wizard-state.ts`) + `sessionStorage` (brouillon restauré au rechargement, effacé après la vente) ; `opId` créé à l'ouverture (`uuidv4()`), un double « Valider la vente » ne crée qu'une carte.
- Étape 1 : un tag en stock propose « Revendre la carte #N » ; actif → lien vers la fiche ; bloqué / archivé → refus. Lien « Pas de lecteur ? Saisir l'UID à la main » ajouté (PC sans lecteur, dépannage).
- Étape 3 : onglets « Nouveau jeune » / « Déjà inscrit » (recherche par prénom, nom ou totem parmi les membres actifs).
- Étape 4 : texte gravé pré-rempli « Prénom Nom » (suit le nom tant qu'il n'est pas modifié à la main), 20 caractères max.
- Étape 5 : « Saisir un autre montant » = champ libre sur place (au lieu d'ouvrir l'écran Recharge).
- Succès : « Vendre des produits », « Vendre une autre carte », « Ouvrir la fiche ».
- Activité courante enregistrée sur les lignes de la vente (`activity_id`).
- Fiche d'une carte en stock (maquette CarteRestituee) : détenteur « Aucun », date de retour, ancien détenteur, « Revendre cette carte », « Voir l'historique ».
- Page `/cards/[id]/member` (bouton « Modifier » de la fiche) : jeune + contact parent.
- Lot de tags vierges sans vente : non implémenté (optionnel).
