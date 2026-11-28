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

- Police : **Inter** (400–800) via `next/font/google`.
- Rayons : 12 / 14 / 16 / 18 / 20 / 24 / 28 px. Cibles tactiles ≥ 44 px, boutons principaux 56–62 px.
- Montants : `font-variant-numeric: tabular-nums`, solde fiche carte 60 px / 800.
- Icônes : SVG trait (lucide-react couvre tout : `Nfc`, `Search`, `ArrowLeftRight`, `Package`, `BarChart3`, `Clock`, `Store`, `Settings`, `WifiOff`…).
- Pas de dark mode en V1 (usage extérieur, contraste maximal).

## Tâches

- [ ] Configurer les tokens dans `globals.css` (variables CSS shadcn) + `tailwind` theme
- [ ] Installer les composants shadcn : button, input, label, form, dialog, sheet, tabs, badge, toast (sonner), select, switch, table, skeleton, alert
- [ ] Composants métier (`src/components/`) :
  - [ ] `AppHeader` (logo unité, titre, utilisateur connecté, bouton retour / paramètres)
  - [ ] `BrandStripe` (bande bleu/rouge en haut des blocs bleus)
  - [ ] `WoodCard` — visuel carte en bois (`#042`, texte gravé)
  - [ ] `StatusBadge` (active, expire bientôt, bloquée, en stock, rendue, expirée)
  - [ ] `Money` — formatage centimes → `13,50 €` (fonction pure `formatCents` testée, locale `fr-BE`)
  - [ ] `AmountDisplay` (XXL) et `BalancePreview` (avant → après)
  - [ ] `TransactionRow` (icône typée + libellé + méta + montant coloré) — mapping type → couleur/icône comme dans Historique
  - [ ] `Stepper` (« Étape 2 sur 6 ») pour les flux 05 / 06
  - [ ] `NumericKeypad` + `QuickAmounts` (5/10/20 €)
  - [ ] `ChoiceCard` (radio en carte, utilisé pour motifs, gravure, destination du solde)
  - [ ] `CardNumberSearch` (champ `#` + bouton loupe)
  - [ ] `SideNav` (tablette/desktop, item actif en blanc)
- [ ] États génériques : `LoadingState` (skeleton), `EmptyState`, `SuccessScreen` (retour visuel fort), `OfflineBanner`
- [ ] Hook `useOnlineStatus()` + `OfflineBanner` global dans le layout ; contexte qui désactive les actions de vente/recharge
- [ ] Layouts : mobile (header + contenu), tablette/desktop (SideNav 240 px + contenu fluide)
- [ ] Page `/dev/ui` (dev uniquement) qui affiche tous les composants pour comparaison visuelle avec le canvas

## Critères d'acceptation

- Les écrans Main et Carte reconstruits avec ces composants sont visuellement fidèles aux maquettes à 390 px.
- `formatCents` testé (0, négatifs, milliers `1 284,50 €`).
- Contraste texte ≥ 4.5:1 sur tous les tokens utilisés pour du texte.
