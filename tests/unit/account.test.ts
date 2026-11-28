import { describe, expect, it } from "vitest";
import {
  emailSchema,
  isPlaceholderEmail,
  passwordPairSchema,
  placeholderEmailFor,
  usernameSchema,
} from "@/lib/account";
import { safeNext } from "@/lib/navigation";

describe("règles du compte admin", () => {
  it("reconnaît l'email de remplacement", () => {
    expect(isPlaceholderEmail(placeholderEmailFor("admin"))).toBe(true);
    expect(isPlaceholderEmail("")).toBe(true);
    expect(isPlaceholderEmail(null)).toBe(true);
    expect(isPlaceholderEmail("chef@te018.be")).toBe(false);
  });

  it("refuse un mot de passe trop court, « admin » ou une confirmation différente", () => {
    expect(passwordPairSchema.safeParse({ password: "court", confirm: "court" }).success).toBe(false);
    expect(passwordPairSchema.safeParse({ password: "ADMIN", confirm: "ADMIN" }).success).toBe(false);
    expect(passwordPairSchema.safeParse({ password: "unlongmotdepasse", confirm: "autre" }).success).toBe(false);
    expect(passwordPairSchema.safeParse({ password: "unlongmotdepasse", confirm: "unlongmotdepasse" }).success).toBe(
      true,
    );
  });

  it("normalise l'identifiant et l'email", () => {
    expect(usernameSchema.parse("  Castor_42 ")).toBe("castor_42");
    expect(usernameSchema.safeParse("a b").success).toBe(false);
    expect(emailSchema.parse(" Chef@TE018.be ")).toBe("chef@te018.be");
    expect(emailSchema.safeParse("admin@scout-wallet.invalid").success).toBe(false);
  });
});

describe("safeNext", () => {
  it("n'accepte que des chemins internes", () => {
    expect(safeNext("/cards/1")).toBe("/cards/1");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("/\\evil.com")).toBe("/");
    expect(safeNext("/login")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
});
