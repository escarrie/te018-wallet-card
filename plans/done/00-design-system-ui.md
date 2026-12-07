# 00 — Design system & composants UI

**Objectif** : traduire les maquettes en tokens Tailwind + composants shadcn/ui réutilisables, pour que les plans 04 à 10 n'aient plus qu'à assembler des écrans.

**Dépendances** : peut démarrer en parallèle du plan 01 (nécessite juste Next.js + Tailwind + shadcn installés).

## Maquettes liées

- Toutes. Références principales :
  - [Main](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Main) — [`design/Main.dc.html`](../../design/Main.dc.html) (header, bouton scan, raccourcis)
  - [Carte](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Carte) — [`design/Carte.dc.html`](../../design/Carte.dc.html) (badges, montant XXL, liste de transactions)
  - [SideNav](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-SideNav) — [`design/SideNav.dc.html`](../../design/SideNav.dc.html)
  - États : [Chargement](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-Chargement), [ListeVide](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-ListeVide), [VenteOK](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-VenteOK), [HorsConnexion](https://claude.ai/artifact/UQMF5CmLgh9ftNCYdPcFi3#artboard-HorsConnexion)

## Tokens (relevés dans les maquettes)

| Token | Valeur | Usage |
|---|---|---|
| `background` | `#F5F6F8` | fond d'écran |
| `surface` | `#FFFFFF` | cartes, champs |
| `foreground` | `#161B26` | texte principal |
| `muted-foreground` | `#5B6372` / `#3B4456` | texte secondaire / labels |
| `border` | `#E1E4EA` (cartes) · `#CDD2DB` (champs) | |
| `primary` | `#2647B5` | boutons principaux, focus |
| `primary-strong` | `#1B3A8F` | header bleu, bouton scan, montants |
| `primary-soft` | `#E8EDFB` | fond d'icônes, boutons secondaires |
| `brand-red` | `#C8102E` | liseré TE018 (bande bleu/rouge) |
| `success` / `success-soft` | `#18794E` / `#E3F4EA` | statut actif, crédits |
| `warning` / `warning-soft` | `#8A5300` / `#FDF3E1` | expire bientôt, planifiée |
| `danger` | `#B42318` | bloquée, perdue, erreurs |
| `unit` / `unit-soft` | `#9F1239` / `#FCEBEC` | reversements à l'unité |
| `wood` / `wood-border` / `wood-ink` | `#C9925A` / `#8A5A2B` / `#5C3612` | visuel carte en bois |
| `engraved` / `engraved-ink` | `#F3E6D6` / `#6B3F17` | badge « Gravée », vente de carte |
| `section-baladins` | `#0F2259` | pastille Baladins, texte blanc (*ajouté par le plan 22*) |
| `section-louveteaux` | `#1E6B3A` | pastille Louveteaux, texte blanc (*plan 22*) |
| `section-eclaireurs` | `#2647B5` | pastille Éclaireurs, texte blanc (*plan 22*) |
| `section-pionniers` | `#C8102E` | pastille Pionniers, texte blanc (*plan 22*) |
| `section-staff` | `#5B3AA8` | pastille Staff d'Unité, texte blanc (*plan 22*) |

- Police : **Inter** (400–800) via `next/font/google`.
- Rayons : 12 / 14 / 16 / 18 / 20 / 24 / 28 px. Cibles tactiles ≥ 44 px, boutons principaux 56–62 px.
- Montants : `font-variant-numeric: tabular-nums`, solde fiche carte 60 px / 800.
- Icônes : SVG trait (lucide-react couvre tout : `Nfc`, `Search`, `ArrowLeftRight`, `Package`, `BarChart3`, `Clock`, `Store`, `Settings`, `WifiOff`…).
- Pas de dark mode en V1 (usage extérieur, contraste maximal).
- Couleurs des sections (ajouté par le plan 22) : source TypeScript `SECTION_COLORS` (`src/lib/sections.ts`), reprise par les variables `--section-<id>` de `globals.css` (égalité vérifiée par `tests/unit/sections.test.ts`). Composants `SectionBadge` / `SectionBadges` et `SectionToggleGroup`.

## Tâches

- [x] Configurer les tokens dans `globals.css` (variables CSS shadcn) + `tailwind` theme
- [x] Installer les composants shadcn : button, input, label, form, dialog, sheet, tabs, badge, toast (sonner), select, switch, table, skeleton, alert
- [x] Composants métier (`src/components/`) :
  - [x] `AppHeader` (logo unité, titre, utilisateur connecté, bouton retour / paramètres)
  - [x] `BrandStripe` (bande bleu/rouge en haut des blocs bleus)
  - [x] `WoodCard` — visuel carte en bois (`#042`, texte gravé)
  - [x] `StatusBadge` (active, expire bientôt, bloquée, en stock, rendue, expirée)
  - [x] `Money` — formatage centimes → `13,50 €` (fonction pure `formatCents` testée, locale `fr-BE`)
  - [x] `AmountDisplay` (XXL) et `BalancePreview` (avant → après)
  - [x] `TransactionRow` (icône typée + libellé + méta + montant coloré) — mapping type → couleur/icône comme dans Historique
  - [x] `Stepper` (« Étape 2 sur 6 ») pour les flux 05 / 06
  - [x] `NumericKeypad` + `QuickAmounts` (5/10/20 €)
  - [x] `ChoiceCard` (radio en carte, utilisé pour motifs, gravure, destination du solde)
  - [x] `CardNumberSearch` (champ `#` + bouton loupe)
  - [x] `SideNav` (tablette/desktop, item actif en blanc)
- [x] États génériques : `LoadingState` (skeleton), `EmptyState`, `SuccessScreen` (retour visuel fort), `OfflineBanner`
- [x] Hook `useOnlineStatus()` + `OfflineBanner` global dans le layout ; contexte qui désactive les actions de vente/recharge
- [x] Layouts : mobile (header + contenu), tablette portrait ≥ 768 px et paysage ≥ 1024 px (SideNav 240 px + contenu fluide, gabarits 2 colonnes réutilisables) — décision 9
- [x] Page `/dev/ui` (dev uniquement) qui affiche tous les composants pour comparaison visuelle avec le canvas

## Critères d'acceptation

- Chaque composant et gabarit s'affiche correctement en mobile (390 px), tablette portrait (820 px) et paysage (1180 px).

- Les écrans Main et Carte reconstruits avec ces composants sont visuellement fidèles aux maquettes à 390 px.
- `formatCents` testé (0, négatifs, milliers `1 284,50 €`).
- Contraste texte ≥ 4.5:1 sur tous les tokens utilisés pour du texte.

## Écarts et décisions prises en cours de route

- **Responsive mobile + tablette/PC (décision 9)** : demandé en cours de plan. Les maquettes tablette `Tab*` (31 écrans, page « Tablette & desktop » du canvas) ont été re-téléchargées dans `design/`. Gabarit : `ScreenLayout` = `ContextPanel` 380 px (maquette TabletContext) + écran mobile dans une colonne de 680 px dès 1024 px ; SideNav en barre d'icônes (76 px) en tablette portrait, complète (220 px) dès 1024 px, liens dans l'ordre de la maquette. `AuthShell` reprend TabLogin (panneau bleu 600 px + formulaire) dès 1024 px.
- **`formatCents` maison** (pas `Intl`) : formatage identique serveur/navigateur (pas d'écart d'hydratation selon l'ICU). Espaces insécables, signe moins typographique `−`. `parseEuroToCents` (prévu au plan 08) écrit et testé ici.
- **`--wood-ink` foncé** (`#4A2A0E` au lieu de `#5C3612`) pour que le texte gravé atteigne 4,5:1 sur le bois ; contraste de toutes les paires de tokens vérifié par `tests/unit/contrast.test.ts`.
- **Référentiel partagé** `src/lib/domain.ts` (statuts, types de transaction, `affectsBalance`, sections) et `src/lib/transaction-display.ts` (pastilles/couleurs de l'historique), utilisés par les plans suivants.
- Composants shadcn installés via `shadcn add` (import `cn` corrigé vers `@/lib/utils`, `next-themes` retiré du Toaster).
- Tests e2e : projets Playwright `mobile` (390), `tablette` (820) et `pc` (1280). Note : Chromium force HTTPS sur l'hôte `app` (TLD `.app` en HSTS préchargé) → utiliser `sw-app` / `app-e2e`.
