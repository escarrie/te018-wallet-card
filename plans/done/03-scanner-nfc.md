# 03 — Scanner NFC / lecteur USB & normalisation UID

**Objectif** : un hook unique `useCardScanner()` qui lit l'UID d'une carte via Web NFC (Android/Chrome) ou un lecteur USB HID, et une fonction de normalisation pure et testée.

**Dépendances** : 01.

## Maquettes liées

- [2b · Scan en cours](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Scan) — [`design/Scan.dc.html`](../../design/Scan.dc.html) : plein écran bleu, indicateur « NFC actif », animation d'ondes + carte en bois qui « flotte », « Saisir le numéro à la main », « Annuler »
- [État · NFC indisponible](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-ErreurNFC) — [`design/ErreurNFC.dc.html`](../../design/ErreurNFC.dc.html) : message + champ numéro + « Réglages NFC » + « Réessayer »
- [T1 · Tablette caisse](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabletCaisse) : scan permanent en colonne gauche (lecteur USB)

## Tâches

### Normalisation (`src/lib/uid.ts`)
- [x] `normalizeUid(raw: string, format: ReaderUidFormat): string` → hex minuscules sans séparateur (ex. `04a35f2b7c6180`)
  - accepte `:`, `-`, espaces, majuscules
  - `hex` : tel quel ; `hex-reversed` : inverse l'ordre des octets
  - `decimal` / `decimal-reversed` : `BigInt` → hex, padding à 7 octets (ou 4 pour UID courts), inversion éventuelle
  - rejette les entrées invalides (longueur ≠ 4/7/10 octets, caractères non hex)
- [x] `formatUidForDisplay(uid)` → `04:A3:5F:2B:7C:61:80`
- [x] Tests : chaque format, cas limites (zéros de tête en décimal, espaces parasites, Web NFC `serialNumber` déjà en `aa:bb:…`)
- [x] `READER_UID_FORMAT` lu côté serveur et exposé au client via le layout (pas de `NEXT_PUBLIC_` requis)

### Hook `useCardScanner({ onScan, enabled })`
- [x] Détection : `"NDEFReader" in window` → mode `webnfc`, sinon `keyboard`
- [x] Web NFC : `new NDEFReader().scan({ signal })`, écoute `reading` → `event.serialNumber` ; gestion `readingerror`, `NotAllowedError` (permission), `NotSupportedError` → état `unavailable`
- [x] Clavier HID : listener global `keydown` (ignoré si focus dans un champ texte réel), buffer de caractères, **détection par vitesse** (intervalle moyen < 35 ms, ≥ 8 caractères, terminé par Entrée), reset après 100 ms d'inactivité
- [x] Debounce : ignorer le même UID relu dans les 1,5 s
- [x] Nettoyage via `AbortController` au démontage
- [x] Retour : `{ mode, status: 'idle'|'scanning'|'unavailable'|'error', error, start, stop }`
- [x] Vibration courte (`navigator.vibrate`) + son optionnel au scan réussi

### Résolution côté serveur
- [x] Action `resolveCard(rawUid)` → normalise, cherche la carte, renvoie `{ kind: 'found', card } | { kind: 'unknown', uid }` ; redirection selon statut (active → fiche, bloquée → alerte, inconnue → proposition de création)
- [x] Action `findCardByNumber(number)` (fallback manuel)

### UI
- [x] Écran `/scan` fidèle à la maquette (animations CSS `ring` / `bob`)
- [x] Écran NFC indisponible avec explication selon le cas (navigateur non compatible / NFC désactivé / permission refusée)
- [x] Composant `<ScannerListener />` monté sur l'accueil caisse pour le mode USB permanent

## Critères d'acceptation

- Tests de `normalizeUid` verts pour les 4 formats.
- Sur Android Chrome : scan d'un NTAG213 → ouverture de la fiche.
- Sur PC avec lecteur USB : scan → fiche, sans qu'une frappe humaine dans la recherche ne déclenche un faux scan.

## Écarts et décisions prises en cours de route

- La normalisation se fait **côté serveur** dans `resolveCard(rawUid, source)` : Web NFC → format `hex`, lecteur USB → `READER_UID_FORMAT`. Le format est aussi exposé au client (`ReaderConfigProvider`) pour les écrans qui en auront besoin.
- Détection clavier extraite en fonction pure testée (`src/lib/keystroke-detector.ts` : `KeystrokeDetector`, `ScanDebouncer`).
- Sur `/scan` en mode lecteur USB (PC / iPad), les libellés s'adaptent (« Passez la carte sur le lecteur ») ; sur un mobile sans Web NFC, l'écran « NFC indisponible » s'affiche directement.
- Bouton « Réglages NFC » : affiche l'aide d'activation (une page web ne peut pas ouvrir les réglages Android).
- `parseCardNumber` déplacé dans `src/lib/card-number.ts` (utilisable côté serveur par `/cards/find`).
- Les écrans cibles (fiche, carte bloquée, carte inconnue) sont livrés aux plans 04/05 : le routage (`src/lib/card-routes.ts`) est en place.
- Critères matériels (NTAG213 sur Android, lecteur USB réel) : **à vérifier sur appareil** ; couverts en e2e par un `NDEFReader` simulé et une frappe clavier rapide simulée (mobile, tablette, PC).
