# Plans d'implémentation — Scout Wallet (TE018)

Source fonctionnelle : [`project.md`](../project.md)
Maquettes : canvas Design « Porte-monnaie NFC — Unité scoute »
→ https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3
Copie locale des maquettes (sources `.dc.html`, lecture seule) : [`design/`](../design/)

## Organisation

```
plans/
  README.md        ← ce fichier (index + correspondance maquettes ↔ plans)
  todo/            ← plans à faire (un fichier = un lot livrable)
  doing/           ← (à créer) plan en cours — déplacer le fichier ici
  done/            ← (à créer) plans terminés
```

Chaque plan contient : objectif, dépendances, **maquettes liées** (lien canvas + fichier local), tâches cochables, critères d'acceptation.

Lien direct vers un écran du canvas : `https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-<Nom>` (ex. `#artboard-Carte`). Pour jouer le prototype depuis un écran : `#play-<Nom>`.

## Ordre de livraison

| # | Plan | Dépend de |
|---|---|---|
| 00 | [Design system & composants UI](done/00-design-system-ui.md) | — |
| 01 | [Setup projet & authentification (compte admin unique)](done/01-setup-projet-auth.md) | — |
| 02 | [Modèle de données & services transactionnels](done/02-modele-donnees-services.md) ⚠️ **checkpoint : valider le schéma** | 01 |
| 03 | [Scanner NFC / USB & normalisation UID](done/03-scanner-nfc.md) | 01 |
| 04 | [Accueil, scan, fiche carte, recharge, vente](done/04-flux-carte-operations.md) | 00, 02, 03 |
| 05 | [Création / vente / réattribution de carte](done/05-creation-vente-carte.md) | 04 |
| 06 | [Blocage, carte perdue, transfert, clôture](done/06-blocage-transfert-cloture.md) | 04, 05 |
| 07 | [Activités (points de vente)](done/07-activites.md) | 02, 08 |
| 08 | [Catégories, produits, paramètres](done/08-catalogue-parametres.md) | 00, 02 |
| 09 | [Tableau de bord, historique, péremption](done/09-dashboard-historique-peremption.md) | 02, 04 |
| 10 | [Tablette caisse, PWA & déploiement](done/10-pwa-tablette-deploiement.md) | tout |
| 11 | [Coût d'achat des cartes](done/11-cout-carte.md) | 02, 05, 08, 09 |
| 12 | [Retirer l'activité en cours, Paramètres tablette](done/12-retirer-activite.md) | 04, 07, 08 |
| 13 | [Le scan ouvre la vente de produits](done/13-scan-vers-vente.md) | 03, 04, 07, 12 |
| 14 | [Liste des cartes](done/14-liste-cartes.md) | 02, 04, 09 |
| 15 | [Gestion des utilisateurs (staff / animateurs)](todo/15-gestion-utilisateurs.md) | 01, 08, 10 — remplace la décision 3 |
| 16 | [Actualisation en direct (plusieurs caisses)](done/16-actualisation-direct.md) | 02, 04, 09, 10, 14 |
| 17 | [Sections multiples et caution des cartes gravées](done/17-sections-multiples-caution-gravee.md) | 02, 05, 06, 14 |
| 18 | [Sauvegarde complète et restauration](done/18-sauvegarde-restauration.md) | 01, 08, 10 |
| 19 | [Passerelle NFC (ACR122U) et installateurs](done/19-passerelle-nfc.md) | 03, 08 |
| 20 | [Consultation publique du solde (lien NFC sur la carte)](done/20-consultation-publique-solde.md) | 02, 03, 04, 05, 19 — nuance la décision 3 |
| 21 | [Identité du détenteur : nom et prénom, totem, ou les deux](done/21-identite-totem.md) | 02, 04, 05, 06, 09, 13, 14 |
| 22 | [Produits liés aux sections et couleurs des sections](done/22-sections-produits-couleurs.md) | 00, 07, 08, 17 |
| 23 | [Barre de navigation mobile et installation de la web app](done/23-navigation-mobile-installation.md) | 00, 08, 10 — nuance la décision 9 |
| 24 | [Vendre depuis le lien public de la carte (animateur connecté)](done/24-vente-depuis-lien-public.md) | 12, 13, 20 |
| 25 | [Gestion du stock des produits (quantités)](done/25-gestion-stock.md) | 02, 04, 08, 10 |
| 26 | [Gains par section : produits, activités multi-sections, tableau de bord](done/26-gains-par-section.md) | 07, 09, 17, 22 — modifie la décision 17 |
| 27 | [Mode développeur et fusion de produits](done/27-mode-developpeur-fusion-produits.md) | 08, 25, 26 |
| 28 | [Section « Iama »](done/28-section-iama.md) | 17, 22, 26 |
| 29 | [Export CSV : une ligne par produit vendu](done/29-export-csv-produits.md) | 09, 25 |
| 30 | [Écran Produits : affichage en cartes ou en liste](done/30-vue-produits-cartes.md) | 04, 08, 22, 25 |
| 31 | [Affichage téléphone : encoche, barre d'état et barre du bas](done/31-affichage-telephone-zones-sures.md) | 10, 23 |
| 32 | [Icône de l'app et du site : logo de l'unité](done/32-icone-unite.md) | 10 |
| 33 | [Logo de l'unité dans les écrans](done/33-logo-unite-ecrans.md) | 32 |
| 34 | [Logo : contourner le cache des anciennes icônes](done/34-logo-cache-service-worker.md) | 32, 33 |
| 35 | [Favicon et icône d'écran d'accueil : noms versionnés](done/35-icones-versionnees.md) | 32, 34 |

00 et 01 peuvent avancer en parallèle. 07 et 08 sont liés (une activité référence des produits) : faire 08 avant la partie « produits de l'activité » de 07.

## Correspondance maquettes ↔ plans

| Écran (canvas) | Fichier | Plan |
|---|---|---|
| 1 · Connexion admin | [Login](../design/Login.dc.html) | 01 |
| 2 · Accueil / scan | [Main](../design/Main.dc.html) | 04 |
| 2b · Scan en cours | [Scan](../design/Scan.dc.html) | 03, 04 |
| 3 · Fiche carte (scénarios active / bientôt / expirée / hors ligne) | [Carte](../design/Carte.dc.html) | 04 |
| 4 · Recharge / débit manuel | [Recharge](../design/Recharge.dc.html) | 04 |
| 5 · Vente de produits | [Vente](../design/Vente.dc.html) | 04 |
| 6.1 → 6.7 · Vente d'une carte | [Creation1](../design/Creation1.dc.html) … [Creation6](../design/Creation6.dc.html), [CreationOK](../design/CreationOK.dc.html) | 05 |
| 7.1 · Blocage | [Blocage](../design/Blocage.dc.html) | 06 |
| 7.2 · Carte bloquée scannée | [CarteBloquee](../design/CarteBloquee.dc.html) | 06 |
| 7.3 · Nouvelle carte + transfert gratuit | [CartePerdue](../design/CartePerdue.dc.html) | 06 |
| 7.4 / 7.5 · Transfert | [Transfert1](../design/Transfert1.dc.html), [Transfert2](../design/Transfert2.dc.html) | 06 |
| 8 · Rendre / clôturer | [Restitution](../design/Restitution.dc.html) | 06 |
| 10a / 10b · Activités | [Activites](../design/Activites.dc.html), [ActiviteDetail](../design/ActiviteDetail.dc.html) | 07 |
| 11 · Catégories (mobile) / D4 (desk) | [Categories](../design/Categories.dc.html), [CategoriesDesk](../design/CategoriesDesk.dc.html) | 08 |
| 12 · Produits / 12b formulaire / D3 (desk) | [Produits](../design/Produits.dc.html), [ProduitForm](../design/ProduitForm.dc.html), [ProduitsDesk](../design/ProduitsDesk.dc.html) | 08 |
| 15 · Paramètres | [Parametres](../design/Parametres.dc.html) | 08 |
| 13 · Tableau de bord / D1 (desk) | [Dashboard](../design/Dashboard.dc.html), [DashboardDesk](../design/DashboardDesk.dc.html) | 09 |
| 14 · Historique / D2 (desk) | [Historique](../design/Historique.dc.html), [HistoriqueDesk](../design/HistoriqueDesk.dc.html) | 09 |
| État · carte inconnue | [CarteInconnue](../design/CarteInconnue.dc.html) | 04, 05 |
| État · carte en stock | [CarteRestituee](../design/CarteRestituee.dc.html) | 05 |
| État · NFC indisponible | [ErreurNFC](../design/ErreurNFC.dc.html) | 03 |
| État · solde insuffisant | [SoldeInsuffisant](../design/SoldeInsuffisant.dc.html) (→ Vente scénario `insuffisant`) | 04 |
| État · chargement / liste vide / succès | [Chargement](../design/Chargement.dc.html), [ListeVide](../design/ListeVide.dc.html), [VenteOK](../design/VenteOK.dc.html) | 00 |
| État · expire bientôt / expirée / hors connexion | [CarteBientot](../design/CarteBientot.dc.html), [CarteExpiree](../design/CarteExpiree.dc.html), [HorsConnexion](../design/HorsConnexion.dc.html) (→ Carte scénarios) | 04, 09 |
| T1 / T2 · Tablette caisse & vente | [TabletCaisse](../design/TabletCaisse.dc.html), [TabletVente](../design/TabletVente.dc.html) | 10 |
| 16 · Liste des cartes | [Cartes](../design/Cartes.dc.html) | 14 |
| 17 / 17b · Utilisateurs, inviter / modifier | [Utilisateurs](../design/Utilisateurs.dc.html), [UtilisateurForm](../design/UtilisateurForm.dc.html) | 15 |
| Composant · navigation latérale | [SideNav](../design/SideNav.dc.html) | 00, 14, 15 |
| Composant · panneau de contexte (tablette / PC) | [TabletContext](../design/TabletContext.dc.html) | 00 |

### Écrans tablette / PC (page « Tablette & desktop » du canvas, 1280 × 800)

Gabarit commun : SideNav 220 px + panneau de contexte 380 px (`ContextPanel`) + écran mobile dans une colonne de 680 px (`ScreenLayout`). Sous 1024 px, l'écran mobile s'affiche seul (SideNav en barre d'icônes dès 768 px).

| Écran tablette | Écran mobile réutilisé | Plan |
|---|---|---|
| [TabLogin](../design/TabLogin.dc.html) (mise en page propre : panneau bleu 600 px + formulaire) | Login | 01 |
| [TabScan](../design/TabScan.dc.html), [TabErreurNFC](../design/TabErreurNFC.dc.html) | Scan, ErreurNFC | 03 |
| [TabRecharge](../design/TabRecharge.dc.html), [TabCarteInconnue](../design/TabCarteInconnue.dc.html), [TabSoldeInsuffisant](../design/TabSoldeInsuffisant.dc.html), [TabVenteOK](../design/TabVenteOK.dc.html), [TabCarteBientot](../design/TabCarteBientot.dc.html), [TabCarteExpiree](../design/TabCarteExpiree.dc.html), [TabHorsConnexion](../design/TabHorsConnexion.dc.html), [TabChargement](../design/TabChargement.dc.html), [TabListeVide](../design/TabListeVide.dc.html) | Recharge, CarteInconnue, Vente, VenteOK, Carte, Chargement, ListeVide | 04 (00 pour les états) |
| [TabCreation1](../design/TabCreation1.dc.html) … [TabCreation6](../design/TabCreation6.dc.html), [TabCreationOK](../design/TabCreationOK.dc.html), [TabCarteStock](../design/TabCarteStock.dc.html) | Creation1…6, CreationOK, CarteRestituee | 05 |
| [TabBlocage](../design/TabBlocage.dc.html), [TabCarteBloquee](../design/TabCarteBloquee.dc.html), [TabCartePerdue](../design/TabCartePerdue.dc.html), [TabTransfert1](../design/TabTransfert1.dc.html), [TabTransfert2](../design/TabTransfert2.dc.html), [TabRestitution](../design/TabRestitution.dc.html) | Blocage, CarteBloquee, CartePerdue, Transfert1/2, Restitution | 06 |
| [TabActivites](../design/TabActivites.dc.html), [TabActiviteDetail](../design/TabActiviteDetail.dc.html) | Activites, ActiviteDetail | 07 |
| [TabProduitForm](../design/TabProduitForm.dc.html), [TabParametres](../design/TabParametres.dc.html) | ProduitForm, Parametres | 08 |
| [TabletCaisse](../design/TabletCaisse.dc.html), [TabletVente](../design/TabletVente.dc.html) | (dédiés) | 10 |
| [TabCartes](../design/TabCartes.dc.html) | Cartes | 14 |
| [TabUtilisateurs](../design/TabUtilisateurs.dc.html), [TabUtilisateurForm](../design/TabUtilisateurForm.dc.html) | Utilisateurs, UtilisateurForm | 15 |


## Décisions (prennent le pas sur `project.md`)

1. **Activités (points de vente)** — **retenues, comme sur le design** (10a/10b, sélecteur sur l'accueil, filtre dashboard/historique). Modèle de données : plan 02 ; écrans : plan 07.
2. **Couleurs de l'unité** — bleu/rouge TE018 (Scouts de Châtelineau) comme sur les maquettes, à la place des « verts forêt, beige/kraft » de la spec. Le bois/kraft reste réservé aux visuels de carte.
3. **Un seul compte admin, pas de rôles** — pas de rôle `caisse`, **aucun écran de gestion des utilisateurs**. Toutes les fonctions sont accessibles une fois connecté (plan 01).
4. **Identifiants initiaux `admin` / `admin`** — changement obligatoire (mot de passe + email) à la première connexion **en production uniquement** ; rien à faire en local / dev.
5. **« Mot de passe oublié »** — envoi d'un email avec lien de réinitialisation (SMTP ; Mailpit en dev).
6. **Débit manuel** — réutilise l'écran Recharge (onglet « Débiter »).
7. **Organisation du projet calquée sur `~/workspace/pinggame/api-v2`** : tout tourne dans Docker (Dockerfile multi-stage `dev`/`prod`/`staging`, `init.sh`, docker-compose avec `db`/`app`/`minio`/`mailpit`), piloté par un **Makefile** (`make init-project`, `make unittest`, `make build-push-prod TAG=…`), hooks git, pipelines GitHub Actions. Détails : plans 01 et 10.
8. **Paramètre « argent dormant » (12 mois)** — présent dans Paramètres sur la maquette, en plus des paramètres listés dans la spec.
9. **Tous les écrans sont responsive mobile + tablette** (demande du 28/11/2026) — y compris ceux qui n'ont qu'une maquette mobile. Points de rupture : mobile < 768 px (maquettes 390 px), tablette portrait 768–1023 px, tablette paysage / desktop ≥ 1024 px. La SideNav apparaît dès 768 px ; sur tablette, les écrans mobiles passent en 2 colonnes quand c'est utile (fiche carte, recharge, vente avec panier fixe façon TabletVente, parcours de création). Les tests Playwright tournent en mobile, tablette portrait et tablette paysage.
10. **Le scan ouvre la vente de produits** (demande du 29/11/2026) — une carte active scannée (ou saisie par son numéro sur l'écran Scan) ouvre directement « Vendre des produits » : produits de l'activité de l'appareil, sinon **tout le catalogue actif** (on ne redemande plus l'activité). La fiche / l'historique reste accessible via la recherche par numéro de l'accueil et le bouton retour de la vente (plan 13).
11. **Sections multiples** (demande du 29/11/2026) — un membre, donc sa carte, peut être lié à plusieurs sections (plan 17).
12. **Caution des cartes gravées** (demande du 29/11/2026) — une carte gravée n'est jamais reprise : la caution n'est pas rendue à la clôture, seul le solde est remboursé ou reversé (plan 17).
13. **Passerelle NFC hors Docker** (demande du 30/11/2026) — le lecteur ACR122U passe par un programme installé sur l'ordinateur (plan 19).
14. **Carte inexistante scannée** (demande du 30/11/2026) — ouvre directement la vente de carte, UID déjà rempli, sans passer par l'écran « Carte inconnue ».
15. **Consultation publique du solde** (demande du 04/12/2026) — exception à « les détenteurs n'ont aucune interface » : une page publique `/s/<jeton>`, sans compte, montre le solde d'une carte. Le lien est inscrit sur la carte (NDEF, **sans verrouillage**) depuis Android (Web NFC) ou la passerelle ACR122U, et reprogrammé si besoin (réattribution, contenu modifié). Les iPhone ne font que lire le lien (plan 20).
16. **Identité du détenteur** (demande du 04/12/2026) — une carte se vend avec nom et prénom, **ou** totem, **ou** les deux (le prénom et le nom restent indissociables). Sur les écrans d'opération après un scan, le totem s'affiche à la place du prénom s'il existe (plan 21).
17. **Produits par section et couleurs des sections** (demande du 04/12/2026) — un produit peut être lié à une ou plusieurs sections (aucune = « Unité »), sans restreindre la vente. Chaque section a sa couleur pleine avec un texte blanc : Baladins bleu foncé, Louveteaux vert foncé, Éclaireurs bleu roi, Pionniers rouge (plan 22).
18. **Navigation téléphone** (demande du 07/12/2026) — sous 768 px, une barre d'onglets fixe en bas (Caisse, Cartes, Activités, Tableau de bord, Plus), masquée sur les écrans de tâche. Paramètres propose d'installer la web app (plan 23).
19. **Vendre depuis le lien public** (demande du 07/12/2026) — un animateur connecté qui ouvre `/s/<jeton>` voit « Vendre » (activité de l'appareil) ; un visiteur anonyme voit la page inchangée (plan 24).
20. **Stock des produits** (demande du 07/12/2026) — quantités seulement, suivi facultatif par produit, décrément atomique à la vente, journal `stock_movements` en ajout seul (plan 25).
21. **Gains par section** (demande du 07/12/2026) — l'argent d'une vente revient aux sections du produit, sinon aux sections de l'activité selon leurs pourcentages (le reste à l'Unité), sinon à l'Unité. Calculé à la lecture, ventes passées comprises, sans toucher au journal. Une activité peut avoir plusieurs sections. Modifie la décision 17 : la section d'un produit a désormais un effet sur les rapports (toujours pas sur la vente) (plan 26).
22. **Mode développeur** (demande du 07/12/2026) — paramètre global qui ouvre des options avancées, dont la fusion de produits (sans réécrire le journal : `products.merged_into_id`) (plan 27).
23. **Section « Iama »** (demande du 07/12/2026) — sixième section de l'unité, entre Pionniers et Staff d'Unité : pastille « IAM », couleur pleine sarcelle `#0E6B6B` (texte blanc, contraste AA). Disponible partout où une section se choisit (membres, produits, activités, gains par section) (plan 28).
24. **Export CSV de l'historique** (demande du 07/12/2026) — colonnes : Date, Heure, Activité, Type, Carte, Détenteur, Produit, Quantité, Détail, Montant produit, Montant total, Solde carte après, Stock après. Une ligne par produit vendu ; montant total et solde sur la première ligne de la vente seulement. Les colonnes Utilisateur et Suspecte disparaissent de l'export (plan 29).
