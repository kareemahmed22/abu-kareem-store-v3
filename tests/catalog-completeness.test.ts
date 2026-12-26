import { describe, expect, it } from "vitest";

import { productCategories } from "@/features/products/categories";
import { placeholderProducts } from "@/features/products/placeholders";

describe("shopping catalog completeness (step 1)", () => {
  it("has the five organized categories, each with products", () => {
    expect(productCategories.map((c) => c.id)).toEqual([
      "receivers",
      "remotes",
      "screens",
      "dishes",
      "accessories",
    ]);
    for (const category of productCategories) {
      const items = placeholderProducts.filter((p) => p.categoryId === category.id);
      expect(items.length, category.id).toBeGreaterThan(0);
    }
  });

  it("screens category includes actual TVs, not only mounts", () => {
    const screens = placeholderProducts.filter((p) => p.categoryId === "screens");
    expect(screens.some((p) => p.slug.startsWith("tv-"))).toBe(true);
  });

  it("every product has an image, description and clear availability", () => {
    for (const product of placeholderProducts) {
      expect(product.images[0]?.src, product.slug).toMatch(/^https:\/\//);
      expect(product.images[0]?.alt, product.slug).toBeTruthy();
      expect(product.description?.length ?? 0, product.slug).toBeGreaterThan(10);
      expect(product.availability, product.slug).toBeTruthy();
      // No invented prices in the preview catalog.
      expect(product.pricePiasters, product.slug).toBeNull();
    }
  });

  it("slugs are unique", () => {
    const slugs = placeholderProducts.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
