import { describe, expect, it } from "vitest";
import { KeystrokeDetector, ScanDebouncer } from "@/lib/keystroke-detector";

function type(detector: KeystrokeDetector, text: string, intervalMs: number, start = 1000) {
  let t = start;
  for (const ch of text) {
    detector.feed(ch, t);
    t += intervalMs;
  }
  return detector.feed("Enter", t);
}

describe("KeystrokeDetector", () => {
  it("reconnaît un lecteur USB (frappe rapide terminée par Entrée)", () => {
    expect(type(new KeystrokeDetector(), "04A35F2B7C6180", 8)).toBe("04A35F2B7C6180");
  });

  it("ignore une frappe humaine (lente)", () => {
    expect(type(new KeystrokeDetector(), "04A35F2B7C6180", 90)).toBeNull();
  });

  it("ignore une saisie trop courte", () => {
    expect(type(new KeystrokeDetector(), "042", 5)).toBeNull();
  });

  it("vide le tampon après 100 ms d'inactivité", () => {
    const d = new KeystrokeDetector();
    d.feed("x", 0);
    d.feed("y", 5);
    // pause, puis un vrai scan : les caractères parasites ne s'y mélangent pas
    expect(type(d, "04A35F2B7C6180", 8, 500)).toBe("04A35F2B7C6180");
  });

  it("ignore les touches non imprimables", () => {
    const d = new KeystrokeDetector();
    let t = 0;
    for (const k of ["Shift", ..."04A35F2B", "Shift", ..."7C6180"]) d.feed(k, (t += 5));
    expect(d.feed("Enter", t + 5)).toBe("04A35F2B7C6180");
  });

  it("Entrée seule ne déclenche rien", () => {
    expect(new KeystrokeDetector().feed("Enter", 0)).toBeNull();
  });

  it("un lecteur au rythme limite (34 ms) passe, 36 ms non", () => {
    expect(type(new KeystrokeDetector(), "1305614632984960", 34)).toBe("1305614632984960");
    expect(type(new KeystrokeDetector({ resetAfterMs: 1000 }), "1305614632984960", 36)).toBeNull();
  });
});

describe("ScanDebouncer", () => {
  it("ignore le même UID dans les 1,5 s", () => {
    const d = new ScanDebouncer();
    expect(d.accept("a", 0)).toBe(true);
    expect(d.accept("a", 1000)).toBe(false);
    expect(d.accept("b", 1100)).toBe(true);
    expect(d.accept("b", 2700)).toBe(true);
  });
});
