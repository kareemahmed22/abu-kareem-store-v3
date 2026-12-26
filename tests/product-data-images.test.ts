import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  results: {} as Record<string, { data: unknown; error: { message: string } | null }>,
  calls: [] as Array<{ table: string; method: string; args: unknown[] }>,
  sign: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/supabase/env", () => ({ isSupabaseConfigured: () => true }));

import { getProductBySlug, getProducts } from "@/features/products/data";
import { SIGNED_URL_SECONDS } from "@/features/products/image-rules";

function query(table: string) {
  const api: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "order"]) {
    api[method] = (...args: unknown[]) => (mocks.calls.push({ table, method, args }), api);
  }
  api.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(mocks.results[table]).then(resolve, reject);
  return api;
}

const product = (id: string, slug: string) => ({
  id,
  slug,
  name: slug,
  category_id: "cat-receivers",
  description: "",
  price: null,
  availability_status: "on_request",
});
const image = (productId: string, n: number) => ({
  product_id: productId,
  storage_path: `${productId}/${n}.jpg`,
  alt_text: `alt ${productId} ${n}`,
  display_order: n,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.calls.length = 0;
  mocks.results.categories = { data: [{ id: "cat-receivers", slug: "receivers" }], error: null };
  mocks.results.products = { data: [product("p1", "one"), product("p2", "two")], error: null };
  mocks.results.product_images = {
    data: [image("p1", 0), image("p1", 1), image("p2", 0), image("ghost", 0)],
    error: null,
  };
  mocks.sign.mockImplementation(async (paths: string[]) => ({
    data: paths.map((path) => ({ path, signedUrl: `https://signed.test/${path}?t=1`, error: null })),
    error: null,
  }));
  mocks.createClient.mockResolvedValue({
    from: query,
    storage: { from: (bucket: string) => ({ createSignedUrls: (paths: string[], ttl: number) => (mocks.calls.push({ table: bucket, method: "sign", args: [paths, ttl] }), mocks.sign(paths)) }) },
  });
});

describe("catalog pictures", () => {
  it("lists only the main picture of each product, signed once with a short expiry", async () => {
    const products = await getProducts();
    expect(products.map((item) => item.images)).toEqual([
      [{ src: "https://signed.test/p1/0.jpg?t=1", alt: "alt p1 0" }],
      [{ src: "https://signed.test/p2/0.jpg?t=1", alt: "alt p2 0" }],
    ]);
    const signCalls = mocks.calls.filter((call) => call.method === "sign");
    expect(signCalls).toHaveLength(1);
    expect(signCalls[0]?.table).toBe("product-images");
    expect(signCalls[0]?.args).toEqual([["p1/0.jpg", "p2/0.jpg"], SIGNED_URL_SECONDS]);
  });

  it("never signs a picture of a product that was not loaded", async () => {
    await getProducts();
    const paths = mocks.calls.find((call) => call.method === "sign")?.args[0] as string[];
    expect(paths.some((path) => path.startsWith("ghost/"))).toBe(false);
  });

  it("returns every picture, in order, for a single product", async () => {
    mocks.results.products = { data: [product("p1", "one")], error: null };
    const found = await getProductBySlug("one");
    expect(found?.images.map((item) => item.alt)).toEqual(["alt p1 0", "alt p1 1"]);
    expect(mocks.calls).toContainEqual({ table: "product_images", method: "in", args: ["product_id", ["p1"]] });
    expect(mocks.calls).toContainEqual({ table: "products", method: "eq", args: ["slug", "one"] });
  });

  it("still shows products, without pictures, when pictures cannot be read", async () => {
    mocks.results.product_images = { data: null, error: { message: "boom" } };
    const products = await getProducts();
    expect(products).toHaveLength(2);
    expect(products.every((item) => item.images.length === 0)).toBe(true);
  });

  it("still shows products when signing fails, and skips only the path that failed", async () => {
    mocks.sign.mockResolvedValueOnce({ data: null, error: { message: "down" } });
    expect((await getProducts()).every((item) => item.images.length === 0)).toBe(true);

    mocks.sign.mockImplementationOnce(async (paths: string[]) => ({
      data: [
        { path: paths[0], signedUrl: null, error: "Object not found" },
        { path: paths[1], signedUrl: "https://signed.test/ok", error: null },
      ],
      error: null,
    }));
    const products = await getProducts();
    expect(products[0]?.images).toEqual([]);
    expect(products[1]?.images).toHaveLength(1);
  });

  it("does not ask for pictures when there are no products", async () => {
    mocks.results.products = { data: [], error: null };
    expect(await getProducts()).toEqual([]);
    expect(mocks.calls.some((call) => call.table === "product_images")).toBe(false);
  });

  it("returns null for a slug that is not published", async () => {
    mocks.results.products = { data: [], error: null };
    expect(await getProductBySlug("draft")).toBeNull();
  });
});
