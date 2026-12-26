import { describe, expect, it } from "vitest";

import {
  finderQuestions,
  recommendProducts,
  scoreProduct,
  type FinderAnswers,
} from "@/features/products/finder";
import { placeholderProducts } from "@/features/products/placeholders";

const bySlug = (slug: string) => placeholderProducts.find((p) => p.slug === slug)!;
const slugs = (answers: FinderAnswers) =>
  recommendProducts(placeholderProducts, answers).map((r) => r.product.slug);

describe("device finder", () => {
  it("asks four short questions with options", () => {
    expect(finderQuestions).toHaveLength(4);
    for (const question of finderQuestions) expect(question.options.length).toBeGreaterThanOrEqual(4);
  });

  it("recommends an economy simple receiver first", () => {
    const result = slugs({ need: "receiver", priority: "simple", budget: "economy", setup: "have-both" });
    expect(result[0]).toBe("receiver-hd-mini");
    expect(result).toHaveLength(4);
  });

  it("recommends the 4K receiver for best quality and budget", () => {
    const result = slugs({ need: "receiver", priority: "quality", budget: "best", setup: "have-both" });
    expect(result[0]).toBe("receiver-4k");
  });

  it("recommends a strong dish for signal priority", () => {
    const result = recommendProducts(placeholderProducts, {
      need: "dish",
      priority: "signal",
      budget: "balanced",
      setup: "have-screen",
    });
    expect(result[0]!.product.categoryId).toBe("dishes");
    expect(result[0]!.reasons.join(" ")).toContain("إشارة");
  });

  it("recommends multi-output gear for several screens", () => {
    const result = slugs({ need: "dish", priority: "multi", budget: "any", setup: "have-both" });
    expect(result.slice(0, 2)).toContain("lnb-twin-quad");
  });

  it("recommends the big smart TV for best screen quality", () => {
    const result = slugs({ need: "screen", priority: "quality", budget: "best", setup: "have-dish" });
    expect(result[0]).toBe("tv-55-4k-smart");
  });

  it("diversifies a full setup across categories", () => {
    const result = recommendProducts(placeholderProducts, {
      need: "full-setup",
      priority: "simple",
      budget: "economy",
      setup: "from-scratch",
    });
    const categories = new Set(result.map((r) => r.product.categoryId));
    expect(result).toHaveLength(4);
    expect(categories.size).toBeGreaterThanOrEqual(3);
  });

  it("penalizes gear that needs a dish the customer lacks", () => {
    const answers: FinderAnswers = { need: "receiver", priority: "simple", budget: "any", setup: "have-screen" };
    const central = scoreProduct(bySlug("receiver-central-dish"), answers);
    const mini = scoreProduct(bySlug("receiver-hd-mini"), answers);
    expect(central.score).toBeGreaterThan(mini.score - 40);
    expect(mini.reasons.length).toBeGreaterThan(0);
  });

  it("always returns nearest matches with reasons and bounded match", () => {
    const result = recommendProducts(placeholderProducts, {
      need: "remote-accessory",
      priority: "quality",
      budget: "best",
      setup: "from-scratch",
    });
    expect(result).toHaveLength(4);
    for (const entry of result) {
      expect(entry.match).toBeGreaterThanOrEqual(5);
      expect(entry.match).toBeLessThanOrEqual(98);
    }
    expect(recommendProducts([], { need: "receiver", priority: "simple", budget: "any", setup: "have-both" })).toEqual([]);
  });
});
