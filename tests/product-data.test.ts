import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  isSupabaseConfigured: vi.fn(),
  tableResults: {} as Record<string, { data: unknown[] | null; error: { message: string } | null }>,
  queryCalls: [] as Array<{ table: string; method: string; args: unknown[] }>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/supabase/env", () => ({ isSupabaseConfigured: mocks.isSupabaseConfigured }));

import { getProducts } from "@/features/products/data";

function makeQuery(table: string) {
  const query = {
    select: (...args: unknown[]) => {
      mocks.queryCalls.push({ table, method: "select", args });
      return query;
    },
    eq: (...args: unknown[]) => {
      mocks.queryCalls.push({ table, method: "eq", args });
      return query;
    },
    order: (...args: unknown[]) => {
      mocks.queryCalls.push({ table, method: "order", args });
      return query;
    },
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(mocks.tableResults[table]).then(resolve, reject),
  };
  return query;
}

describe("Supabase product data", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.queryCalls.length = 0;
    mocks.isSupabaseConfigured.mockReturnValue(true);
    mocks.tableResults.categories = {
      data: [
        { id: "active-category", slug: "receivers" },
        { id: "another-active-category", slug: "remotes" },
        { id: "unrecognized-active-category", slug: "other-category" },
      ],
      error: null,
    };
    mocks.tableResults.products = {
      data: [
        {
          slug: "priced-receiver",
          name: "Receiver",
          category_id: "active-category",
          description: "A receiver",
          price: 12550,
          availability_status: "in_stock",
        },
        {
          slug: "ask-for-price",
          name: "Remote",
          category_id: "another-active-category",
          description: null,
          price: null,
          availability_status: "on_request",
        },
        {
          slug: "inactive-category-product",
          name: "Inactive category product",
          category_id: "inactive-category",
          description: null,
          price: 5000,
          availability_status: "in_stock",
        },
        {
          slug: "unrecognized-slug-product",
          name: "Unrecognized slug product",
          category_id: "unrecognized-active-category",
          description: null,
          price: 7500,
          availability_status: "in_stock",
        },
      ],
      error: null,
    };

    mocks.createClient.mockResolvedValue({
      from: (table: string) => makeQuery(table),
    });
  });

  it("maps published rows and preserves both numeric and NULL prices", async () => {
    await expect(getProducts()).resolves.toEqual([
      {
        slug: "priced-receiver",
        name: "Receiver",
        categoryId: "receivers",
        description: "A receiver",
        pricePiasters: 12550,
        availability: "in_stock",
        images: [],
      },
      {
        slug: "ask-for-price",
        name: "Remote",
        categoryId: "remotes",
        description: null,
        pricePiasters: null,
        availability: "on_request",
        images: [],
      },
    ]);
  });

  it("excludes products whose active category slug is not supported by the storefront", async () => {
    const products = await getProducts();

    expect(products.map((product) => product.slug)).not.toContain("unrecognized-slug-product");
  });

  it("explicitly requests active categories and published products", async () => {
    await getProducts();

    expect(mocks.queryCalls).toContainEqual({
      table: "categories",
      method: "eq",
      args: ["is_active", true],
    });
    expect(mocks.queryCalls).toContainEqual({
      table: "products",
      method: "eq",
      args: ["is_published", true],
    });
  });

  it("fails clearly when the categories query fails", async () => {
    mocks.tableResults.categories = {
      data: null,
      error: { message: "categories unavailable" },
    };

    await expect(getProducts()).rejects.toThrow("تعذر تحميل أقسام المنتجات.");
  });

  it("fails clearly when the products query fails", async () => {
    mocks.tableResults.products = {
      data: null,
      error: { message: "products unavailable" },
    };

    await expect(getProducts()).rejects.toThrow("تعذر تحميل المنتجات.");
  });
});
