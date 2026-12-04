import { describe, expect, it } from "vitest";
import { initialWizardState, wizardReducer, wizardTotals } from "@/app/(app)/cards/new/wizard-state";

const OP = "11111111-1111-4111-8111-111111111111";

describe("parcours vente de carte", () => {
  it("démarre à l'étape 1, 2 (uid connu) ou 3 (revente)", () => {
    expect(initialWizardState(OP).step).toBe(1);
    expect(initialWizardState(OP, { uid: "04a35f2b7c6180" })).toMatchObject({ step: 2, uid: "04a35f2b7c6180" });
    expect(initialWizardState(OP, { reassign: { cardId: "c", number: 73, uid: "u" } })).toMatchObject({
      step: 3,
      number: "73",
    });
  });

  it("le texte de gravure suit le nom jusqu'à modification manuelle (20 car. max)", () => {
    let s = initialWizardState(OP);
    s = wizardReducer(s, { type: "member", patch: { firstName: "Inès", lastName: "Lambert" } });
    expect(s.engravingText).toBe("Inès Lambert");
    s = wizardReducer(s, { type: "engravingText", value: "Inès · Hirondelle de la forêt" });
    expect(s.engravingText).toHaveLength(20);
    s = wizardReducer(s, { type: "member", patch: { firstName: "Mila" } });
    expect(s.engravingText).toBe("Inès · Hirondelle de");
  });

  it("gravure par défaut : totem prioritaire, sinon « Prénom Nom », sans espace parasite", () => {
    let s = initialWizardState(OP);
    s = wizardReducer(s, { type: "member", patch: { firstName: "Léo", lastName: "Dubois" } });
    expect(s.engravingText).toBe("Léo Dubois");
    s = wizardReducer(s, { type: "member", patch: { totem: " Renard " } });
    expect(s.engravingText).toBe("Renard");
    s = wizardReducer(initialWizardState(OP), { type: "member", patch: { lastName: "Dubois" } });
    expect(s.engravingText).toBe("Dubois");
    s = wizardReducer(
      { ...initialWizardState(OP), memberMode: "existing" },
      {
        type: "existing",
        value: { id: "m", label: "Léo Dubois · « Renard »", shortName: "Renard", engravingName: "Renard" },
      },
    );
    expect(s.engravingText).toBe("Renard");
  });

  it("retour arrière borné (étape 3 minimum en revente), numéro nettoyé", () => {
    let s = initialWizardState(OP, { reassign: { cardId: "c", number: 73, uid: "u" } });
    s = wizardReducer(s, { type: "back" });
    expect(s.step).toBe(3);
    s = wizardReducer(initialWizardState(OP), { type: "number", value: "#0 57a" });
    expect(s.number).toBe("057");
  });

  it("totaux : carte + gravure + recharge ; changer la recharge décoche « reçu »", () => {
    expect(
      wizardTotals({ engraved: true, topupCents: 1000 }, { cardPriceCents: 300, engravingPriceCents: 200 }),
    ).toEqual({ card: 300, engraving: 200, topup: 1000, total: 1500 });
    expect(
      wizardTotals({ engraved: false, topupCents: 0 }, { cardPriceCents: 300, engravingPriceCents: 200 }).total,
    ).toBe(300);
    let s = wizardReducer(initialWizardState(OP), { type: "cash", value: true });
    s = wizardReducer(s, { type: "topup", cents: 500 });
    expect(s.cashReceived).toBe(false);
  });
});
