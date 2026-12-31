import { describe, expect, it } from "vitest";

import { formatPrice } from "@/features/products/labels";
import { placeholderProducts } from "@/features/products/placeholders";
import { clampQuantity } from "@/features/products/quantity";
import { applyProductQuery, parseProductQuery, productsHref } from "@/features/products/query";
import type { Product } from "@/features/products/types";

// Test fixtures only; never shown in the app.
const make = (slug: string, pricePiasters: number | null): Product => ({
  slug,
  name: slug,
  categoryId: slug === "c" ? "remotes" : "receivers",
  description: null,
  pricePiasters,
  availability: null,
  images: [],
});
const fixtures = [make("b", 200), make("c", null), make("a", 300)];
const slugs = (params: Record<string, string>) =>
  applyProductQuery(fixtures, parseProductQuery(params)).map((product) => product.slug);

describe("product query", () => {
  it("falls back safely on invalid URL parameters", () => {
    expect(parseProductQuery({ category: "nope", sort: "x", q: ["a", "b"] })).toEqual({
      q: "",
      category: undefined,
      sort: "default",
    });
  });

  it("filters by category and search text", () => {
    expect(slugs({ category: "remotes" })).toEqual(["c"]);
    expect(slugs({ q: " A " })).toEqual(["a"]);
  });

  it("sorts by price with unpriced products last", () => {
    expect(slugs({ sort: "price-asc" })).toEqual(["b", "a", "c"]);
    expect(slugs({ sort: "price-desc" })).toEqual(["a", "b", "c"]);
  });

  it("does not reorder the source list", () => {
    slugs({ sort: "name" });
    expect(fixtures.map((product) => product.slug)).toEqual(["b", "c", "a"]);
  });

  it("builds shareable URLs without default values", () => {
    expect(productsHref({ q: "", sort: "default" })).toBe("/products");
    expect(productsHref({ category: "dishes", sort: "name" })).toBe(
      "/products?category=dishes&sort=name",
    );
  });
});

describe("product display", () => {
  it("converts piasters and handles a missing price", () => {
    expect(formatPrice(505000)).toBe("5,050 ج.م.");
    expect(formatPrice(12550)).toBe("125.50 ج.م.");
    expect(formatPrice(null)).toBe("اسأل عن السعر");
  });

  it("keeps quantity within bounds", () => {
    expect([0, 5.7, 500, Number.NaN].map(clampQuantity)).toEqual([1, 5, 99, 1]);
  });

  it("keeps placeholders free of invented commercial data", () => {
    expect(placeholderProducts.length).toBeGreaterThanOrEqual(18);
    for (const product of placeholderProducts) {
      expect(product).toMatchObject({ isPlaceholder: true, pricePiasters: null, availability: "on_request" });
      expect(product.images).toHaveLength(1);
      expect(product.images[0]?.src).toMatch(/^https:\/\//);
      expect(product.images[0]?.alt).toBe(product.name);
    }
  });
});
