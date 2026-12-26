import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createProductRecord, updateProductRecord } from "@/features/admin-products/service";
import { parseProductForm } from "@/features/admin-products/schema";
import { ProductCard } from "@/features/products/components/product-card";
import { availabilityTone, formatAvailability, formatPrice } from "@/features/products/labels";
import { type Product, type ProductAvailability, productAvailabilities } from "@/features/products/types";

import { makeFakeDb } from "./helpers/fake-db";

vi.mock("server-only", () => ({}));

const CATEGORY = "00000000-0000-4000-8000-0000000000b1";
const PRODUCT = "00000000-0000-4000-8000-0000000000d1";
const categories = [{ id: CATEGORY, is_active: true }];

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const productForm = (overrides: Record<string, string> = {}) =>
  form({ name: "HD Receiver", slug: "", categoryId: CATEGORY, description: "", price: "", availability: "on_request", status: "draft", ...overrides });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("availability: the approved states and their Arabic text", () => {
  it("has exactly the three approved states", () => {
    expect([...productAvailabilities].sort()).toEqual(["in_stock", "on_request", "out_of_stock"]);
  });

  it("shows the approved Arabic text for each", () => {
    expect(formatAvailability("in_stock")).toBe("متوفر");
    expect(formatAvailability("out_of_stock")).toBe("غير متوفر");
    expect(formatAvailability("on_request")).toBe("متوفر عند الطلب");
  });

  it("makes «غير متوفر» stand out from the others", () => {
    expect(availabilityTone("out_of_stock")).toBe("danger");
    expect(availabilityTone("in_stock")).toBe("success");
    expect(availabilityTone("on_request")).toBe("neutral");
  });
});

describe("storefront card", () => {
  const product = (availability: ProductAvailability, price: number | null = 125000): Product => ({
    slug: "receiver",
    name: "HD Receiver",
    categoryId: "receivers",
    description: null,
    pricePiasters: price,
    availability,
    images: [],
  });
  const render = (p: Product) => renderToStaticMarkup(createElement(ProductCard, { product: p }));

  it.each(productAvailabilities)("shows the status of a %s product, and keeps the product visible", (availability) => {
    const html = render(product(availability));
    expect(html).toContain(formatAvailability(availability));
    expect(html).toContain("HD Receiver");
    expect(html).toContain('href="/products/receiver"');
  });

  it("marks an unavailable product clearly (border and colour, not colour alone)", () => {
    expect(render(product("out_of_stock"))).toContain("border-destructive");
    expect(render(product("in_stock"))).not.toContain("border-destructive");
  });

  it.each(productAvailabilities)("an empty price still says «اسأل عن السعر» when the status is %s", (availability) => {
    const html = render(product(availability, null));
    expect(html).toContain("اسأل عن السعر");
    expect(html).toContain(formatAvailability(availability));
  });

  it("formatPrice keeps NULL as the inquiry text and never turns it into zero", () => {
    expect(formatPrice(null)).toBe("اسأل عن السعر");
    expect(formatPrice(0)).not.toBe("اسأل عن السعر");
  });
});

describe("the form accepts only the three states", () => {
  it.each(productAvailabilities)("accepts %s", (availability) => {
    const parsed = parseProductForm(productForm({ availability }));
    expect(parsed.ok && parsed.data.availability).toBe(availability);
  });

  it.each(["", "sold", "IN_STOCK", " in_stock", "in_stock ", "available", "null", "0", "in_stock,out_of_stock"])(
    "rejects %j before it can reach the database",
    (availability) => {
      const parsed = parseProductForm(productForm({ availability }));
      expect(parsed.ok).toBe(false);
      expect(!parsed.ok && parsed.fieldErrors.availability).toBeTruthy();
    },
  );

  it("rejects a missing field", () => {
    const data = productForm();
    data.delete("availability");
    expect(parseProductForm(data).ok).toBe(false);
  });
});

describe("saving availability", () => {
  it.each(productAvailabilities)("create stores %s", async (availability) => {
    const fake = makeFakeDb({ categories });
    expect((await createProductRecord(fake.db, productForm({ availability }))).ok).toBe(true);
    expect(fake.tables.products![0]).toMatchObject({ availability_status: availability, is_published: false });
  });

  it("an invalid state writes nothing, on create and on update", async () => {
    const fake = makeFakeDb({
      categories,
      products: [{ id: PRODUCT, slug: "hd", name: "HD", category_id: CATEGORY, availability_status: "in_stock" }],
    });
    expect((await createProductRecord(fake.db, productForm({ availability: "sold" }))).ok).toBe(false);
    const result = await updateProductRecord(fake.db, PRODUCT, productForm({ availability: "sold" }));
    expect(result.status).toBe("error");
    expect(fake.tables.products).toHaveLength(1);
    expect(fake.tables.products![0]).toMatchObject({ availability_status: "in_stock" });
    expect(fake.calls.filter((call) => call.startsWith("insert") || call.startsWith("update"))).toEqual([]);
  });

  it.each([
    ["in_stock", "out_of_stock"],
    ["out_of_stock", "on_request"],
    ["on_request", "in_stock"],
  ] as const)("changing %s to %s changes only the status: publication, price, text and pictures stay", async (from, to) => {
    const fake = makeFakeDb({
      categories,
      products: [
        {
          id: PRODUCT, slug: "hd", name: "HD Receiver", category_id: CATEGORY, description: "Full HD",
          price: 125000, availability_status: from, is_published: true,
        },
      ],
      product_images: [
        { id: "00000000-0000-4000-8000-000000000101", product_id: PRODUCT, storage_path: `${PRODUCT}/a.png`, alt_text: "a", display_order: 0 },
      ],
    });
    const result = await updateProductRecord(
      fake.db,
      PRODUCT,
      productForm({ name: "HD Receiver", slug: "", description: "Full HD", price: "1250", availability: to, status: "published" }),
    );
    expect(result.status).toBe("success");
    expect(fake.tables.products![0]).toMatchObject({
      availability_status: to, is_published: true, price: 125000, description: "Full HD", slug: "hd",
    });
    expect(fake.tables.product_images).toHaveLength(1);
    expect(fake.calls).not.toContain("delete product_images");
  });

  it("a draft stays a draft whatever its availability", async () => {
    const fake = makeFakeDb({
      categories,
      products: [{ id: PRODUCT, slug: "hd", name: "HD", category_id: CATEGORY, availability_status: "on_request", is_published: false }],
    });
    await updateProductRecord(fake.db, PRODUCT, productForm({ name: "HD", availability: "in_stock", status: "draft" }));
    expect(fake.tables.products![0]).toMatchObject({ availability_status: "in_stock", is_published: false });
  });

  it("an empty price stays NULL when the status changes", async () => {
    const fake = makeFakeDb({
      categories,
      products: [{ id: PRODUCT, slug: "hd", name: "HD", category_id: CATEGORY, price: null, availability_status: "on_request", is_published: true }],
    });
    await updateProductRecord(fake.db, PRODUCT, productForm({ name: "HD", price: "", availability: "out_of_stock", status: "published" }));
    expect(fake.tables.products![0]).toMatchObject({ price: null, availability_status: "out_of_stock" });
  });
});
