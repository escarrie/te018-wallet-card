import { describe, expect, it } from "vitest";
import { BOTTOM_NAV_MORE, BOTTOM_NAV_TABS, NAV_LINKS } from "@/components/nav-links";
import { isNavActive, safeNext, shouldShowBottomNav } from "@/lib/navigation";
import { detectInstallState, isIosUserAgent } from "@/lib/pwa";

describe("isNavActive", () => {
  it("« Caisse » couvre l'accueil et les écrans d'une carte, pas la liste", () => {
    expect(isNavActive("/", "/", true)).toBe(true);
    expect(isNavActive("/cards/abc/sell", "/", true)).toBe(true);
    expect(isNavActive("/cards", "/", true)).toBe(false);
  });
  it("« Cartes » est exact", () => {
    expect(isNavActive("/cards", "/cards", true)).toBe(true);
    expect(isNavActive("/cards/abc", "/cards", true)).toBe(false);
  });
  it("les autres liens couvrent leurs sous-pages", () => {
    expect(isNavActive("/products/new", "/products")).toBe(true);
    expect(isNavActive("/productsx", "/products")).toBe(false);
  });
});

describe("barre du bas", () => {
  it("4 onglets directs, le reste dans « Plus », sans doublon ni oubli", () => {
    expect(BOTTOM_NAV_TABS.map((l) => l.href)).toEqual(["/", "/cards", "/activities", "/dashboard"]);
    expect(BOTTOM_NAV_MORE.map((l) => l.href)).toEqual(["/products", "/categories", "/history", "/settings"]);
    expect(BOTTOM_NAV_TABS.length + BOTTOM_NAV_MORE.length).toBe(NAV_LINKS.length);
  });

  it.each([
    "/",
    "/cards",
    "/cards/abc",
    "/cards/abc/blocked",
    "/cards/unknown",
    "/activities/1",
    "/settings",
    "/history",
  ])("visible sur %s", (p) => expect(shouldShowBottomNav(p)).toBe(true));

  it.each([
    "/cards/new",
    "/cards/abc/sell",
    "/cards/abc/topup",
    "/cards/abc/block",
    "/cards/abc/close",
    "/cards/abc/replace",
    "/cards/abc/member",
    "/transfer",
    "/scan",
  ])("masquée sur l'écran de tâche %s", (p) => expect(shouldShowBottomNav(p)).toBe(false));
});

describe("safeNext", () => {
  it("refuse les redirections externes", () => {
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("/cards")).toBe("/cards");
  });
});

describe("detectInstallState", () => {
  const android = "Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile Safari/537.36";
  const iphone =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";

  it("déjà installée l'emporte sur tout", () => {
    expect(detectInstallState({ standalone: true, userAgent: android, hasPrompt: true })).toBe("installed");
  });
  it("invite disponible", () => {
    expect(detectInstallState({ standalone: false, userAgent: android, hasPrompt: true })).toBe("available");
  });
  it("iPhone et iPad (iPadOS se présente comme un Mac tactile)", () => {
    expect(detectInstallState({ standalone: false, userAgent: iphone, hasPrompt: false })).toBe("ios");
    expect(detectInstallState({ standalone: false, userAgent: mac, maxTouchPoints: 5, hasPrompt: false })).toBe("ios");
  });
  it("Mac sans écran tactile, Firefox : non pris en charge", () => {
    expect(isIosUserAgent(mac, 0)).toBe(false);
    expect(detectInstallState({ standalone: false, userAgent: mac, hasPrompt: false })).toBe("unsupported");
  });
});
