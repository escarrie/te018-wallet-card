import { describe, expect, it } from "vitest";
import {
  formatBelgianPhone,
  identityIssue,
  memberFullName,
  memberInitials,
  memberPlainName,
  memberRefSchema,
  memberShortName,
  newMemberSchema,
  normalizeBelgianPhone,
} from "@/lib/member";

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
  it("refuse nom sans prénom, email invalide", () => {
    expect(newMemberSchema.safeParse({ firstName: "", lastName: "X" }).success).toBe(false);
    expect(newMemberSchema.safeParse({ firstName: "A", lastName: "B", parentEmail: "pas-un-email" }).success).toBe(
      false,
    );
  });
});

describe("identité du détenteur (plan 21)", () => {
  const messages = (input: Record<string, unknown>) => {
    const r = newMemberSchema.safeParse(input);
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  };

  it("accepte nom + prénom, totem seul, ou les trois", () => {
    expect(newMemberSchema.parse({ firstName: "Léo", lastName: "Dubois" }).totem).toBeUndefined();
    const totemOnly = newMemberSchema.parse({ totem: " Renard " });
    expect([totemOnly.firstName, totemOnly.lastName, totemOnly.totem]).toEqual([undefined, undefined, "Renard"]);
    expect(newMemberSchema.parse({ firstName: "Léo", lastName: "Dubois", totem: "Renard" }).totem).toBe("Renard");
  });

  it("refuse prénom sans nom, nom sans prénom, rien du tout ou des espaces", () => {
    expect(messages({ firstName: "Léo" })).toEqual(["lastName: Le nom est obligatoire avec le prénom"]);
    expect(messages({ lastName: "Dubois", totem: "Renard" })).toEqual([
      "firstName: Le prénom est obligatoire avec le nom",
    ]);
    expect(messages({})).toEqual(["identity: Indiquez le nom et le prénom, ou le totem"]);
    expect(messages({ firstName: "  ", lastName: " ", totem: "   " })).toEqual([
      "identity: Indiquez le nom et le prénom, ou le totem",
    ]);
  });

  it("identityIssue (validation côté client)", () => {
    expect(identityIssue({ firstName: "Léo", lastName: "Dubois" })).toBeNull();
    expect(identityIssue({ totem: "Renard" })).toBeNull();
    expect(identityIssue({ firstName: "Léo", lastName: "", totem: "Renard" })?.field).toBe("lastName");
    expect(identityIssue({ firstName: "", lastName: "", totem: "" })?.field).toBe("identity");
  });

  it("memberRefSchema : membre existant par id, sinon message FR du nouveau membre", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(memberRefSchema.parse({ id })).toEqual({ id });
    const r = memberRefSchema.safeParse({ firstName: "Léo" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ message: "Le nom est obligatoire avec le prénom", path: ["lastName"] });
    expect(memberRefSchema.safeParse({ id: "pas-un-uuid" }).success).toBe(false);
  });

  it("nom court : totem à la place du prénom", () => {
    expect(memberShortName({ firstName: "Léo", lastName: "Dubois", totem: "Renard" })).toBe("Renard");
    expect(memberShortName({ firstName: "Léo", lastName: "Dubois", totem: null })).toBe("Léo");
    expect(memberShortName({ firstName: null, lastName: null, totem: "Renard" })).toBe("Renard");
    expect(memberShortName({ firstName: "Léo", lastName: "Dubois", totem: "  " })).toBe("Léo");
    expect(memberShortName(null)).toBeNull();
  });

  it("nom complet : trois formats, sans « null » ni espace en trop", () => {
    expect(memberFullName({ firstName: "Léo", lastName: "Dubois", totem: "Renard" })).toBe("Léo Dubois · « Renard »");
    expect(memberFullName({ firstName: " Léo ", lastName: "Dubois", totem: null })).toBe("Léo Dubois");
    expect(memberFullName({ firstName: null, lastName: null, totem: "Renard" })).toBe("« Renard »");
    expect(memberFullName({ firstName: null, lastName: null, totem: null })).toBeNull();
    expect(memberFullName(undefined)).toBeNull();
  });

  it("nom sans guillemets (gravure) et initiales de l'avatar", () => {
    expect(memberPlainName({ firstName: "Léo", lastName: "Dubois", totem: "Renard" })).toBe("Renard");
    expect(memberPlainName({ firstName: "Léo", lastName: "Dubois" })).toBe("Léo Dubois");
    expect(memberPlainName(null)).toBe("");
    expect(memberInitials({ firstName: "léo", lastName: "dubois", totem: "Renard" })).toBe("LD");
    expect(memberInitials({ firstName: null, lastName: null, totem: "Élan" })).toBe("ÉL");
    expect(memberInitials({ totem: "« Ours »" })).toBe("OU");
    expect(memberInitials(null)).toBe("");
  });
});
