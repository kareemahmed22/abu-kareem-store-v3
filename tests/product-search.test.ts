import { describe, expect, it } from "vitest";

import {
  applyProductQuery,
  normalizeSearchText,
  parseProductQuery,
  productsHref,
} from "@/features/products/query";
import type { Product } from "@/features/products/types";

const make = (partial: Partial<Product> & Pick<Product, "slug" | "name">): Product => ({
  categoryId: "receivers",
  description: null,
  pricePiasters: null,
  availability: "on_request",
  images: [],
  ...partial,
});

const fixtures: Product[] = [
  make({ slug: "receiver-hd", name: "رسيفر HD ميني", description: "استقبال قنوات فضائية" }),
  make({
    slug: "dish-85",
    name: "طبق دش 85 سم",
    categoryId: "dishes",
    description: "طبق استقبال بالألومنيوم",
    availability: "in_stock",
  }),
  make({
    slug: "lnb-single",
    name: "عدسة LNB مخرج واحد",
    categoryId: "dishes",
    description: "وحدة استقبال",
    availability: "out_of_stock",
  }),
  make({ slug: "remote-tv", name: "ريموت شاشة", categoryId: "remotes", availability: "in_stock" }),
];

const slugs = (params: Record<string, string>) =>
  applyProductQuery(fixtures, parseProductQuery(params)).map((product) => product.slug);

describe("normalizeSearchText", () => {
  it("strips diacritics and unifies letter forms", () => {
    expect(normalizeSearchText("رِسِيفَر")).toBe("رسيفر");
    expect(normalizeSearchText("عدسة")).toBe(normalizeSearchText("عدسه"));
    expect(normalizeSearchText("إكسسوارات")).toBe(normalizeSearchText("اكسسوارات"));
    expect(normalizeSearchText("مستوى")).toBe(normalizeSearchText("مستوي"));
  });

  it("unifies Arabic-Indic and Eastern digits with Western digits", () => {
    expect(normalizeSearchText("طبق ٨٥")).toBe("طبق 85");
    expect(normalizeSearchText("طبق ۸۵")).toBe("طبق 85");
  });
});

describe("product search and filtering", () => {
  it("searches name, description and category label", () => {
    expect(slugs({ q: "رسيفر" })).toEqual(["receiver-hd"]);
    expect(slugs({ q: "ألومنيوم" })).toEqual(["dish-85"]);
    expect(slugs({ q: "العدسات" })).toEqual(["dish-85", "lnb-single"]);
  });

  it("is forgiving about ة/ه, hamzas, diacritics and digits", () => {
    expect(slugs({ q: "عدسه" })).toEqual(["lnb-single"]);
    expect(slugs({ q: "رِسِيفَر" })).toEqual(["receiver-hd"]);
    expect(slugs({ q: "طبق ٨٥" })).toEqual(["dish-85"]);
  });

  it("requires every search word to match", () => {
    expect(slugs({ q: "طبق 85" })).toEqual(["dish-85"]);
    expect(slugs({ q: "طبق ريموت" })).toEqual([]);
  });

  it("filters by category and availability together", () => {
    expect(slugs({ category: "dishes" })).toEqual(["dish-85", "lnb-single"]);
    expect(slugs({ availability: "in_stock" })).toEqual(["dish-85", "remote-tv"]);
    expect(slugs({ category: "dishes", availability: "in_stock" })).toEqual(["dish-85"]);
    expect(slugs({ q: "عدسة", availability: "in_stock" })).toEqual([]);
  });

  it("falls back safely on invalid availability", () => {
    expect(parseProductQuery({ availability: "nope" }).availability).toBeUndefined();
  });

  it("keeps availability in shareable hrefs", () => {
    expect(productsHref({ category: "dishes", availability: "in_stock" })).toBe(
      "/products?category=dishes&availability=in_stock",
    );
  });
});
