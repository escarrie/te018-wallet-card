# 15 — Gestion des utilisateurs (staff d'unité / animateurs)

**Objectif** : passer du **compte admin unique** à **plusieurs comptes nominatifs** avec deux rôles, comme sur le design : le **staff d'unité** (accès complet) gère les utilisateurs ; les **animateurs** tiennent la caisse et les cartes. Chaque opération reste attribuée à la personne qui l'a faite (`transactions.user_id` existe déjà).

**Dépendances** : 01 (Better Auth, première connexion, mot de passe oublié), 08 (Paramètres), 10 (SideNav). Remplace la **décision 3** de `plans/README.md` (« un seul compte admin, pas de rôles ») une fois validé.

## Maquettes liées

- [Utilisateurs](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Utilisateurs) (17 · liste, mobile) — [TabUtilisateurs](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabUtilisateurs)
- [UtilisateurForm](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-UtilisateurForm) (17b · inviter / modifier) — [TabUtilisateurForm](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabUtilisateurForm)
- [SideNav](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-SideNav) : entrée « Utilisateurs » entre Historique et Paramètres ; bloc utilisateur avec totem et rôle (« Castor · Staff d'unité »)
- [Main](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Main) : « Connecté : Castor »

## Ce que montre le design

- **Liste** : retour vers Paramètres, sous-titre « Réservé au staff d'unité », bouton « + Inviter » ; deux tuiles de comptage (Staff d'unité · accès complet / Animateurs · caisse et cartes) ; filtres Tous / Staff d'unité / Animateurs ; lignes avec initiales, totem (« (vous) » pour soi), méta (email ou fonction, section, activité en cours, dernière connexion, « invitation envoyée », « compte désactivé » grisé), badge de rôle ; encadré « Qui peut faire quoi ? ».
- **Formulaire** : prénom, totem, email de connexion, section (Baladins… Staff d'Unité) ; rôle en cartes radio avec description ; interrupteur « Compte actif » (« Désactivé, il ne peut plus se connecter. Son historique est conservé. ») ; « Enregistrer » ; « Réinitialiser le mot de passe ».
- **Droits** :
  - *Animateur* : vendre, recharger, débiter, vendre une carte, bloquer, transférer, clôturer ; consulter cartes et historique.
  - *Staff d'unité* : tout, plus paramètres et prix, utilisateurs, catalogue (produits, catégories), activités, reversements à l'unité, exports.

## Tâches

### Données et authentification
- [ ] Schéma `users` : `role` (enum `staff` | `animator`, défaut `animator`), `first_name`, `totem`, `section` (enum existant), `active` (bool, défaut `true`), `invited_at`, `last_seen_at` ; migration qui passe le compte `admin` existant en `staff`
- [ ] Connexion par **email ou identifiant** (le plugin username reste pour `admin`) ; un compte `active = false` est refusé à la connexion et ses sessions sont révoquées à la désactivation
- [ ] Seed : `admin` / `admin` créé en `staff` (inchangé sinon)
- [ ] `requireAdmin()` → `requireUser()` (tout compte actif) + `requireStaff()` ; type d'erreur `Forbidden` traduit en FR ; chaque Server Action / Route Handler appelle la bonne garde
- [ ] Garde-fous : impossible de se désactiver ou de se retirer le rôle staff soi-même ; il reste toujours au moins un staff actif

### Invitation et mot de passe
- [ ] « + Inviter » : crée le compte (sans mot de passe utilisable) et envoie un **email d'invitation** avec un lien pour choisir son mot de passe (réutilise le jeton de réinitialisation de Better Auth et Nodemailer / Mailpit) ; méta « invitation envoyée » tant que le compte n'a jamais servi
- [ ] « Réinitialiser le mot de passe » : envoie le lien de réinitialisation à l'utilisateur
- [ ] Première connexion en prod : le changement imposé ne concerne plus que le compte `admin` initial

### Écrans
- [ ] `/users` (liste) et `/users/new`, `/users/[id]` (formulaire), réservés au staff ; mobile + tablette (`ScreenLayout` : « Administration · Utilisateurs », note « Seul le staff d'unité voit cette page. »)
- [ ] SideNav : entrée « Utilisateurs » (staff seulement) ; bloc utilisateur avec initiales du totem, totem et rôle
- [ ] Paramètres (mobile) : lien vers Utilisateurs pour le staff
- [ ] Accueil : « Connecté : <totem> »
- [ ] Masquer pour les animateurs les entrées et actions réservées au staff (Paramètres, Produits, Catégories, Activités en édition, exports CSV, reversements) ; accès direct à l'URL → écran « Accès réservé au staff d'unité »

### Tests
- [ ] Unitaires : matrice des droits (`can(role, action)`), garde-fous du dernier staff
- [ ] Intégration : création / modification / désactivation, connexion refusée d'un compte désactivé, révocation des sessions
- [ ] e2e (mobile, tablette, PC) : invitation → email Mailpit → choix du mot de passe → connexion en animateur → pas d'accès aux Paramètres ; staff : liste, filtres, modification du rôle

## Critères d'acceptation

- Le staff invite un animateur par email ; l'animateur choisit son mot de passe via le lien et se connecte.
- Un animateur n'a accès qu'à la caisse, aux cartes et à l'historique ; les écrans staff lui sont refusés côté serveur, pas seulement masqués.
- Un compte désactivé ne peut plus se connecter ; son historique (transactions signées) reste visible.
- Chaque transaction affiche le totem de l'utilisateur qui l'a faite.
- Il est impossible de supprimer le dernier staff actif.

## Questions à trancher avant de démarrer

1. **Décision 3** : on confirme l'abandon du compte unique au profit de comptes nominatifs ? (À reporter dans `plans/README.md`.)
2. **Activités** : le design range « activités » côté staff. Un animateur peut-il au moins **choisir** l'activité de son appareil ? (Proposition : oui, mais pas les créer ni les modifier.)
3. **Débit manuel et clôture avec reversement** : animateur ou staff seulement ? (Le design les donne aux animateurs, « reversements à l'unité » au staff.)
4. **Identifiant** : connexion par email seulement pour les nouveaux comptes, `admin` gardant son identifiant ?
5. **Suppression** : on ne supprime jamais un compte, on le désactive (proposition, pour garder l'historique intact).
