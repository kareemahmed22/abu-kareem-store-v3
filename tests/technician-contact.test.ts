import { describe, expect, it } from "vitest";

import { formatMobile, normalizeEgyptianMobile, phoneHref, whatsappHref } from "@/features/technicians/contact";

describe("normalizeEgyptianMobile", () => {
  it.each([
    ["01012345678", "01012345678"],
    ["  0101 234 5678 ", "01012345678"],
    ["010-1234-5678", "01012345678"],
    ["+201012345678", "01012345678"],
    ["00201012345678", "01012345678"],
    ["201012345678", "01012345678"],
    ["+20 10 1234 5678", "01012345678"],
    ["٠١٠١٢٣٤٥٦٧٨", "01012345678"],
    ["۰۱۱۱۲۳۴۵۶۷۸", "01112345678"],
    ["01212345678", "01212345678"],
    ["01512345678", "01512345678"],
  ])("accepts %s", (input, expected) => {
    expect(normalizeEgyptianMobile(input)).toBe(expected);
  });

  it.each([
    "",
    "   ",
    "0101234567", // 10 digits
    "010123456789", // 12 digits
    "01312345678", // unknown prefix
    "0225551234", // landline
    "+441234567890", // another country
    "+2001012345678", // doubled prefix
    "0101234567a",
    "tel:01012345678",
    "javascript:alert(1)",
    "01012345678;rm",
  ])("refuses %j", (input) => {
    expect(normalizeEgyptianMobile(input)).toBeNull();
  });
});

describe("links", () => {
  it("builds a tel: link in international form", () => {
    expect(phoneHref("01148054555")).toBe("tel:+201148054555");
  });

  it("builds a wa.me link with international digits and no plus", () => {
    expect(whatsappHref("01148054555")).toBe("https://wa.me/201148054555");
  });

  it.each([null, undefined, "", "1148054555", "+201148054555", "01148054555 ", "0114805455x", "javascript:alert(1)"])(
    "builds no link for %j",
    (value) => {
      expect(phoneHref(value)).toBeNull();
      expect(whatsappHref(value)).toBeNull();
    },
  );

  it("formats a stored number for people, and leaves anything else alone", () => {
    expect(formatMobile("01148054555")).toBe("0114 805 4555");
    expect(formatMobile("bad")).toBe("bad");
  });
});
