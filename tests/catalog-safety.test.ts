import { afterEach, describe, expect, it, vi } from "vitest";

import { getProductBySlug, getProducts, getRelatedProducts } from "@/features/products/data";
import { placeholderProducts } from "@/features/products/placeholders";

// `server-only` throws outside a React Server Components build.
vi.mock("server-only", () => ({}));

afterEach(() => vi.unstubAllEnvs());

describe("public catalog safety", () => {
  it.each([undefined, "", "false", "1", "TRUE"])(
    "exposes no stand-in products when the flag is %j",
    async (value) => {
      vi.stubEnv("SHOW_PLACEHOLDER_PRODUCTS", value);

      expect(await getProducts()).toEqual([]);
      expect(await getProductBySlug("placeholder-receivers-1")).toBeNull();
    },
  );

  it.each(["development", "test"])(
    "shows only labelled stand-ins when explicitly enabled in %s",
    async (environment) => {
      vi.stubEnv("NODE_ENV", environment);
      vi.stubEnv("SHOW_PLACEHOLDER_PRODUCTS", "true");
      const products = await getProducts();

      expect(products.length).toBeGreaterThan(0);
      expect(products.every((product) => product.isPlaceholder)).toBe(true);
    },
  );

  it("stays empty in production even when the flag is true", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SHOW_PLACEHOLDER_PRODUCTS", "true");
    const [standIn] = placeholderProducts;

    expect(await getProducts()).toEqual([]);
    expect(await getProductBySlug(standIn!.slug)).toBeNull();
    expect(await getRelatedProducts(standIn!)).toEqual([]);
  });
});
