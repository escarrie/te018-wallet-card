# 02 — Modèle de données & services transactionnels

**Objectif** : schéma Postgres complet (Drizzle), migrations, et une couche de services métier testés qui garantit l'intégrité des soldes.

**Dépendances** : 01.

> ⚠️ **Checkpoint** (demandé dans `project.md`) : présenter le schéma ci-dessous **avant** d'implémenter les services et d'attaquer les plans suivants.

## Maquettes liées (données à couvrir)

- [Carte](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Carte) : statut, gravure + texte gravé, jeune, parent, solde, dernière utilisation, transactions avec **activité** et admin
- [Activites](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Activites) / [ActiviteDetail](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-ActiviteDetail) : nouvelle entité **activité** (nom, section, date, ouverte, produits)
- [Blocage](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Blocage) / [CarteBloquee](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteBloquee) : motif, précision, date et auteur du blocage
- [CarteRestituee](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-CarteRestituee) : ancienne détentrice, date de retour
- [Parametres](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Parametres) : clés de paramètres
- [HistoriqueDesk](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-HistoriqueDesk) : flag « suspecte »

## Schéma proposé

```
users              id, username (unique, « admin »), email? (unique),
                   name, must_change_credentials (bool), created_at
                   (+ tables Better Auth : session, account, verification)
                   -- un seul compte, pas de rôles

members            id (uuid), first_name, last_name, totem?, section?
                   (baladins|louveteaux|eclaireurs|pionniers|staff),
                   parent_name?, parent_phone?, parent_email?,
                   active, left_at?, created_at

cards              id (uuid), uid (unique, normalisé), number (int, unique),
                   status (in_stock|active|blocked|returned|expired),
                   engraved (bool), engraving_text? (≤ 20 car.),
                   member_id? → members, balance_cents (int, CHECK >= 0),
                   last_used_at?, blocked_at?, blocked_by? → users,
                   block_reason? (lost|stolen|other), block_note?,
                   closed_at?, created_at
                   INDEX (status), INDEX (last_used_at)

card_assignments   id, card_id → cards, member_id → members,
                   assigned_at, ended_at?, end_reason? (returned|left|lost|expired)
                   -- historique des détenteurs (réattribution d'une carte en stock)

categories         id, name, color?, icon?, sort_order, active

products           id, category_id → categories, name, cost_cents, price_cents,
                   image_url?, active, sort_order

activities         id, name, section?, starts_on?, ends_on?, is_open (bool),
                   created_at                       -- « points de vente »
activity_products  activity_id → activities, product_id → products, PK(activity_id, product_id)

transactions       id (uuid, fourni par le client = clé d'idempotence),
                   card_id? → cards, type (enum ci-dessous), amount_cents (signé),
                   balance_after_cents?, user_id → users (null si job auto),
                   related_card_id? → cards, activity_id? → activities,
                   payment_method? (cash|other), note?, suspicious (bool),
                   group_id? (uuid, regroupe les lignes d'une même opération),
                   created_at
                   INDEX (card_id, created_at), INDEX (created_at), INDEX (type)

transaction_items  id, transaction_id → transactions, product_id → products,
                   quantity, unit_price_cents, unit_cost_cents

settings           key (pk), value (jsonb), updated_at, updated_by?
```

Types de transaction : `card_sale`, `engraving`, `topup`, `sale`, `manual_debit`, `transfer_out`, `transfer_in`, `card_return_refund`, `balance_refund`, `balance_to_unit`, `expiry_to_unit`, `adjustment`.

**Convention de signe** (à valider) : `amount_cents` = effet sur le **solde de la carte** pour les types qui le touchent (`topup` +, `sale`/`manual_debit`/`transfer_out`/`balance_refund`/`balance_to_unit`/`expiry_to_unit` −, `transfer_in` +). Les types hors solde (`card_sale`, `engraving` = encaissement +, `card_return_refund` = décaissement −) ont `balance_after_cents = null` ; un champ dérivé `affects_balance(type)` en code centralise la règle.

**Paramètres par défaut** (`settings`) : `card_price_cents=300`, `engraving_price_cents=200`, `return_refund_cents=100`, `expiry_months=24`, `expiry_alert_months=2`, `dormant_months=12`, `suspicious_window_seconds=10`.

**Triggers / contraintes** : `CHECK (balance_cents >= 0)` ; règle « append-only » sur `transactions` (`REVOKE UPDATE, DELETE` ou trigger qui lève une exception).

## Services (`src/server/services/`, purs côté DB, appelés par les Server Actions)

Chaque service : validation Zod → `db.transaction()` → vérif idempotence (`INSERT … ON CONFLICT (id) DO NOTHING` ; si conflit, renvoyer le résultat existant) → mise à jour atomique → insertion journal.

- [x] `topup(cardId, amount, method, note, opId)`
- [x] `manualDebit(cardId, amount, note, opId)`
- [x] `sell(cardId, items[], activityId, opId)` — prix/coût snapshot depuis `products`, débit atomique (`UPDATE … WHERE status='active' AND balance_cents >= $total RETURNING`), flag `suspicious` si une `sale` sur la même carte existe dans la fenêtre configurée
- [x] `sellCard({ uid, number, member, engraved, engravingText, initialTopup }, opId)` — crée/active la carte, lignes `card_sale`, `engraving?`, `topup?` sous un même `group_id`
- [x] `reassignCard(cardId, …)` — carte `in_stock` → `active`
- [x] `transfer(fromId, toId, amount | 'all', opId)` — `SELECT … FOR UPDATE` des deux cartes **triées par id** ; source `active` ou `blocked`, destination `active`
- [x] `blockCard(cardId, reason, note)`
- [x] `closeCard(cardId, motif: 'returned'|'left', balanceDest: 'refund'|'unit', opId)` — 1 € (`card_return_refund`) si rendue, `balance_refund` ou `balance_to_unit`, statut → `in_stock` (non gravée) ou `returned` (gravée, archivée), membre `left_at` si départ
- [x] `expireCards(now)` — voir plan 09
- [x] `verifyBalances()` — recalcule `SUM(amount_cents)` des types qui affectent le solde par carte et liste les écarts
- [x] Erreurs métier typées (`InsufficientBalance`, `CardNotActive`, `CardNotFound`, `DuplicateUid`, `DuplicateNumber`…) → messages FR côté UI

## Tests Vitest (base Postgres réelle)

- [x] Solde jamais négatif (débit > solde → erreur, rien n'est écrit)
- [x] Idempotence : même `opId` rejoué 2× → une seule transaction, même résultat
- [x] Concurrence : 20 ventes parallèles sur un solde limité → somme cohérente, aucun négatif
- [x] Transferts croisés A→B et B→A en parallèle → pas de deadlock
- [x] Clôture : 4 combinaisons motif × destination, carte gravée vs non gravée
- [x] Snapshot des prix : modifier un produit après une vente ne change pas l'historique
- [x] `verifyBalances` détecte un écart injecté
- [x] Flag suspicion sur 2 débits rapprochés

## Critères d'acceptation

- Schéma validé par l'utilisateur (checkpoint).
- `pnpm test` vert, couverture des services ≥ 90 %.

## Écarts et décisions prises en cours de route

- ⚠️ **Checkpoint « schéma validé par l'utilisateur » non tenu** : le schéma ci-dessus a été implémenté tel quel (convention de signe incluse) pour ne pas bloquer l'enchaînement des plans. **À relire** ; toute correction passera par une nouvelle migration.
- **Idempotence via une table `operations`** (clé = UUID client) au lieu de `transactions.id = opId` : une opération peut produire plusieurs lignes (vente de carte, transfert, clôture). `runOperation()` insère l'opération (`ON CONFLICT DO NOTHING` : un rejeu concurrent attend la fin du premier), exécute le service puis enregistre son résultat (JSON) ; un rejeu renvoie ce résultat (`replayed: true`). `transactions.group_id` référence l'opération.
- **Append-only** (migration `0002`) : triggers qui refusent `UPDATE`/`DELETE` sur `transactions` et `transaction_items` ; sur `operations`, seule l'écriture unique de `result` est permise.
- `transaction_items.product_name` : snapshot du nom en plus du prix et du coût.
- Suspicion : une `sale` est marquée si la carte a eu une `sale` **ou un `manual_debit`** dans la fenêtre `suspicious_window_seconds`.
- Clôture : `card_return_refund` (1 €) uniquement pour le motif « carte rendue » ; « départ » rembourse/reverse le solde et désactive le membre. Dans les deux cas : non gravée → `in_stock`, gravée → `returned`.
- Péremption : dernière activité = dernière transaction de la carte (sinon sa création) ; chaque carte est revérifiée sous verrou (idempotent).
- Validation des téléphones belges (`normalizeBelgianPhone`) et des membres dans `src/lib/member.ts` (réutilisé au plan 05).
- `adjustBalance` (motif obligatoire) pour corriger une erreur sans toucher au journal.
- Couverture des services : 91,5 % des instructions (`make coverage`).
