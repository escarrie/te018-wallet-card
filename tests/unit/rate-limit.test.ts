import { describe, expect, it } from "vitest";
import { PUBLIC_STATUS_NOTES, publicOperationLabel } from "@/lib/public-card";
import { clientIp, RateLimiter } from "@/lib/rate-limit";

describe("limiteur de débit", () => {
  it("refuse au-delà de la limite dans la fenêtre, puis accepte de nouveau", () => {
    const rl = new RateLimiter(3, 60_000);
    expect([rl.take("a", 0), rl.take("a", 10), rl.take("a", 20), rl.take("a", 30)]).toEqual([true, true, true, false]);
    expect(rl.take("b", 30)).toBe(true);
    expect(rl.take("a", 60_001)).toBe(true);
  });
  it("purge les clés les plus anciennes au-delà du maximum", () => {
    const rl = new RateLimiter(1, 60_000, 2);
    rl.take("a", 0);
    rl.take("b", 0);
    rl.take("c", 0);
    expect(rl.take("a", 1)).toBe(true); // « a » a été oubliée
    expect(rl.take("c", 1)).toBe(false);
  });
  it("IP du client", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }))).toBe("203.0.113.5");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("inconnue");
  });
});

describe("page publique : libellés", () => {
  it("type + activité pour les achats et recharges, jamais de note", () => {
    expect(publicOperationLabel({ type: "sale", activity: "Bar Éclaireurs" })).toBe("Achat · Bar Éclaireurs");
    expect(publicOperationLabel({ type: "topup", activity: null })).toBe("Recharge");
    expect(publicOperationLabel({ type: "adjustment", activity: "Souper" })).toBe("Correction");
    expect(PUBLIC_STATUS_NOTES.active).toBeUndefined();
  });
});
