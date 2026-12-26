import { describe, expect, it } from "vitest";

import {
  MAX_PRICE_EGP,
  parsePriceToPiasters,
  parseProductForm,
  piastersToInput,
  productMessages,
  slugify,
} from "@/features/admin-products/schema";

const valid = {
  name: "رسيفر HD",
  slug: "",
  categoryId: "00000000-0000-4000-8000-0000000000b1",
  description: "",
  price: "",
  availability: "on_request",
  status: "draft",
};

describe("price parsing", () => {
  it("keeps an empty price as NULL, never zero", () => {
    expect(parsePriceToPiasters("")).toEqual({ ok: true, piasters: null });
    expect(parsePriceToPiasters("   ")).toEqual({ ok: true, piasters: null });
  });

  it("keeps zero as zero", () => {
    expect(parsePriceToPiasters("0")).toEqual({ ok: true, piasters: 0 });
    expect(parsePriceToPiasters("0.00")).toEqual({ ok: true, piasters: 0 });
  });

  it.each([
    ["125", 12500],
    ["125.5", 12550],
    ["125.50", 12550],
    ["0.05", 5],
    ["1250.99", 125099],
    ["١٢٥٫٥٠", 12550],
    ["۱۲۵.۵", 12550],
    ["1,250", 125000],
    ["1,250,000.5", 125000050],
    ["1٬250", 125000],
  ])("converts %s EGP to %i piasters without floating point", (input, expected) => {
    expect(parsePriceToPiasters(input)).toEqual({ ok: true, piasters: expected });
  });

  it.each(["-1", "abc", "12,5", "1.234", "1e3", "١٢٣abc", "1..5", ".5", "5.", "1,25", "٪٥"])(
    "refuses %s",
    (input) => {
      expect(parsePriceToPiasters(input)).toEqual({ ok: false, reason: "invalid" });
    },
  );

  it("refuses a price above the limit and accepts the limit itself", () => {
    expect(parsePriceToPiasters(String(MAX_PRICE_EGP))).toEqual({ ok: true, piasters: MAX_PRICE_EGP * 100 });
    expect(parsePriceToPiasters(String(MAX_PRICE_EGP + 1))).toEqual({ ok: false, reason: "too-high" });
    // The limit stays inside a PostgreSQL integer.
    expect(MAX_PRICE_EGP * 100).toBeLessThan(2 ** 31);
  });

  it("shows a stored price back as the text that parses to the same value", () => {
    expect(piastersToInput(null)).toBe("");
    expect(piastersToInput(0)).toBe("0");
    expect(piastersToInput(12500)).toBe("125");
    expect(piastersToInput(12550)).toBe("125.50");
    expect(piastersToInput(5)).toBe("0.05");
    for (const piasters of [0, 5, 99, 100, 12550, 999999999]) {
      expect(parsePriceToPiasters(piastersToInput(piasters))).toEqual({ ok: true, piasters });
    }
  });
});

describe("slugify", () => {
  it("keeps Latin letters and digits and joins the rest with dashes", () => {
    expect(slugify("HD Receiver 4K!")).toBe("hd-receiver-4k");
    expect(slugify("  --LNB  Universal--  ")).toBe("lnb-universal");
  });

  it("gives an empty slug when nothing Latin is left (Arabic names)", () => {
    expect(slugify("رسيفر عالي الدقة")).toBe("");
    expect(slugify("رسيفر HD")).toBe("hd");
  });

  it("stays within the length the database accepts", () => {
    const slug = slugify("a".repeat(200));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe("product form", () => {
  it("accepts a minimal draft", () => {
    const result = parseProductForm(valid);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toEqual({
      name: "رسيفر HD",
      slug: null,
      categoryId: valid.categoryId,
      description: null,
      priceInPiasters: null,
      availability: "on_request",
      isPublished: false,
    });
  });

  it("requires a name, and trims it", () => {
    for (const name of ["", "   "]) {
      const result = parseProductForm({ ...valid, name });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.fieldErrors.name).toBe(productMessages.nameRequired);
    }
    const trimmed = parseProductForm({ ...valid, name: "  اسم  " });
    expect(trimmed.ok && trimmed.data.name).toBe("اسم");
    const long = parseProductForm({ ...valid, name: "x".repeat(201) });
    expect(long.ok).toBe(false);
  });

  it("refuses a category that is not a UUID", () => {
    for (const categoryId of ["", "receivers", "123", "00000000-0000-0000-0000-00000000000"]) {
      const result = parseProductForm({ ...valid, categoryId });
      expect(result.ok, categoryId).toBe(false);
      if (!result.ok) expect(result.fieldErrors.categoryId).toBe(productMessages.categoryInvalid);
    }
  });

  it("keeps NULL and zero prices distinct", () => {
    const none = parseProductForm({ ...valid, price: "" });
    const zero = parseProductForm({ ...valid, price: "0" });
    expect(none.ok && none.data.priceInPiasters).toBeNull();
    expect(zero.ok && zero.data.priceInPiasters).toBe(0);
  });

  it("normalises and validates the slug", () => {
    const typed = parseProductForm({ ...valid, slug: "  HD-Receiver-2 " });
    expect(typed.ok && typed.data.slug).toBe("hd-receiver-2");
    for (const slug of ["bad slug", "-bad", "bad-", "a--b", "رسيفر", "a/b", "x".repeat(121)]) {
      const result = parseProductForm({ ...valid, slug });
      expect(result.ok, slug).toBe(false);
    }
  });

  it("only accepts the known availability and publication values", () => {
    expect(parseProductForm({ ...valid, availability: "sold" }).ok).toBe(false);
    expect(parseProductForm({ ...valid, status: "archived" }).ok).toBe(false);
    const published = parseProductForm({ ...valid, availability: "in_stock", status: "published" });
    expect(published.ok && [published.data.availability, published.data.isPublished]).toEqual(["in_stock", true]);
  });

  it("echoes what was typed so a failed save does not lose it", () => {
    const result = parseProductForm({ ...valid, name: "", price: "abc", description: "وصف" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.values.description).toBe("وصف");
    expect(result.values.price).toBe("abc");
    expect(Object.keys(result.fieldErrors).sort()).toEqual(["name", "price"]);
  });

  it("reads FormData and ignores files or missing fields", () => {
    const data = new FormData();
    data.set("name", "منتج");
    data.set("categoryId", valid.categoryId);
    data.set("availability", "in_stock");
    data.set("status", "draft");
    data.set("price", new File(["x"], "price.txt"));
    const result = parseProductForm(data);
    expect(result.ok).toBe(true);
    expect(result.ok && result.data.priceInPiasters).toBeNull();
  });
});
