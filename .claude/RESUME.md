# Reprise de session — Scout Wallet

> À mettre à jour en fin de chaque session (voir `.claude/CLAUDE.md` › Fin de session).

**Dernière mise à jour** : 2026-11-28

## État actuel

- **Phase** : cadrage terminé. Aucun code n'est écrit et le dépôt git n'est pas encore initialisé.
- **Plan en cours** : aucun (tous les plans sont dans `plans/todo/`).
- **Prochaine étape** : faire valider le **schéma de base de données** (checkpoint du plan 02), puis enchaîner les plans 01 → 02.

## Fait

- Plans d'implémentation 00 → 10 rédigés dans `plans/todo/`, avec un index et la correspondance maquettes ↔ plans dans `plans/README.md`.
- Maquettes copiées depuis le canvas dans `design/` (44 écrans).
- Décisions validées par l'utilisateur :
  - activités comme sur le design ;
  - couleurs de l'unité (bleu/rouge TE018) ;
  - un seul compte admin, sans écran de gestion des utilisateurs ;
  - `admin` / `admin` à changer à la première connexion en prod uniquement ;
  - mot de passe oublié par email avec lien de réinitialisation ;
  - organisation Docker / docker-compose / Makefile calquée sur `~/workspace/pinggame/api-v2`.

## En attente de validation

- Schéma de base de données (`plans/todo/02-modele-donnees-services.md`), dont la convention de signe de `amount_cents`.
- Registry de prod par défaut : `registry.escarrie.eu/scout-wallet`.
- Le seed crée `admin` sans email. Tant que l'email n'est pas renseigné, « Mot de passe oublié » ne peut rien envoyer.

## Points d'attention

- Logo de l'unité à fournir (placeholder « TE018 » dans les maquettes et pour les icônes PWA).
- Web NFC ne fonctionne que sur Chrome Android et en HTTPS. Sur iPad/PC, il faut un lecteur USB HID.
