import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Critère du plan 00 : contraste texte ≥ 4.5:1 sur toutes les paires de tokens utilisées pour du texte. */
const css = readFileSync("src/app/globals.css", "utf8");
function token(name: string): string {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`token --${name} introuvable`);
  return m[1];
}
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const PAIRS: [string, string][] = [
  ["foreground", "background"],
  ["foreground", "surface"],
  ["muted-foreground", "background"],
  ["muted-foreground", "surface"],
  ["label", "background"],
  ["primary", "surface"],
  ["primary-strong", "primary-soft"],
  ["primary-foreground", "primary"],
  ["primary-foreground", "primary-strong"],
  ["on-primary-muted", "primary-strong"],
  ["success", "success-soft"],
  ["warning", "warning-soft"],
  ["danger", "danger-soft"],
  ["danger", "surface"],
  ["unit", "unit-soft"],
  ["engraved-ink", "engraved"],
  ["wood-ink", "wood"],
  ["destructive-foreground", "destructive"],
];

describe("contraste des tokens", () => {
  it.each(PAIRS)("%s sur %s ≥ 4.5:1", (fg, bg) => {
    expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });
});
