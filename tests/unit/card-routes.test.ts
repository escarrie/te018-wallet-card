import { describe, expect, it } from "vitest";
import { cardHref, scanHref, unknownCardHref } from "@/lib/card-routes";

const id = "0b6f8c1e-2f4a-4d5b-9c3e-7a1b2c3d4e5f";

describe("cardHref", () => {
  it("ouvre l'alerte pour une carte bloquée, la fiche sinon", () => {
    expect(cardHref({ id, status: "blocked" })).toBe(`/cards/${id}/blocked`);
    expect(cardHref({ id, status: "active" })).toBe(`/cards/${id}`);
  });
});

describe("scanHref", () => {
  it("ouvre la vente de produits pour une carte active", () => {
    expect(scanHref({ id, status: "active" })).toBe(`/cards/${id}/sell`);
  });
  it("ouvre l'alerte pour une carte bloquée", () => {
    expect(scanHref({ id, status: "blocked" })).toBe(`/cards/${id}/blocked`);
  });
  it.each(["in_stock", "returned", "expired"] as const)("ouvre la fiche pour une carte %s", (status) => {
    expect(scanHref({ id, status })).toBe(`/cards/${id}`);
  });
});

describe("unknownCardHref", () => {
  it("encode l'UID", () => {
    expect(unknownCardHref("04a35f2b7c6180")).toBe("/cards/unknown?uid=04a35f2b7c6180");
  });
});
