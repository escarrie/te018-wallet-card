import { describe, expect, it } from "vitest";
import { formatBelgianPhone, newMemberSchema, normalizeBelgianPhone } from "@/lib/member";

describe("téléphone belge", () => {
  it.each([
    ["0470 12 34 56", "0470123456"],
    ["+32 470 12 34 56", "0470123456"],
    ["0032470123456", "0470123456"],
    ["0470/12.34.56", "0470123456"],
    ["071 12 34 56", "071123456"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeBelgianPhone(input)).toBe(expected);
  });
  it.each(["123", "04701234567", "047012345", "abc", "0812345678"])("refuse %s", (input) => {
    expect(normalizeBelgianPhone(input)).toBeNull();
  });
  it("formate pour l'affichage", () => {
    expect(formatBelgianPhone("0470123456")).toBe("0470 12 34 56");
    expect(formatBelgianPhone("071123456")).toBe("071 12 34 56");
  });
});

describe("newMemberSchema", () => {
  it("normalise et valide", () => {
    const m = newMemberSchema.parse({
      firstName: " Léo ",
      lastName: "Dubois",
      parentPhone: "+32470123456",
      parentEmail: " Sophie@Exemple.BE ",
      totem: "",
    });
    expect(m).toMatchObject({
      firstName: "Léo",
      parentPhone: "0470123456",
      parentEmail: "sophie@exemple.be",
      totem: undefined,
    });
  });
  it("refuse prénom vide, email invalide", () => {
    expect(newMemberSchema.safeParse({ firstName: "", lastName: "X" }).success).toBe(false);
    expect(newMemberSchema.safeParse({ firstName: "A", lastName: "B", parentEmail: "pas-un-email" }).success).toBe(
      false,
    );
  });
});
