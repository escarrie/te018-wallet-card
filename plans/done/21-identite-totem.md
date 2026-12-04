# 21 — Identité du détenteur : nom et prénom, totem, ou les deux

**Objectif** : on doit pouvoir vendre une carte sans connaître le nom et le prénom du jeune. Le détenteur s'identifie par **nom et prénom**, **ou par son totem**, **ou par les deux**. Quand une carte est scannée, l'interface affiche **le totem à la place du prénom** s'il y en a un.

**Dépendances** : 02 (table `members`), 04 (fiche carte), 05 (vente de carte, étape 6.3), 06 (transfert, clôture, carte perdue), 09 (historique, export), 13 (le scan ouvre la vente), 14 (liste des cartes).

**Maquettes** : aucune nouvelle. On réutilise [Creation3](../../design/Creation3.dc.html) (étape « Jeune »), [Carte](../../design/Carte.dc.html), [Vente](../../design/Vente.dc.html) et [TabletCaisse](../../design/TabletCaisse.dc.html) sans changer leur mise en page. Seuls les libellés et la validation changent.

## Règles retenues (demande du 04/12/2026)

- **Identité valide** = (`first_name` **et** `last_name` renseignés) **ou** `totem` renseigné. Le prénom et le nom vont ensemble : on remplit les deux ou aucun. Un prénom seul n'est pas accepté.
- **Nom court** (là où l'on affichait le prénom) : `totem ?? firstName`. Exemple : « Renard · Éclaireurs » au lieu de « Léo · Éclaireurs ».
- **Nom complet** (fiche carte, liste, historique, export) :
  - les deux : `Léo Dubois · « Renard »` (format actuel de la fiche) ;
  - nom seul : `Léo Dubois` ;
  - totem seul : `« Renard »`.
- **Initiales de l'avatar** : celles du prénom et du nom, sinon les deux premières lettres du totem.
- **Gravure proposée par défaut** (`defaultEngraving`) : le totem s'il existe, sinon « Prénom Nom ». L'animateur peut toujours la modifier (20 caractères max).
- **Tri** des membres et des cartes : `coalesce(last_name, totem)`, puis `first_name`.
- **Aucun impact sur l'argent** : ni les soldes, ni le journal `transactions`, ni les services transactionnels ne changent.

## Tâches

### Données
- [x] `src/db/schema.ts` : `members.firstName` et `members.lastName` deviennent nullables
- [x] Contrainte `CHECK members_identity_chk` : `(first_name IS NOT NULL AND last_name IS NOT NULL) OR totem IS NOT NULL`, plus `first_name IS NULL = last_name IS NULL` pour garder le couple prénom / nom indissociable
- [x] Les chaînes vides deviennent `NULL` côté service (le Zod s'en charge déjà avec `optionalText`), pour que la contrainte ait du sens
- [x] Index `members_name_idx` : le remplacer par un index sur `(coalesce(last_name, totem), first_name)`, ou le garder tel quel si `EXPLAIN` montre qu'il n'est pas utile vu le volume (à noter dans le plan)
- [x] `make db-generate` (migration `0006_…`), relire le SQL : uniquement `DROP NOT NULL` et `ADD CONSTRAINT`. Les membres existants ont tous un nom et un prénom, donc la contrainte passe sans reprise de données

### Fonctions pures (`src/lib/member.ts`)
- [x] `newMemberSchema` : `firstName` et `lastName` facultatifs, plus un `superRefine` qui impose « nom et prénom, ou totem » et le couple prénom / nom. Messages FR : « Indiquez le nom et le prénom, ou le totem », « Le nom est obligatoire avec le prénom » (et l'inverse)
- [x] `memberShortName(m)` → `totem ?? firstName ?? null`
- [x] `memberFullName(m)` → les trois formats ci-dessus, `null` si aucun membre
- [x] `memberInitials(m)` (remplace `initials()` local de `card-detail-view.tsx`)
- [x] `cardHolderLabel` (`src/lib/card-list.ts`) s'appuie sur `memberFullName` (gère le totem seul, aujourd'hui affiché « Aucun détenteur »)
- [x] `defaultEngraving` (`wizard-state.ts`) : totem prioritaire, pas d'espace parasite si le nom est vide
- [x] Tests unitaires exhaustifs (`tests/unit/member.test.ts`, `card-list.test.ts`, `card-wizard.test.ts`) : nom seul, totem seul, les deux, prénom sans nom (refusé), rien du tout (refusé), espaces seuls (refusé)

### Lectures (`src/server/queries/`)
- [x] `card-header.ts` : `holder` = `memberShortName · sections`, `fullName` = `memberFullName`. Exposer `shortName` (et `totem`) à la place de `firstName`
- [x] `card-detail.ts`, `card-list.ts`, `dashboard.ts`, `history.ts` : sélectionner `totem` partout où l'on sélectionne le prénom
- [x] `members.ts` (`searchMembers`) : tri `coalesce(last_name, totem)` ; la recherche « prénom nom » utilise `concat_ws(' ', first_name, last_name)` pour ne pas renvoyer `NULL`
- [x] Recherche par totem dans l'historique et la liste des cartes : déjà en place, à vérifier avec un membre sans nom
- [x] Export CSV (`src/app/api/history/export/route.ts`) : colonne détenteur = `memberFullName`

### Écrans : « totem à la place du prénom » (scan et opérations)
- [x] Vente de produits après scan (`cards/[id]/sell/sale-screen.tsx`) : `memberShortName`, sinon le numéro gravé
- [x] Panneau caisse, cartes récentes (`components/caisse/caisse-panel.tsx`)
- [x] En-têtes des écrans d'opération qui utilisent `getCardHeader` : recharge, blocage, carte bloquée, carte perdue / remplacement, transfert (libellés « Source · … » / « Destination · … »), clôture (`close-form.tsx` : « à Renard ou à Mme Dubois (parent) »)
- [x] Messages de succès qui prennent le premier mot de `fullName` (`replace-screen.tsx` : `fullName.split(" ")[0]`) → `shortName`
- [x] Toasts / annonces du scanner qui citent le détenteur, s'il y en a (à vérifier dans `useCardScanner` et la page Scan)

### Écrans : saisie et nom complet
- [x] Vente d'une carte, étape 6.3 (`cards/new/card-wizard.tsx`) : prénom, nom et totem sans astérisque obligatoire, aide « Nom et prénom, totem, ou les deux ». Le bouton « Continuer » reste désactivé tant que la règle n'est pas respectée, et l'erreur s'affiche sous le bloc
- [x] Onglet « Déjà inscrit » : le libellé du résultat utilise `memberFullName` (un membre totem seul doit apparaître correctement)
- [x] Récapitulatif et écran de succès de la vente (6.6 / 6.7) : `memberFullName`
- [x] Modifier le détenteur (`cards/[id]/member/member-form.tsx`) : même validation que l'étape 6.3
- [x] Fiche carte (`components/card/card-detail-view.tsx`) : bloc jeune avec `memberFullName`, avatar `memberInitials`, ancien détenteur (« précédemment ») avec `memberFullName`
- [x] Liste des cartes, tableau de bord (dernières opérations), historique : `memberFullName`
- [x] Responsive (décision 9) : vérifier qu'un totem long ne casse pas les en-têtes en 390 px et sur la tablette (troncature `truncate`)

### Tests
- [x] Intégration (`tests/integration/members.test.ts`) : création d'un membre totem seul, nom seul, les deux ; insertion directe en base sans nom ni totem → rejet par la contrainte `CHECK`
- [x] Intégration (`services.test.ts`) : vente d'une carte à un membre totem seul, puis recharge et vente (nominal, sans changement de montant)
- [x] E2E (`card-sale.spec.ts`) : vente d'une carte avec le totem seul ; le scan de cette carte affiche « Renard » sur l'écran de vente
- [x] E2E (`cards-list.spec.ts`, `history-dashboard.spec.ts`) : le membre totem seul apparaît et se retrouve en recherche
- [x] Fixtures (`tests/helpers/fixtures.ts`, `tests/e2e/db.ts`) : permettre un membre sans nom
- [x] `make lint && make typecheck && make unittest`

## Critères d'acceptation

- [x] On vend une carte en ne saisissant que le totem, que le nom et le prénom, ou les trois. Un prénom sans nom, ou un formulaire vide, est refusé avec un message FR clair, côté client **et** côté serveur.
- [x] La base refuse un membre sans nom complet ni totem (contrainte `CHECK`).
- [x] Quand on scanne une carte dont le détenteur a un totem, l'écran de vente, la caisse et les écrans d'opération affichent le totem et non le prénom. Sans totem, le prénom s'affiche comme aujourd'hui.
- [x] La fiche carte, la liste des cartes, l'historique et l'export CSV affichent le nom complet selon les trois formats, sans « null » ni espace en trop.
- [x] La recherche par totem retrouve un membre qui n'a pas de nom (liste des cartes, historique, « Déjà inscrit »).
- [x] Les membres existants s'affichent comme avant (migration sans perte).
- [x] Mobile 390 px, tablette portrait et paysage vérifiés.

## Questions ouvertes

1. **Gravure par défaut** : totem prioritaire (proposition) ou « Prénom Nom » comme aujourd'hui ?
2. **Fiche carte** : afficher le totem en titre (« Renard », avec « Léo Dubois » en dessous), ou garder « Léo Dubois · « Renard » » ? Proposition : garder le format actuel, la règle « totem à la place du prénom » ne concerne que les écrans d'opération.

## Décisions et écarts (2026-12-04)

Questions ouvertes, tranchées selon les propositions du plan (à confirmer par l'unité) :
1. **Gravure par défaut** : le totem en priorité, sinon « Prénom Nom » (`memberPlainName`). Idem pour la carte de remplacement (carte perdue).
2. **Fiche carte** : format actuel conservé (`Léo Dubois · « Renard »`). Pour un détenteur sans nom : `« Renard »` en titre, sans répéter « Totem « Renard » » dans la ligne secondaire.

Écarts et précisions :
- **Index `members_name_idx`** gardé tel quel : quelques centaines de membres au plus, et la recherche utilise `ilike` (index inutilisé de toute façon). Le tri utilise `coalesce(last_name, totem), first_name`.
- **Deux contraintes** au lieu d'une : `members_identity_chk` (couple complet ou totem) et `members_name_pair_chk` (prénom et nom indissociables). Migration renommée `0006_member_identity.sql`.
- **`memberRefSchema`** n'est plus un `z.union` : le choix se fait sur la présence de `id`, pour que les messages FR du nouveau membre remontent (au lieu d'un « invalid_union »). La vente de carte affiche `fieldErrors.member` en cas de refus serveur.
- `getCardHeader` expose `shortName`, `hasMember` et `engravingName` à la place de `firstName`.
- **Historique** : la colonne du tableau (PC) garde un nom court (totem, sinon prénom), comme avant avec le prénom. Le nom complet est dans l'export CSV, la liste des cartes, la fiche et le tableau de bord (cartes qui expirent).
- **Étape 6.3** : aide « Nom et prénom, totem, ou les deux » ; « Continuer » désactivé tant que la règle n'est pas respectée ; l'erreur du couple prénom / nom s'affiche en direct. Les messages d'erreur des champs sont sortis du `<label>` (ils changeaient le nom accessible du champ).
- Annonces du scanner : aucune ne cite le détenteur, rien à changer.
- Troncature ajoutée sur le nom du détenteur des écrans Vente (PC) et Recharge.

Vérifications : `make diagnostic` OK (257 tests). Nouveaux tests : `tests/unit/member.test.ts` (règle d'identité, nom court, nom complet, initiales, gravure), `card-wizard.test.ts`, `card-list.test.ts`, `tests/integration/members.test.ts` (totem seul / nom seul / les deux, recherche, tri, contraintes `CHECK`), `services.test.ts` (vente et recharge d'un membre totem seul). E2E : vente « totem seul » (validation en direct, gravure = totem, scan → totem affiché à la vente), liste des cartes et historique / export CSV avec un membre sans nom, en mobile, tablette et PC.
