import type { Section } from "@/lib/domain";
import { memberPlainName } from "@/lib/member";

/** État du parcours « Vente d'une carte » (réducteur pur, sauvegardé en sessionStorage). */
export interface MemberDraft {
  firstName: string;
  lastName: string;
  totem: string;
  sections: Section[];
  parentName: string;
  parentPhone: string;
  parentEmail: string;
}

export interface WizardState {
  step: 1 | 2 | 3 | 4 | 5 | 6;
  opId: string;
  uid: string | null;
  number: string;
  /** Revente d'une carte en stock (étapes 1–2 sautées). */
  reassign: { cardId: string; number: number; uid: string } | null;
  memberMode: "new" | "existing";
  member: MemberDraft;
  /** Membre déjà inscrit : libellé complet, nom court (totem ou prénom), texte de gravure proposé. */
  existing: { id: string; label: string; shortName?: string; engravingName?: string } | null;
  engraved: boolean;
  engravingText: string;
  /** Le texte de gravure a été modifié à la main (sinon il suit le nom du jeune). */
  engravingTouched: boolean;
  topupCents: number;
  cashReceived: boolean;
}

export const EMPTY_MEMBER: MemberDraft = {
  firstName: "",
  lastName: "",
  totem: "",
  sections: [],
  parentName: "",
  parentPhone: "",
  parentEmail: "",
};

export function initialWizardState(
  opId: string,
  init: { uid?: string | null; reassign?: WizardState["reassign"] } = {},
): WizardState {
  return {
    step: init.reassign ? 3 : init.uid ? 2 : 1,
    opId,
    uid: init.reassign?.uid ?? init.uid ?? null,
    number: init.reassign ? String(init.reassign.number) : "",
    reassign: init.reassign ?? null,
    memberMode: "new",
    member: EMPTY_MEMBER,
    existing: null,
    engraved: false,
    engravingText: "",
    engravingTouched: false,
    topupCents: 0,
    cashReceived: false,
  };
}

export type WizardAction =
  | { type: "tag"; uid: string }
  | { type: "reassign"; cardId: string; number: number; uid: string }
  | { type: "number"; value: string }
  | { type: "member"; patch: Partial<MemberDraft> }
  | { type: "memberMode"; mode: "new" | "existing" }
  | { type: "existing"; value: WizardState["existing"] }
  | { type: "engraved"; value: boolean }
  | { type: "engravingText"; value: string }
  | { type: "topup"; cents: number }
  | { type: "cash"; value: boolean }
  | { type: "goto"; step: WizardState["step"] }
  | { type: "back" }
  | { type: "reset"; state: WizardState };

/** Texte de gravure proposé : le totem s'il existe, sinon « Prénom Nom » (20 caractères max). */
export function defaultEngraving(s: Pick<WizardState, "memberMode" | "member" | "existing">): string {
  const name =
    s.memberMode === "existing" ? (s.existing?.engravingName ?? s.existing?.label ?? "") : memberPlainName(s.member);
  return name.trim().replace(/\s+/g, " ").slice(0, 20);
}

export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case "tag":
      return { ...state, uid: action.uid, reassign: null, step: 2 };
    case "reassign":
      return {
        ...state,
        reassign: { cardId: action.cardId, number: action.number, uid: action.uid },
        uid: action.uid,
        number: String(action.number),
        step: 3,
      };
    case "number":
      return { ...state, number: action.value.replace(/[^\d]/g, "").slice(0, 6) };
    case "member": {
      const next = { ...state, member: { ...state.member, ...action.patch } };
      return next.engravingTouched ? next : { ...next, engravingText: defaultEngraving(next) };
    }
    case "memberMode":
      return { ...state, memberMode: action.mode };
    case "existing": {
      const next = { ...state, existing: action.value };
      return next.engravingTouched ? next : { ...next, engravingText: defaultEngraving(next) };
    }
    case "engraved":
      return { ...state, engraved: action.value, engravingText: state.engravingText || defaultEngraving(state) };
    case "engravingText":
      return { ...state, engravingText: action.value.slice(0, 20), engravingTouched: true };
    case "topup":
      return { ...state, topupCents: Math.max(0, action.cents), cashReceived: false };
    case "cash":
      return { ...state, cashReceived: action.value };
    case "goto":
      return { ...state, step: action.step };
    case "back": {
      const min = state.reassign ? 3 : 1;
      return { ...state, step: Math.max(min, state.step - 1) as WizardState["step"], cashReceived: false };
    }
    case "reset":
      return action.state;
  }
}

/** Montants à encaisser (prix lus dans `settings`). */
export function wizardTotals(
  s: Pick<WizardState, "engraved" | "topupCents">,
  prices: { cardPriceCents: number; engravingPriceCents: number },
) {
  const engraving = s.engraved ? prices.engravingPriceCents : 0;
  return {
    card: prices.cardPriceCents,
    engraving,
    topup: s.topupCents,
    total: prices.cardPriceCents + engraving + s.topupCents,
  };
}
