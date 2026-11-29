# 16 — Actualisation en direct (plusieurs caisses)

**Objectif** : plusieurs caisses (téléphones, tablettes, PC) tournent en même temps. Les **opérations du jour**, l'**historique**, le **tableau de bord**, la **liste des cartes** et la **fiche d'une carte** se mettent à jour d'eux-mêmes quand une autre caisse fait une opération, sans recharger la page. Même image Docker en prod, aucun service en plus.

**Dépendances** : 02 (journal, `runOperation`), 04, 09, 10, 14.

## Choix techniques

- **Server-Sent Events** (`EventSource`) plutôt que WebSocket : flux serveur → navigateur sur une simple Route Handler (`/api/live`), compatible avec le serveur Next standalone, les reverse proxies HTTP et la reconnexion automatique du navigateur. Le sens navigateur → serveur reste les Server Actions.
- **PostgreSQL `LISTEN/NOTIFY`** comme bus : triggers `AFTER INSERT ON transactions` et `AFTER INSERT OR UPDATE ON cards` (`FOR EACH STATEMENT`) → `pg_notify('wallet_events', <table>)`. Transactionnel (rien si rollback), indépendant du code applicatif, et fonctionne aussi avec plusieurs instances de l'app.
- Le flux ne transporte **aucune donnée** (seulement « transactions » / « cards ») : le client appelle `router.refresh()` et les Server Components relisent la base (le serveur reste la seule source de vérité, `requireAdmin()` s'applique comme d'habitude).
- Une seule connexion `LISTEN` par processus, répartie entre les clients SSE ; battement toutes les 25 s ; regroupement des rafraîchissements (300 ms) ; onglet masqué → rafraîchi au retour ; reconnexion → rafraîchissement pour rattraper les événements manqués.

## Tâches

- [x] Migration `0004_live_events.sql` (fonction + 2 triggers, aucune réécriture du journal)
- [x] `src/server/live.ts` : abonnement `LISTEN wallet_events` partagé + diffusion en mémoire
- [x] Route `GET /api/live` (SSE, `requireAdmin()`, en-têtes anti-buffering `no-transform`, `X-Accel-Buffering: no`)
- [x] Composant client `<LiveRefresh />` (EventSource, regroupement, visibilité, reconnexion)
- [x] Branché sur : accueil caisse, historique, tableau de bord, liste des cartes, fiche carte
- [x] Indicateur discret « En direct » (accessible) quand le flux est connecté
- [x] Tests : intégration (le trigger notifie après commit, pas après rollback), e2e (une opération faite dans un 2ᵉ onglet apparaît dans le 1ᵉʳ)

## Critères d'acceptation

- Une vente faite sur la caisse A apparaît en moins de 2 s dans les opérations du jour, l'historique et le tableau de bord ouverts sur la caisse B.
- Coupure réseau / redémarrage du serveur : le navigateur se reconnecte seul et se remet à jour.
- Aucune donnée ne transite par le flux ; une session expirée reçoit 401.

## Écarts et décisions prises en cours de route

- Reverse proxy de prod : rien à configurer pour Caddy ; pour Nginx, l'en-tête `X-Accel-Buffering: no` désactive la mise en tampon.
- Clôturé sans la suite e2e complète ni essai avec l'image de prod (POC, à la demande de l'utilisateur) : tests d'intégration et e2e ciblés verts.
