import { describe, expect, it } from "vitest";

import { MAX_COMPARE, parseCompare, specLabels, toggleCompare } from "@/features/products/compare";
import { placeholderProducts } from "@/features/products/placeholders";

const item = (slug: string) => ({ slug, name: slug });

describe("product comparison selection", () => {
  it("adds and removes products", () => {
    const added = toggleCompare([], item("a"));
    expect(added).toMatchObject({ added: true, full: false });
    expect(toggleCompare(added.list, item("a")).list).toEqual([]);
  });

  it("caps the comparison at four products", () => {
    const full = ["a", "b", "c", "d"].reduce(
      (list, slug) => toggleCompare(list, item(slug)).list,
      [] as ReturnType<typeof item>[],
    );
    expect(full).toHaveLength(MAX_COMPARE);
    expect(toggleCompare(full, item("e"))).toMatchObject({ added: false, full: true });
  });

  it("parses stored selection defensively", () => {
    expect(parseCompare(null)).toEqual([]);
    expect(parseCompare("not json")).toEqual([]);
    expect(parseCompare(JSON.stringify([{ slug: "a", name: "A" }, { slug: "a", name: "A" }, 3]))).toEqual([
      { slug: "a", name: "A" },
    ]);
  });

  it("collects spec labels in first-seen order", () => {
    expect(
      specLabels([
        { specs: [{ label: "الدقة" }, { label: "الحجم" }] },
        { specs: [{ label: "الدقة" }, { label: "الاتصال" }] },
      ]),
    ).toEqual(["الدقة", "الحجم", "الاتصال"]);
  });

  it("every preview product carries specs, pros and cons", () => {
    expect(placeholderProducts.length).toBeGreaterThanOrEqual(26);
    for (const product of placeholderProducts) {
      expect(product.specs?.length, product.slug).toBeGreaterThan(0);
      expect(product.pros?.length, product.slug).toBeGreaterThan(0);
      expect(product.cons?.length, product.slug).toBeGreaterThan(0);
    }
  });
});
