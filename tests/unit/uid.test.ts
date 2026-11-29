import { describe, expect, it } from "vitest";
import { formatUidForDisplay, InvalidUidError, isNormalizedUid, normalizeUid, tryNormalizeUid } from "@/lib/uid";

const UID = "04a35f2b7c6180";
const UID_REVERSED = "80617c2b5fa304";
const UID_DECIMAL = BigInt(`0x${UID}`).toString(10); // 1305614632984960
const UID_DECIMAL_REVERSED = BigInt(`0x${UID_REVERSED}`).toString(10);

describe("normalizeUid — hex", () => {
  it.each([
    "04a35f2b7c6180",
    "04:A3:5F:2B:7C:61:80", // Web NFC serialNumber
    "04:a3:5f:2b:7c:61:80",
    "04-A3-5F-2B-7C-61-80",
    "04 A3 5F 2B 7C 61 80",
    "  04A35F2B7C6180\n", // espaces parasites
  ])("%s → 04a35f2b7c6180", (raw) => {
    expect(normalizeUid(raw, "hex")).toBe(UID);
  });

  it("accepte 4 et 10 octets", () => {
    expect(normalizeUid("DE:AD:BE:EF")).toBe("deadbeef");
    expect(normalizeUid("0102030405060708090a")).toBe("0102030405060708090a");
  });
});

describe("normalizeUid — hex-reversed", () => {
  it("inverse l'ordre des octets", () => {
    expect(normalizeUid("80:61:7C:2B:5F:A3:04", "hex-reversed")).toBe(UID);
    expect(normalizeUid("efbeadde", "hex-reversed")).toBe("deadbeef");
  });
});

describe("normalizeUid — decimal", () => {
  it("convertit en hex et restaure les zéros de tête (7 octets)", () => {
    expect(normalizeUid(UID_DECIMAL, "decimal")).toBe(UID);
  });
  it("UID court (4 octets) avec zéros de tête", () => {
    expect(normalizeUid(String(0x0000beef), "decimal")).toBe("0000beef");
    expect(normalizeUid("3735928559", "decimal")).toBe("deadbeef");
  });
  it("decimal-reversed", () => {
    expect(normalizeUid(UID_DECIMAL_REVERSED, "decimal-reversed")).toBe(UID);
    expect(normalizeUid(String(0xefbeadde), "decimal-reversed")).toBe("deadbeef");
  });
  it("refuse des caractères non décimaux", () => {
    expect(() => normalizeUid("12ab", "decimal")).toThrow(InvalidUidError);
  });
});

describe("normalizeUid — entrées invalides", () => {
  it.each(["", "   ", "zz:11:22:33", "04a35", "04a35f2b7c61", "04a35f2b7c618000aa", "04a35f2b7c6180ff00112233"])(
    "refuse « %s »",
    (raw) => {
      expect(() => normalizeUid(raw)).toThrow(InvalidUidError);
      expect(tryNormalizeUid(raw)).toBeNull();
    },
  );
});

describe("helpers", () => {
  it("formatUidForDisplay", () => {
    expect(formatUidForDisplay(UID)).toBe("04:A3:5F:2B:7C:61:80");
  });
  it("isNormalizedUid", () => {
    expect(isNormalizedUid(UID)).toBe(true);
    expect(isNormalizedUid("04:A3:5F:2B:7C:61:80")).toBe(false);
    expect(isNormalizedUid("04A35F2B7C6180")).toBe(false);
  });
});
