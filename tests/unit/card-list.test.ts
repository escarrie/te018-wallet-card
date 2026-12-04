import { describe, expect, it } from "vitest";
import {
  type CardListItem,
  cardHolderLabel,
  cardListQuery,
  cardMetaLabel,
  listStatus,
  parseCardListParams,
  parseCardNumberQuery,
  showsBalance,
} from "@/lib/card-list";

const now = new Date("2026-11-29T12:00:00Z");
const base: CardListItem = {
  id: "x",
  number: 42,
  status: "active",
  expiring: false,
  expiresAt: null,
  engraved: true,
  balanceCents: 1350,
  lastActivity: now,
  blockedAt: null,
  blockReason: null,
  closedAt: null,
  createdAt: new Date("2025-09-01T10:00:00Z"),
  firstName: "Léo",
  lastName: "Dubois",
  totem: "Renard",
  sections: ["eclaireurs"],
};

describe("parseCardListParams / cardListQuery", () => {
  it("valeurs par défaut et filtre inconnu", () => {
    expect(parseCardListParams({})).toEqual({ q: "", filter: "all" });
    expect(parseCardListParams({ status: "nope", q: "  léo " })).toEqual({ q: "léo", filter: "all" });
    expect(parseCardListParams({ status: "blocked" }).filter).toBe("blocked");
  });
  it("construit la query string sans les valeurs par défaut", () => {
    expect(cardListQuery({ q: "", filter: "all" })).toBe("");
    expect(cardListQuery({ q: "léo", filter: "expiring" })).toBe("?q=l%C3%A9o&status=expiring");
  });
});

describe("parseCardNumberQuery", () => {
  it.each([
    ["#042", 42],
    ["042", 42],
    ["7", 7],
    ["# 15", 15],
  ])("%s → %d", (q, n) => expect(parseCardNumberQuery(q)).toBe(n));
  it.each(["léo", "42a", "", "#"])("%s → null", (q) => expect(parseCardNumberQuery(q)).toBeNull());
});

describe("libellés de ligne", () => {
  it("détenteur avec et sans totem, sans détenteur", () => {
    expect(cardHolderLabel(base)).toBe("Léo Dubois · « Renard »");
    expect(cardHolderLabel({ ...base, firstName: null, lastName: null })).toBe("« Renard »");
    expect(cardHolderLabel({ ...base, totem: null })).toBe("Léo Dubois");
    expect(cardHolderLabel({ ...base, firstName: null, lastName: null, totem: null })).toBe("Aucun détenteur");
  });
  it("statut affiché : active proche de la péremption → expiring", () => {
    expect(listStatus(base)).toBe("active");
    expect(listStatus({ ...base, expiring: true })).toBe("expiring");
    expect(listStatus({ ...base, status: "blocked", expiring: true })).toBe("blocked");
  });
  it("méta selon le statut", () => {
    expect(cardMetaLabel(base, now)).toBe("Éclaireurs · gravée · aujourd'hui");
    expect(cardMetaLabel({ ...base, expiring: true, expiresAt: new Date("2027-02-08T12:00:00Z") }, now)).toBe(
      "Éclaireurs · gravée · expire le 08/02/2027",
    );
    expect(
      cardMetaLabel(
        {
          ...base,
          status: "blocked",
          engraved: false,
          blockReason: "lost",
          blockedAt: new Date("2026-11-27T10:00:00Z"),
        },
        now,
      ),
    ).toBe("Éclaireurs · perdue le 27/11/2026");
    expect(
      cardMetaLabel(
        { ...base, status: "in_stock", engraved: false, sections: [], closedAt: new Date("2026-11-28T10:00:00Z") },
        now,
      ),
    ).toBe("Non gravée · rendue le 28/11/2026");
    expect(cardMetaLabel({ ...base, status: "expired", closedAt: new Date("2026-11-28T10:00:00Z") }, now)).toBe(
      "Éclaireurs · gravée · expirée le 28/11/2026",
    );
  });
  it("solde affiché seulement pour une carte en circulation", () => {
    expect(showsBalance("active")).toBe(true);
    expect(showsBalance("blocked")).toBe(true);
    expect(showsBalance("in_stock")).toBe(false);
    expect(showsBalance("returned")).toBe(false);
    expect(showsBalance("expired")).toBe(false);
  });
});
