import { describe, expect, it } from "vitest";

import { placeholderProducts } from "@/features/products/placeholders";
import {
  brandsFor,
  recommendRemotes,
  remoteKind,
  remoteOrderMessage,
  remoteUnknownBrandMessage,
  type RemoteFinderAnswers,
} from "@/features/products/remote-finder";
import type { Product } from "@/features/products/types";

const slugs = (answers: RemoteFinderAnswers, products: readonly Product[] = placeholderProducts) =>
  recommendRemotes(products, answers).map((entry) => entry.product.slug);

describe("smart remote finder", () => {
  it("lists common Egyptian TV and receiver brands", () => {
    expect(brandsFor("tv").map((brand) => brand.label)).toContain("سامسونج");
    expect(brandsFor("tv").map((brand) => brand.label)).toContain("تورنيدو");
    expect(brandsFor("receiver").map((brand) => brand.label)).toContain("ستار سات");
    expect(brandsFor("receiver").map((brand) => brand.label)).toContain("سيناتور");
  });

  it("classifies placeholder remotes by kind", () => {
    const bySlug = (slug: string) => placeholderProducts.find((p) => p.slug === slug)!;
    expect(remoteKind(bySlug("remote-tv"))).toBe("tv");
    expect(remoteKind(bySlug("remote-receiver"))).toBe("receiver");
    expect(remoteKind(bySlug("remote-universal"))).toBe("universal");
  });

  it("recommends the TV remote first for a TV, universal as fallback", () => {
    const result = slugs({ deviceType: "tv", brandId: "samsung", condition: "lost" });
    expect(result[0]).toBe("remote-tv");
    expect(result).toContain("remote-universal");
    expect(result).not.toContain("remote-receiver");
  });

  it("recommends the receiver remote first for a receiver", () => {
    const result = slugs({ deviceType: "receiver", brandId: "starsat", condition: "broken" });
    expect(result[0]).toBe("remote-receiver");
    expect(result).not.toContain("remote-tv");
  });

  it("boosts a product whose copy mentions the brand", () => {
    const branded: Product = {
      slug: "remote-samsung",
      name: "ريموت شاشة سامسونج",
      categoryId: "remotes",
      description: "ريموت بديل غالبًا متوافق مع سامسونج.",
      pricePiasters: null,
      availability: "in_stock",
      images: [],
    };
    const result = slugs(
      { deviceType: "tv", brandId: "samsung", condition: "lost" },
      [...placeholderProducts, branded],
    );
    expect(result[0]).toBe("remote-samsung");
  });

  it("never promises guaranteed compatibility and asks to confirm the model", () => {
    const [first] = recommendRemotes(placeholderProducts, {
      deviceType: "tv",
      brandId: "lg",
      condition: "lost",
    });
    expect(first!.reasons.join(" ")).toContain("ابعت الموديل واتساب للتأكيد");
    expect(first!.reasons.join(" ")).not.toContain("مضمون");
  });

  it("only recommends remotes, never other categories", () => {
    const result = recommendRemotes(placeholderProducts, {
      deviceType: "receiver",
      brandId: "other",
      condition: "lost",
    });
    for (const entry of result) expect(entry.product.categoryId).toBe("remotes");
  });

  it("builds a WhatsApp order message with brand, model and condition", () => {
    const message = remoteOrderMessage("ريموت شاشة", {
      deviceType: "tv",
      brandId: "samsung",
      model: "UA43T5300",
      condition: "lost",
    });
    expect(message).toContain("شاشة سامسونج");
    expect(message).toContain("UA43T5300");
    expect(message).toContain("ضاع");
    expect(message).toContain("ريموت شاشة");
  });

  it("builds an unknown-brand WhatsApp message", () => {
    const message = remoteUnknownBrandMessage({
      deviceType: "receiver",
      brandId: "other",
      condition: "broken",
    });
    expect(message).toContain("رسيفر");
    expect(message).toContain("عطلان");
  });
});
