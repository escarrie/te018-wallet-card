import { describe, expect, it } from "vitest";
import {
  buildCardLinkUrl,
  decodeNdefUri,
  encodeNdefUri,
  fromHex,
  isCardToken,
  isExpectedCardLink,
  NTAG213_USER_BYTES,
  toHex,
} from "@/lib/card-link";

const TOKEN = "0123456789abcdef0123456789abcdef";

describe("lien public de la carte", () => {
  it("URL : base sans barre finale + /s/<jeton>", () => {
    expect(buildCardLinkUrl("https://te018.be", TOKEN)).toBe(`https://te018.be/s/${TOKEN}`);
    expect(buildCardLinkUrl("https://te018.be//", TOKEN)).toBe(`https://te018.be/s/${TOKEN}`);
  });

  it("jeton : 32 hex ou base64url ≥ 22 caractères, rien d'autre", () => {
    expect(isCardToken(TOKEN)).toBe(true);
    expect(isCardToken("k3XbYq9_Zr-2mWcQ8sV1pA")).toBe(true);
    expect(isCardToken("042")).toBe(false);
    expect(isCardToken("../etc/passwd")).toBe(false);
    expect(isCardToken(TOKEN.toUpperCase().slice(0, 21))).toBe(false);
  });
});

describe("encodage NDEF (NTAG213)", () => {
  it("octets attendus pour une URL https (préfixe 0x04), complétés à une page", () => {
    const bytes = encodeNdefUri("https://a.be/s/x");
    // TLV 03, longueur 0x0d ; en-tête D1, type 1, payload 9, « U », préfixe 04, « a.be/s/x » ; terminateur FE.
    expect(toHex(bytes)).toBe("030dd1010955046" + "12e62652f732f78fe");
    expect(bytes.length).toBe(16);
  });

  it("préfixes https://www. et http://", () => {
    expect(encodeNdefUri("https://www.te018.be/s/a")[6]).toBe(0x02);
    expect(encodeNdefUri("http://te018.be/s/a")[6]).toBe(0x03);
  });

  it("aller-retour encode → decode", () => {
    for (const url of [
      `https://te018.be/s/${TOKEN}`,
      "http://192.168.1.20:3000/s/abc",
      `https://www.x.be/s/${TOKEN}`,
    ]) {
      expect(decodeNdefUri(encodeNdefUri(url))).toBe(url);
    }
  });

  it("le lien de prod tient largement sur une NTAG213 ; une URL trop longue est refusée", () => {
    expect(encodeNdefUri(`https://te018.be/s/${TOKEN}`).length).toBeLessThanOrEqual(60);
    expect(() => encodeNdefUri(`https://te018.be/s/${"a".repeat(140)}`)).toThrow(/trop long/);
    expect(encodeNdefUri(`https://te018.be/s/${"a".repeat(100)}`).length).toBeLessThanOrEqual(NTAG213_USER_BYTES);
  });

  it("décodage : zone vierge, TLV nuls, autre type, octets tronqués → null", () => {
    expect(decodeNdefUri(new Uint8Array(16))).toBeNull();
    expect(decodeNdefUri(Uint8Array.from([0x03, 0x00, 0xfe]))).toBeNull();
    expect(decodeNdefUri(Uint8Array.from([0xfe, 0, 0, 0]))).toBeNull();
    const url = encodeNdefUri("https://a.be/s/x");
    expect(decodeNdefUri(Uint8Array.from([0x00, 0x00, ...url]))).toBe("https://a.be/s/x");
    expect(decodeNdefUri(url.subarray(0, 10))).toBeNull();
    // Enregistrement texte (« T ») : pas un lien.
    expect(decodeNdefUri(Uint8Array.from([0x03, 0x07, 0xd1, 0x01, 0x03, 0x54, 0x02, 0x66, 0x72, 0xfe]))).toBeNull();
    // TLV verrou (0x01) avant le message NDEF : ignoré.
    expect(decodeNdefUri(Uint8Array.from([0x01, 0x03, 0xa0, 0x10, 0x44, ...url]))).toBe("https://a.be/s/x");
  });

  it("isExpectedCardLink : un seul enregistrement, identique", () => {
    const u = `https://te018.be/s/${TOKEN}`;
    expect(isExpectedCardLink([u], u)).toBe(true);
    expect(isExpectedCardLink([], u)).toBe(false);
    expect(isExpectedCardLink([null], u)).toBe(false);
    expect(isExpectedCardLink([u, u], u)).toBe(false);
    expect(isExpectedCardLink(["https://faux.example/s/x"], u)).toBe(false);
  });

  it("hex", () => {
    expect(toHex(Uint8Array.from([0, 15, 255]))).toBe("000fff");
    expect(fromHex("000fFF")).toEqual(Uint8Array.from([0, 15, 255]));
    expect(fromHex("abc")).toBeNull();
    expect(fromHex("zz")).toBeNull();
  });
});
