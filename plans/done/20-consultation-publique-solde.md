# 20 — Consultation publique du solde (lien NFC sur la carte)

**Objectif** : une famille approche son téléphone (iPhone ou Android, **sans application**) de la carte en bois, et la page publique du solde s'ouvre. Pour cela, l'appareil de caisse **inscrit** sur la carte un lien NDEF qui lui est propre. L'UID reste lisible et le paiement fonctionne comme avant.

**Dépendances** : 02 (schéma `cards`), 03 (`useCardScanner`, Web NFC), 04 (fiche carte), 05 (vente et réattribution de carte), 19 (passerelle ACR122U).

**Maquettes** : aucune. La page publique et le bouton « Programmer le lien » suivent le design system (plan 00) : mobile-first, responsive (décision 9).

## Périmètre retenu (décision du 04/12/2026)

| Appareil | Programme le lien | Comment |
|---|---|---|
| Android + Chrome (PWA) | ✅ | Web NFC : `NDEFReader.write()` |
| Mac / Windows + ACR122U | ✅ | Passerelle (plan 19) étendue à l'écriture NTAG213 |
| iPhone / iPad (tout navigateur, Chrome compris : moteur WebKit imposé) | ❌ | Lecture du lien uniquement (côté familles) |

- **La carte n'est pas verrouillée** (demande du 04/12/2026). La zone NDEF reste réinscriptible, ce qui permet de **changer le lien** (nouveau jeton à la réattribution, changement de domaine).
- Risque accepté : un tiers équipé d'un téléphone NFC peut réécrire le lien, par exemple vers un faux site. Pour le limiter, la caisse (Web NFC) et la passerelle **relisent la zone NDEF à chaque scan** et reprogramment une carte dont le contenu ne correspond pas au lien attendu. Le paiement, lui, ne dépend que de l'UID et n'est pas affecté.
- Le domaine du lien est configuré par `PUBLIC_CARD_BASE_URL` (ex. `https://te018.be`).

## Sécurité et vie privée

- L'URL contient un **jeton aléatoire opaque** (`cards.public_token`, ≥ 122 bits, base64url ou hex), **jamais** l'UID (le seul identifiant de paiement) ni le numéro gravé (qu'on devine en changeant le chiffre).
- Pas de « UID mirror » NTAG213, pour la même raison.
- La page publique n'affiche **aucun nom ni contact** : numéro gravé, statut, solde, date de péremption et dernières opérations (date, activité, montant).
- Jeton inconnu ou carte en stock : page neutre « Carte introuvable », identique dans les deux cas (pas d'oracle).
- Limite de débit par IP sur la route publique (en mémoire suffit avec une seule instance). En-têtes `noindex`, `Cache-Control: no-store` et `Referrer-Policy: no-referrer`.
- **Réattribution** : une carte restituée reçoit un **nouveau jeton**, et l'ancien lien mène à « Carte introuvable ». La carte est reprogrammée à son prochain scan, avant d'être remise à la nouvelle famille.

## URL et format NDEF

- URL : `${PUBLIC_CARD_BASE_URL}/s/<token>`, par exemple `https://te018.be/s/k3Xb…` (environ 40 octets, alors que la NTAG213 offre 137 octets utiles en NDEF).
- Un seul enregistrement NDEF de type URI (TNF well-known `U`, préfixe `0x04` = `https://`).
- Ordre des opérations : **écrire → relire et comparer → confirmer au serveur**. Une carte dont la relecture diffère n'est pas marquée comme programmée.

## Tâches

### Données et services
- [x] `cards.public_token` (`text`, unique, non nul) et `cards.link_written_at` (`timestamptz`, nul tant que le lien en vigueur n'est pas inscrit sur la carte) dans `src/db/schema.ts`, puis `make db-generate`
- [x] Migration : remplir le jeton des cartes existantes (`replace(gen_random_uuid()::text, '-', '')`, sans extension) avant de passer la colonne en `NOT NULL`
- [x] Jeton généré à la création de la carte (service de création, plan 05)
- [x] Réattribution / remise en stock : nouveau jeton et `link_written_at` remis à nul, dans la même transaction que le changement de statut
- [x] `src/lib/card-link.ts` (pur, testé) : `buildCardLinkUrl(baseUrl, token)`, `encodeNdefUri(url)` → octets TLV NDEF, et `isExpectedCardLink(ndefContent, url)`
- [x] Service `markCardLinkWritten(cardId, token)` : idempotent, et ignoré si le jeton a changé entre-temps
- [x] Query `getPublicCardView(token)` : numéro, statut, solde, péremption, opérations depuis la dernière attribution (sans nom, sans UID)
- [x] `PUBLIC_CARD_BASE_URL` dans `src/env.ts` (Zod), `.env.example` et la configuration de prod

### Route publique
- [x] `src/app/s/[token]/page.tsx` (hors du groupe `(app)`, sans SideNav) : solde en grand (`formatCents`, `tabular-nums`), statut (active, bloquée, expirée), péremption, liste des opérations
- [x] Ajouter `/s/` à `PUBLIC_PATHS` dans `src/proxy.ts`
- [x] Limite de débit et en-têtes (`noindex`, `no-store`, `no-referrer`)
- [x] Page neutre « Carte introuvable » pour un jeton inconnu ou une carte en stock
- [x] Le manifeste PWA et le service worker n'interceptent pas `/s/` (pas de bandeau d'installation pour les familles)

### Écriture via Android (Web NFC)
- [x] `src/lib/nfc-write.ts` : `writeCardLink(url, { signal })` → `NDEFReader.write({ records: [{ recordType: "url", data: url }] })`, puis relecture. Le scan en cours de `useCardScanner` est suspendu pendant l'écriture.
- [x] Vérifier que la carte posée est bien celle de la fiche : l'UID lu (`serialNumber`) doit correspondre, sinon on refuse
- [x] Au scan, `useCardScanner` remonte aussi le contenu NDEF lu. Si le lien est absent ou ne correspond pas, la fiche propose de le (re)programmer.
- [x] Erreurs traduites en français : permission refusée, carte retirée trop tôt, carte en lecture seule, carte pleine
- [ ] **(matériel)** Vérifier sur appareil qu'une carte programmée, scannée PWA ouverte, **n'ouvre pas** le navigateur sur le lien (Web NFC au premier plan prioritaire)

### Écriture via la passerelle ACR122U (plan 19)
- [x] `pcsc.c` / `windows.c` : commandes NTAG via le pass-through ACR122U (`FF 00 00 00 Lc D4 42 …`) : `READ 0x30`, `WRITE 0xA2` page par page (pages 4 et suivantes), CC page 3 (`E1 10 12 00`)
- [x] Dialogue avec le serveur : la passerelle doit connaître l'URL de chaque carte. **Retenu** : API `POST /api/bridge/card-link` avec un **jeton d'appareil** (voir plus bas)
  - [x] La passerelle lit l'UID et la zone NDEF, puis demande au serveur l'URL attendue (`uid` → `url`, 404 si la carte n'existe pas ou est en stock).
  - [x] Si le contenu correspond, rien à faire. Sinon elle écrit, relit, puis confirme (`markCardLinkWritten`).
  - [x] L'UID continue d'être tapé dans la caisse comme aujourd'hui, et l'écriture ne retarde pas la vente (elle se fait après l'envoi de l'UID ; si la carte est retirée trop tôt, on réessaie au scan suivant).
- [x] Jetons d'appareil : table `bridge_devices` (nom, hash du jeton, créé le, dernière utilisation, révoqué le). Génération et révocation dans Paramètres → « Lecteur de cartes USB ». Couplage par lien `scoutwallet-bridge://pair?url=…&token=…` (schéma d'URL macOS et Windows), ou par copier-coller dans le menu de la passerelle.
- [x] La route `/api/bridge/*` vérifie le jeton d'appareil (pas de session) ; à ajouter aux chemins publics de `src/proxy.ts`, la garde se fait dans le Route Handler
- [x] Menu de la passerelle : état « appairée / non appairée », dernier résultat d'écriture
- [x] `make nfc-bridge-package`, puis nouvelle version des installateurs

### UI d'administration
- [x] Fiche carte : badge « Lien non programmé », avec le bouton « Programmer le lien » (Android) ou « Posez la carte sur le lecteur » (passerelle)
- [x] Fin de la vente d'une carte (plan 05, écran CreationOK) : proposer de programmer le lien tout de suite
- [x] Liste des cartes (plan 14) : filtre « lien non programmé »

### Tests
- [x] Unitaires : `buildCardLinkUrl`, `encodeNdefUri` (octets attendus, longueur maximale NTAG213), `isExpectedCardLink`, génération du jeton
- [x] Services sur vraie base : `markCardLinkWritten` idempotent (et ignoré si le jeton a changé), nouveau jeton à la réattribution, `getPublicCardView` (pas de nom ni d'UID, opérations filtrées depuis la dernière attribution, carte en stock → introuvable)
- [x] API passerelle : jeton absent, révoqué ou invalide → 401 ; carte inconnue → 404 ; nominal
- [x] e2e : page publique (mobile et tablette), jeton inconnu, ancien jeton après réattribution, `NDEFReader.write` simulé depuis la fiche carte
- [ ] **(matériel)** Essais réels : Android + NTAG213 vierge ; ACR122U sur Mac (et Windows) ; reprogrammation d'une carte déjà écrite ; lecture du lien par un iPhone (XS ou plus récent) et un Android, écran verrouillé et déverrouillé

## Critères d'acceptation

- Une carte programmée, approchée d'un iPhone ou d'un Android sans application, ouvre la page de son solde.
- La page n'expose ni nom, ni contact, ni UID. Un jeton inconnu donne une page neutre.
- Le paiement par UID fonctionne toujours, en Web NFC comme avec la passerelle.
- Une carte n'est marquée comme programmée qu'après relecture conforme. `link_written_at` est renseigné, et la fiche n'affiche plus « Lien non programmé ».
- Une carte réattribuée reçoit un nouveau lien, l'ancien ne donne plus accès à rien, et une carte au contenu modifié est reprogrammée au scan suivant.
- La passerelle ne programme rien sans jeton d'appareil valide, et un jeton révoqué est refusé.

## Questions à trancher

1. **Domaine** pour `PUBLIC_CARD_BASE_URL`.
2. Couplage de la passerelle : lien `scoutwallet-bridge://` (plus simple pour l'utilisateur) ou copier-coller d'un code ?
3. Cartes déjà en circulation : les programmer au fil des scans (passerelle automatique, badge sur la fiche) ou lors d'une séance dédiée ?

## Choix d'implémentation (2026-12-04)

- **Logique NDEF côté serveur** (`src/lib/card-link.ts`, testé) : la passerelle n'encode ni ne décode rien. Elle envoie l'UID et les 144 octets lus (pages 4 à 39) à `POST /api/bridge/card-link` ; le serveur répond en texte brut `ok`, `write <cc> <octets>` ou `unknown`. Après écriture, la passerelle relit et renvoie le contenu : le serveur ne marque la carte programmée qu'à ce moment (relecture conforme).
- **APDU ACR122U** : pseudo-APDU PC/SC standard `FF B0 00 <page> 10` (lecture de 4 pages) et `FF D6 00 <page> 04 <4 octets>` (écriture d'une page) au lieu du pass-through `D4 42`, plus simple et pris en charge par le pilote. Le CC (page 3) n'est écrit que s'il est vierge (zone OTP).
- **Jeton public** : `replace(gen_random_uuid()::text, '-', '')` (122 bits, 32 hex) en valeur par défaut de colonne : les cartes existantes sont remplies à la migration. Nouveau jeton à la remise en stock (clôture d'une carte non gravée).
- **Web NFC** : programmation depuis la fiche (scan → contrôle du `serialNumber` → `write()` → « retirez puis reposez la carte » → relecture conforme → confirmation au serveur). Au scan depuis /scan, les URL lues remontent au serveur, qui met `link_written_at` à jour (conforme → renseigné ; différent → remis à nul, et un toast le signale).
- **Manifeste** : servi par une route (`/manifest.webmanifest`) et lié seulement par les layouts de l'app et de l'authentification, pas par `/s/`. Le service worker ignore `/s/`, et le composant d'enregistrement ne s'exécute pas sur `/s/`.

### Questions tranchées (à confirmer par l'unité)

1. **Domaine** : `PUBLIC_CARD_BASE_URL`, par défaut `BETTER_AUTH_URL`. À fixer avant la première programmation.
2. **Couplage** : les deux. Lien `scoutwallet-bridge://pair?url=…&token=…` (schéma enregistré par les installateurs macOS et Windows) **et** « Coller le lien d'appairage » dans le menu de la passerelle.
3. **Cartes en circulation** : programmées au fil des scans (passerelle automatique ; avertissement au scan Web NFC ; badge sur la fiche ; filtre « Lien non programmé » dans la liste pour une séance dédiée si besoin).

### Autres écarts

- Jeton : 32 caractères hexadécimaux (128 bits, 122 pour ceux générés par `gen_random_uuid()` à la migration).
- La page publique répond 200 avec un contenu neutre pour un jeton inconnu **et** pour une carte en stock (pas d'oracle). Limite de débit et en-têtes (`X-Robots-Tag`, `Referrer-Policy`, `Cache-Control: no-store`) posés dans `src/proxy.ts`.
- Une carte gravée rendue (archivée) garde son jeton : la famille la garde et voit « Carte rendue ». Seule la remise en stock change le jeton.
- Web NFC : vérification en deux contacts (écriture, puis « retirez et reposez la carte » pour la relecture). Une carte qui porte déjà le bon lien est confirmée sans écriture.
- Installateurs : macOS 1.2 (schéma d'URL dans `Info.plist`), Windows compilé avec `-lwinhttp`. `package.sh` compile désormais l'exe Windows dans Alpine amd64 (dépôts HTTPS) : le réseau local bloquait les paquets Debian en HTTP.

### Vérifications

- `make diagnostic` OK (281 tests) : `tests/unit/card-link.test.ts` (octets NDEF, préfixes, aller-retour, capacité NTAG213, décodage robuste), `rate-limit.test.ts`, `tests/integration/card-link.test.ts` (jeton, idempotence de `markCardLinkWritten`, rotation à la remise en stock, vue publique sans nom ni UID et filtrée depuis la dernière attribution, échange passerelle write → ok, jetons d'appareil, API 401 / 404 / 400 / 200).
- E2E (mobile, tablette, PC) : page publique (en-têtes, pas de manifeste, aucun nom ni UID), jeton inconnu, programmation Web NFC simulée (écriture + relecture), refus d'une autre carte, filtre de la liste, appairage et révocation.
- Passerelle macOS compilée (`make nfc-bridge-build`, sans avertissement) et `--check` OK avec un ACR122U branché ; exe Windows compilé (mingw, `-Wall` sans avertissement).
- **Reste à vérifier sur du vrai matériel** (aucune carte n'était posée sur le lecteur) : écriture d'une NTAG213 vierge par l'ACR122U (Mac puis Windows), reprogrammation d'une carte déjà écrite, Web NFC sur Android, lecture du lien par un iPhone et un Android (écran verrouillé et déverrouillé), et le fait qu'une carte programmée scannée PWA ouverte n'ouvre pas le navigateur.
