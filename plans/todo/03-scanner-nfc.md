# 03 — Scanner NFC / lecteur USB & normalisation UID

**Objectif** : un hook unique `useCardScanner()` qui lit l'UID d'une carte via Web NFC (Android/Chrome) ou un lecteur USB HID, et une fonction de normalisation pure et testée.

**Dépendances** : 01.

## Maquettes liées

- [2b · Scan en cours](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Scan) — [`design/Scan.dc.html`](../../design/Scan.dc.html) : plein écran bleu, indicateur « NFC actif », animation d'ondes + carte en bois qui « flotte », « Saisir le numéro à la main », « Annuler »
- [État · NFC indisponible](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-ErreurNFC) — [`design/ErreurNFC.dc.html`](../../design/ErreurNFC.dc.html) : message + champ numéro + « Réglages NFC » + « Réessayer »
- [T1 · Tablette caisse](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-TabletCaisse) : scan permanent en colonne gauche (lecteur USB)

## Tâches

### Normalisation (`src/lib/uid.ts`)
- [ ] `normalizeUid(raw: string, format: ReaderUidFormat): string` → hex minuscules sans séparateur (ex. `04a35f2b7c6180`)
  - accepte `:`, `-`, espaces, majuscules
  - `hex` : tel quel ; `hex-reversed` : inverse l'ordre des octets
  - `decimal` / `decimal-reversed` : `BigInt` → hex, padding à 7 octets (ou 4 pour UID courts), inversion éventuelle
  - rejette les entrées invalides (longueur ≠ 4/7/10 octets, caractères non hex)
- [ ] `formatUidForDisplay(uid)` → `04:A3:5F:2B:7C:61:80`
- [ ] Tests : chaque format, cas limites (zéros de tête en décimal, espaces parasites, Web NFC `serialNumber` déjà en `aa:bb:…`)
- [ ] `READER_UID_FORMAT` lu côté serveur et exposé au client via le layout (pas de `NEXT_PUBLIC_` requis)

### Hook `useCardScanner({ onScan, enabled })`
- [ ] Détection : `"NDEFReader" in window` → mode `webnfc`, sinon `keyboard`
- [ ] Web NFC : `new NDEFReader().scan({ signal })`, écoute `reading` → `event.serialNumber` ; gestion `readingerror`, `NotAllowedError` (permission), `NotSupportedError` → état `unavailable`
- [ ] Clavier HID : listener global `keydown` (ignoré si focus dans un champ texte réel), buffer de caractères, **détection par vitesse** (intervalle moyen < 35 ms, ≥ 8 caractères, terminé par Entrée), reset après 100 ms d'inactivité
- [ ] Debounce : ignorer le même UID relu dans les 1,5 s
- [ ] Nettoyage via `AbortController` au démontage
- [ ] Retour : `{ mode, status: 'idle'|'scanning'|'unavailable'|'error', error, start, stop }`
- [ ] Vibration courte (`navigator.vibrate`) + son optionnel au scan réussi

### Résolution côté serveur
- [ ] Action `resolveCard(rawUid)` → normalise, cherche la carte, renvoie `{ kind: 'found', card } | { kind: 'unknown', uid }` ; redirection selon statut (active → fiche, bloquée → alerte, inconnue → proposition de création)
- [ ] Action `findCardByNumber(number)` (fallback manuel)

### UI
- [ ] Écran `/scan` fidèle à la maquette (animations CSS `ring` / `bob`)
- [ ] Écran NFC indisponible avec explication selon le cas (navigateur non compatible / NFC désactivé / permission refusée)
- [ ] Composant `<ScannerListener />` monté sur l'accueil caisse pour le mode USB permanent

## Critères d'acceptation

- Tests de `normalizeUid` verts pour les 4 formats.
- Sur Android Chrome : scan d'un NTAG213 → ouverture de la fiche.
- Sur PC avec lecteur USB : scan → fiche, sans qu'une frappe humaine dans la recherche ne déclenche un faux scan.
