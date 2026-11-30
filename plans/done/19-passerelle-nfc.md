# 19 — Passerelle NFC (ACR122U) et installateurs

**Objectif** : utiliser un lecteur PC/SC (ACR122U), qu'aucun navigateur ne sait lire, sur Mac et Windows. Un petit programme lit l'UID et le tape suivi d'Entrée dans la caisse ; il s'installe depuis **Paramètres**.

**Dépendances** : 03, 08. **Maquettes** : aucune.

## Tâches

- [x] Programme macOS (`tools/nfc-bridge/main.swift`, `pcsc.c`) : icône dans la barre des menus, ouverture à la connexion
- [x] Programme Windows (`tools/nfc-bridge/windows.c`) : auto-installable, icône près de l'horloge
- [x] `make nfc-bridge-package` → `public/downloads/` (versionné : l'image Linux ne peut pas compiler pour macOS)
- [x] Section « Lecteur de cartes USB » dans Paramètres ; téléchargement réservé aux comptes connectés
- [x] `ReaderEnterGuard` : l'Entrée d'un lecteur n'active jamais le bouton qui a le focus
- [x] Tests e2e
- [x] Essai réel sur Mac (validé par l'utilisateur le 30/11/2026)
- [ ] Essai de l'installateur Windows sur un vrai PC (jamais exécuté ; remise du focus et messages d'erreur à reprendre de la version macOS)

## Décisions

- Retour du 30/11/2026 : une carte inexistante ouvre directement la vente de carte (`/cards/new?uid=`) ; le champ numéro accepte un scan ; la passerelle ramène le focus de la barre d'adresse vers la page et affiche le dernier résultat dans son menu.
- Exception à « tout tourne dans Docker » : un conteneur n'a pas accès au lecteur USB.
- Lecture seule (`FF CA 00 00 00`), caractères Unicode (indépendants de l'AZERTY), uniquement dans une fenêtre de navigateur « Caisse TE018 ».
- Exige `READER_UID_FORMAT=hex`.
- Paquets non signés par un compte développeur : avertissement à l'installation. Sur macOS, réautoriser l'Accessibilité après chaque mise à jour.
