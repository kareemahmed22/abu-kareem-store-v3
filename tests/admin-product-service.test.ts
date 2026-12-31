import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  abandonImageUploadRecord,
  adminMessages,
  createProductRecord,
  deleteProductRecord,
  finalizeImageUploadRecord,
  manageProductImageRecord,
  requestImageUploadRecord,
  updateProductRecord,
} from "@/features/admin-products/service";
import { imageMessages, MAX_IMAGE_BYTES, MAX_IMAGES_PER_PRODUCT } from "@/features/products/image-rules";

import { GIF, JPEG, makeFakeDb, PNG, TEXT } from "./helpers/fake-db";

vi.mock("server-only", () => ({}));

const CATEGORY = "00000000-0000-4000-8000-0000000000b1";
const INACTIVE_CATEGORY = "00000000-0000-4000-8000-0000000000b2";
const PRODUCT = "00000000-0000-4000-8000-0000000000d1";
const OTHER_PRODUCT = "00000000-0000-4000-8000-0000000000d2";
const IMG = (n: number) => `00000000-0000-4000-8000-00000000010${n}`;

const categories = [
  { id: CATEGORY, is_active: true },
  { id: INACTIVE_CATEGORY, is_active: false },
];

const form = (values: Record<string, string | File>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

const productForm = (overrides: Record<string, string> = {}) =>
  form({
    name: "HD Receiver",
    slug: "",
    categoryId: CATEGORY,
    description: "",
    price: "",
    availability: "on_request",
    status: "draft",
    ...overrides,
  });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("create product", () => {
  it("stores a missing price as NULL and a draft as unpublished", async () => {
    const fake = makeFakeDb({ categories });
    const result = await createProductRecord(fake.db, productForm());
    expect(result.ok).toBe(true);
    expect(fake.tables.products).toHaveLength(1);
    expect(fake.tables.products![0]).toMatchObject({ price: null, is_published: false, slug: "hd-receiver" });
  });

  it("stores zero as zero, and EGP as piasters", async () => {
    const fake = makeFakeDb({ categories });
    await createProductRecord(fake.db, productForm({ name: "Free", price: "0" }));
    await createProductRecord(fake.db, productForm({ name: "Paid", price: "١٢٥٫٥٠" }));
    expect(fake.tables.products!.map((row) => row.price)).toEqual([0, 12550]);
  });

  it("publishes only when asked", async () => {
    const fake = makeFakeDb({ categories });
    await createProductRecord(fake.db, productForm({ status: "published", price: "" }));
    expect(fake.tables.products![0]).toMatchObject({ is_published: true, price: null });
  });

  it("refuses a missing name without touching the database", async () => {
    const fake = makeFakeDb({ categories });
    const result = await createProductRecord(fake.db, productForm({ name: "  " }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.state.fieldErrors?.name).toBeTruthy();
      expect(result.state.values?.name).toBe("  ");
    }
    expect(fake.calls).toEqual([]);
  });

  it.each([
    ["a made-up category", "00000000-0000-4000-8000-0000000000ee"],
    ["an inactive category", INACTIVE_CATEGORY],
  ])("refuses %s", async (_label, categoryId) => {
    const fake = makeFakeDb({ categories });
    const result = await createProductRecord(fake.db, productForm({ categoryId }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.state.fieldErrors?.categoryId).toBeTruthy();
    expect(fake.tables.products).toHaveLength(0);
  });

  it("refuses a typed slug that is already taken", async () => {
    const fake = makeFakeDb({ categories, products: [{ id: PRODUCT, slug: "taken" }] });
    const result = await createProductRecord(fake.db, productForm({ slug: "taken" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.state.fieldErrors?.slug).toBe(adminMessages.slugTaken);
    expect(fake.tables.products).toHaveLength(1);
  });

  it("finds a free slug when the generated one is taken", async () => {
    const fake = makeFakeDb({ categories, products: [{ id: PRODUCT, slug: "hd-receiver" }] });
    const result = await createProductRecord(fake.db, productForm());
    expect(result.ok).toBe(true);
    const slugs = fake.tables.products!.map((row) => row.slug as string);
    expect(new Set(slugs).size).toBe(2);
    expect(slugs[1]).toMatch(/^hd-receiver-[0-9a-f]{4}$/);
  });

  it("generates a valid slug for an Arabic-only name", async () => {
    const fake = makeFakeDb({ categories });
    await createProductRecord(fake.db, productForm({ name: "رسيفر عالي الدقة" }));
    expect(fake.tables.products![0]!.slug).toBe("product");
  });

  it("turns an unexpected database error into a clear message, not a crash", async () => {
    const fake = makeFakeDb({ categories, failInsert: "products" });
    const result = await createProductRecord(fake.db, productForm());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.state.message).toBe(adminMessages.generic);
  });
});

describe("update product", () => {
  const seed = () =>
    makeFakeDb({
      categories,
      products: [
        { id: PRODUCT, slug: "old-slug", name: "Old", price: 5000, is_published: true },
        { id: OTHER_PRODUCT, slug: "other", name: "Other", price: null, is_published: false },
      ],
    });

  it("saves the changes and keeps NULL as NULL", async () => {
    const fake = seed();
    const state = await updateProductRecord(fake.db, PRODUCT, productForm({ name: "New", slug: "old-slug", price: "" }));
    expect(state.status).toBe("success");
    expect(fake.tables.products![0]).toMatchObject({ name: "New", price: null });
  });

  it("keeps the current slug when the field is left blank", async () => {
    const fake = seed();
    await updateProductRecord(fake.db, PRODUCT, productForm({ slug: "" }));
    expect(fake.tables.products![0]!.slug).toBe("old-slug");
  });

  it("refuses another product's slug", async () => {
    const fake = seed();
    const state = await updateProductRecord(fake.db, PRODUCT, productForm({ slug: "other" }));
    expect(state.status).toBe("error");
    expect(state.fieldErrors?.slug).toBe(adminMessages.slugTaken);
    expect(fake.tables.products![0]!.slug).toBe("old-slug");
  });

  it("reports a product that does not exist instead of pretending to save", async () => {
    const fake = seed();
    const state = await updateProductRecord(fake.db, "00000000-0000-4000-8000-0000000000ee", productForm());
    expect(state).toMatchObject({ status: "error", message: adminMessages.notFound });
    expect((await updateProductRecord(fake.db, "not-a-uuid", productForm())).status).toBe("error");
  });

  it("refuses an invalid category without writing", async () => {
    const fake = seed();
    const state = await updateProductRecord(fake.db, PRODUCT, productForm({ categoryId: INACTIVE_CATEGORY }));
    expect(state.fieldErrors?.categoryId).toBeTruthy();
    expect(fake.calls).toEqual([]);
  });
});

describe("delete product", () => {
  const path = `${PRODUCT}/${IMG(1)}.jpg`;
  const seed = (published: boolean, extra = {}) =>
    makeFakeDb({
      products: [{ id: PRODUCT, is_published: published }],
      product_images: [{ id: IMG(1), product_id: PRODUCT, storage_path: path, display_order: 0 }],
      objects: [path],
      ...extra,
    });

  it.each([
    ["a draft", false],
    ["a published product", true],
  ])("needs an explicit confirmation for %s", async (_label, published) => {
    const fake = seed(published);
    expect(await deleteProductRecord(fake.db, PRODUCT, false)).toMatchObject({
      status: "error",
      message: adminMessages.confirmDelete,
    });
    expect(fake.tables.products).toHaveLength(1);
    expect(fake.objects.size).toBe(1);
    expect(fake.calls).toEqual([]);
  });

  it("deletes a published product too, files first, then the product and its image rows", async () => {
    const fake = seed(true);
    expect((await deleteProductRecord(fake.db, PRODUCT, true)).status).toBe("success");
    expect(fake.calls.indexOf("storage.remove 1")).toBeGreaterThanOrEqual(0);
    expect(fake.calls.indexOf("storage.remove 1")).toBeLessThan(fake.calls.indexOf("delete products"));
    expect(fake.objects.size).toBe(0);
    expect(fake.tables.products).toHaveLength(0);
    expect(fake.tables.product_images).toHaveLength(0);
  });

  it("removes the files first, then the product and its image rows", async () => {
    const fake = seed(false);
    expect((await deleteProductRecord(fake.db, PRODUCT, true)).status).toBe("success");
    expect(fake.calls.indexOf("storage.remove 1")).toBeGreaterThanOrEqual(0);
    expect(fake.calls.indexOf("storage.remove 1")).toBeLessThan(fake.calls.indexOf("delete products"));
    expect(fake.objects.size).toBe(0);
    expect(fake.tables.products).toHaveLength(0);
    expect(fake.tables.product_images).toHaveLength(0);
  });

  it("removes new-style and legacy files together, and files left in the folder without a record", async () => {
    const legacy = "products/old-receiver.jpg";
    const stray = `${PRODUCT}/${IMG(9)}.png`; // uploaded, never saved
    const fake = makeFakeDb({
      products: [{ id: PRODUCT, is_published: false }],
      product_images: [
        { id: IMG(1), product_id: PRODUCT, storage_path: path, display_order: 0 },
        { id: IMG(2), product_id: PRODUCT, storage_path: legacy, display_order: 1 },
      ],
      objects: [path, legacy, stray, `${OTHER_PRODUCT}/${IMG(3)}.jpg`],
    });
    expect((await deleteProductRecord(fake.db, PRODUCT, true)).status).toBe("success");
    expect(fake.objects.keys()).toEqual([`${OTHER_PRODUCT}/${IMG(3)}.jpg`]); // nothing else is touched
    expect(fake.tables.products).toHaveLength(0);
    expect(fake.tables.product_images).toHaveLength(0);
  });

  it("keeps a legacy file that another product's picture still uses", async () => {
    const legacy = "products/shared.jpg";
    const fake = makeFakeDb({
      products: [{ id: PRODUCT, is_published: false }, { id: OTHER_PRODUCT, is_published: true }],
      product_images: [
        { id: IMG(1), product_id: PRODUCT, storage_path: legacy, display_order: 0 },
        { id: IMG(2), product_id: OTHER_PRODUCT, storage_path: legacy, display_order: 0 },
      ],
      objects: [legacy],
    });
    expect((await deleteProductRecord(fake.db, PRODUCT, true)).status).toBe("success");
    expect(fake.objects.has(legacy)).toBe(true);
    expect(fake.tables.product_images!.map((row) => row.id)).toEqual([IMG(2)]);
  });

  it.each([
    ["another product's folder", `${OTHER_PRODUCT}/${IMG(3)}.jpg`],
    ["a traversal", "products/../secret.jpg"],
    ["an absolute path", "/etc/passwd"],
    ["a URL", "https://example.com/x.jpg"],
  ])("refuses a product with %s and deletes nothing", async (_label, bad) => {
    const fake = makeFakeDb({
      products: [{ id: PRODUCT, is_published: false }],
      product_images: [
        { id: IMG(1), product_id: PRODUCT, storage_path: path, display_order: 0 },
        { id: IMG(2), product_id: PRODUCT, storage_path: bad, display_order: 1 },
      ],
      objects: [path],
    });
    expect(await deleteProductRecord(fake.db, PRODUCT, true)).toMatchObject({
      status: "error",
      message: adminMessages.imageUnsafePath,
    });
    expect(fake.calls.filter((call) => call.startsWith("storage.remove"))).toEqual([]);
    expect(fake.objects.has(path)).toBe(true);
    expect(fake.tables.products).toHaveLength(1);
    expect(fake.tables.product_images).toHaveLength(2);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("unsafe image paths"), expect.any(Object));
  });

  it.each([
    ["a draft", false],
    ["a published product", true],
  ])("keeps %s and every record when its files cannot be removed", async (_label, published) => {
    const fake = seed(published, { failRemove: true });
    expect(await deleteProductRecord(fake.db, PRODUCT, true)).toMatchObject({
      status: "error",
      message: adminMessages.deleteFilesFailed,
    });
    expect(fake.tables.products).toHaveLength(1);
    expect(fake.tables.product_images).toHaveLength(1);
  });

  it("keeps everything when the folder cannot be listed", async () => {
    const fake = seed(false, { failList: true });
    expect(await deleteProductRecord(fake.db, PRODUCT, true)).toMatchObject({ message: adminMessages.deleteFilesFailed });
    expect(fake.objects.size).toBe(1);
    expect(fake.tables.products).toHaveLength(1);
  });

  it("leaves no record pointing at a deleted file when deleting the product itself fails", async () => {
    const fake = seed(false, { failDelete: "products" });
    expect(await deleteProductRecord(fake.db, PRODUCT, true)).toMatchObject({
      status: "error",
      message: adminMessages.deleteProductFailed,
    });
    expect(fake.objects.size).toBe(0);
    expect(fake.tables.products).toHaveLength(1); // still there, so deleting again works
    expect(fake.tables.product_images).toHaveLength(0); // nothing points at the removed file
  });

  it("can be retried after a failure and then succeeds", async () => {
    const fake = seed(false, { failDelete: "products" });
    await deleteProductRecord(fake.db, PRODUCT, true);
    const retry = makeFakeDb({ products: fake.tables.products });
    expect((await deleteProductRecord(retry.db, PRODUCT, true)).status).toBe("success");
  });
});

describe("request an upload ticket", () => {
  const seed = (extra = {}) => makeFakeDb({ products: [{ id: PRODUCT, name: "HD Receiver" }], ...extra });
  const png = { mime: "image/png", size: 1000 };

  it("issues one path, inside the product's folder, chosen by the server", async () => {
    const fake = seed();
    const ticket = await requestImageUploadRecord(fake.db, PRODUCT, png);
    expect(ticket).toMatchObject({ ok: true, token: "ticket-token" });
    if (ticket.ok) expect(ticket.path).toMatch(new RegExp(`^${PRODUCT}/[0-9a-f-]{36}\.png$`));
    expect(fake.tickets).toHaveLength(1);
    // Nothing is stored or recorded yet.
    expect(fake.tables.product_images).toHaveLength(0);
    expect(fake.objects.size).toBe(0);
  });

  it("ignores any path the caller tries to send", async () => {
    const fake = seed();
    const ticket = await requestImageUploadRecord(fake.db, PRODUCT, {
      ...png,
      path: `${OTHER_PRODUCT}/evil.png`,
      productId: OTHER_PRODUCT,
    });
    expect(ticket.ok && ticket.path.startsWith(`${PRODUCT}/`)).toBe(true);
  });

  it("gives every ticket a different path", async () => {
    const fake = seed();
    const [a, b] = [await requestImageUploadRecord(fake.db, PRODUCT, png), await requestImageUploadRecord(fake.db, PRODUCT, png)];
    expect(a.ok && b.ok && a.path !== b.path).toBe(true);
  });

  it("accepts exactly 5 MiB and refuses one byte more", async () => {
    const fake = seed();
    expect((await requestImageUploadRecord(fake.db, PRODUCT, { mime: "image/jpeg", size: MAX_IMAGE_BYTES })).ok).toBe(true);
    expect(await requestImageUploadRecord(fake.db, PRODUCT, { mime: "image/jpeg", size: MAX_IMAGE_BYTES + 1 })).toEqual({
      ok: false,
      message: imageMessages.tooLarge,
    });
  });

  it.each([
    ["a disallowed type", { mime: "image/gif", size: 10 }],
    ["an unknown type", { mime: "text/html", size: 10 }],
    ["a zero size", { mime: "image/png", size: 0 }],
    ["a fractional size", { mime: "image/png", size: 1.5 }],
    ["no input", null],
    ["a string size", { mime: "image/png", size: "10" }],
  ])("refuses %s without signing anything", async (_label, input) => {
    const fake = seed();
    expect((await requestImageUploadRecord(fake.db, PRODUCT, input)).ok).toBe(false);
    expect(fake.tickets).toHaveLength(0);
  });

  it("refuses a product that does not exist, a bad id, and a full product", async () => {
    const fake = seed({
      product_images: Array.from({ length: MAX_IMAGES_PER_PRODUCT }, (_, index) => ({
        id: IMG(index), product_id: PRODUCT, storage_path: `${PRODUCT}/${IMG(index)}.jpg`, display_order: index,
      })),
    });
    expect(await requestImageUploadRecord(fake.db, OTHER_PRODUCT, png)).toEqual({ ok: false, message: adminMessages.notFound });
    expect(await requestImageUploadRecord(fake.db, "not-a-uuid", png)).toEqual({ ok: false, message: adminMessages.notFound });
    expect(await requestImageUploadRecord(fake.db, PRODUCT, png)).toEqual({ ok: false, message: imageMessages.limit });
    expect(fake.tickets).toHaveLength(0);
  });

  it("reports a Storage failure clearly", async () => {
    const fake = seed({ failSign: true });
    expect(await requestImageUploadRecord(fake.db, PRODUCT, png)).toEqual({ ok: false, message: adminMessages.imageUploadFailed });
  });
});

describe("finalize an upload", () => {
  const file = (n: number, ext = "png") => `${PRODUCT}/${IMG(n)}.${ext}`;
  const seed = (extra = {}) => makeFakeDb({ products: [{ id: PRODUCT, name: "HD Receiver" }], ...extra });
  const finish = (fake: ReturnType<typeof seed>, path: string, alt = "") =>
    finalizeImageUploadRecord(fake.db, PRODUCT, { path, alt });

  it("saves a record for a real, stored image, linked to the right product", async () => {
    const fake = seed({ objects: [{ path: file(1), bytes: PNG }] });
    expect(await finish(fake, file(1), "front")).toMatchObject({ status: "success", message: adminMessages.imageUploaded });
    expect(fake.tables.product_images).toEqual([
      expect.objectContaining({ product_id: PRODUCT, storage_path: file(1), alt_text: "front", display_order: 0 }),
    ]);
    expect(fake.objects.has(file(1))).toBe(true);
  });

  it("uses the product name as the description, and puts each new picture last", async () => {
    const fake = seed({ objects: [{ path: file(1), bytes: PNG }, { path: file(2, "jpg"), bytes: JPEG }] });
    await finish(fake, file(1));
    await finish(fake, file(2, "jpg"), "side");
    expect(fake.tables.product_images!.map((row) => [row.alt_text, row.display_order])).toEqual([
      ["HD Receiver", 0],
      ["side", 1],
    ]);
  });

  it("accepts a file of exactly 5 MiB", async () => {
    const big = new Uint8Array(MAX_IMAGE_BYTES);
    big.set(PNG);
    const fake = seed({ objects: [{ path: file(1), bytes: big }] });
    expect((await finish(fake, file(1))).status).toBe("success");
  });

  it("removes a file whose content is not the image it claims to be", async () => {
    const fake = seed({ objects: [{ path: file(1), bytes: TEXT }] });
    expect(await finish(fake, file(1))).toMatchObject({ status: "error", message: imageMessages.type });
    expect(fake.objects.size).toBe(0);
    expect(fake.tables.product_images).toHaveLength(0);
  });

  it("removes a GIF renamed to .png, and a JPEG renamed to .png", async () => {
    for (const bytes of [GIF, JPEG]) {
      const fake = seed({ objects: [{ path: file(1), bytes }] });
      expect((await finish(fake, file(1))).status).toBe("error");
      expect(fake.objects.size).toBe(0);
      expect(fake.tables.product_images).toHaveLength(0);
    }
  });

  it("removes a file larger than 5 MiB without reading it", async () => {
    const fake = seed({ objects: [{ path: file(1), bytes: PNG, size: MAX_IMAGE_BYTES + 1 }] });
    expect(await finish(fake, file(1))).toMatchObject({ status: "error", message: imageMessages.tooLarge });
    expect(fake.objects.size).toBe(0);
    expect(fake.calls).not.toContain("storage.download");
  });

  it("removes a file that turns out larger than 5 MiB once read, whatever its metadata says", async () => {
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(PNG);
    const fake = seed({ objects: [{ path: file(1), bytes: big, size: 10 }] });
    expect(await finish(fake, file(1))).toMatchObject({ status: "error", message: imageMessages.tooLarge });
    expect(fake.objects.size).toBe(0);
  });

  it("removes an empty file", async () => {
    const fake = seed({ objects: [{ path: file(1), bytes: new Uint8Array(0) }] });
    expect(await finish(fake, file(1))).toMatchObject({ status: "error", message: imageMessages.empty });
    expect(fake.objects.size).toBe(0);
  });

  it("refuses to save a picture that was never uploaded, and says so", async () => {
    const fake = seed();
    expect(await finish(fake, file(1))).toMatchObject({ status: "error", message: imageMessages.uploadMissing });
    expect(fake.tables.product_images).toHaveLength(0);
  });

  it("does not trust the file name: the content must match the extension", async () => {
    const fake = seed({ objects: [{ path: file(1, "jpg"), bytes: PNG }] });
    expect((await finish(fake, file(1, "jpg"))).status).toBe("error");
    expect(fake.objects.size).toBe(0);
  });

  it.each([
    ["another product's folder", `${OTHER_PRODUCT}/${IMG(1)}.png`],
    ["a traversal", `${PRODUCT}/../${OTHER_PRODUCT}/${IMG(1)}.png`],
    ["a legacy path", "products/receiver.png"],
    ["a name that is not a uuid", `${PRODUCT}/photo.png`],
    ["a type that is not allowed", `${PRODUCT}/${IMG(1)}.gif`],
  ])("refuses %s, and never deletes it", async (_label, path) => {
    const fake = seed({ objects: [{ path, bytes: PNG }] });
    expect(await finish(fake, path)).toMatchObject({ status: "error", message: adminMessages.imageForeignPath });
    expect(fake.objects.has(path)).toBe(true);
    expect(fake.tables.product_images).toHaveLength(0);
    expect(fake.calls).toEqual([]);
  });

  it("refuses malformed input", async () => {
    const fake = seed();
    for (const input of [null, {}, { path: 5 }, { path: file(1), alt: 5 }]) {
      expect((await finalizeImageUploadRecord(fake.db, PRODUCT, input)).status).toBe("error");
    }
    expect((await finalizeImageUploadRecord(fake.db, "nope", { path: file(1) })).status).toBe("error");
  });

  it("cannot save the same file twice, and leaves the saved one alone", async () => {
    const fake = seed({ objects: [{ path: file(1), bytes: PNG }] });
    expect((await finish(fake, file(1))).status).toBe("success");
    expect(await finish(fake, file(1))).toMatchObject({ status: "error", message: adminMessages.imageAlreadySaved });
    expect(fake.tables.product_images).toHaveLength(1);
    expect(fake.objects.has(file(1))).toBe(true);
  });

  it("removes the file when saving the record fails (no orphan)", async () => {
    const fake = seed({ objects: [{ path: file(1), bytes: PNG }], failInsert: "product_images" });
    expect(await finish(fake, file(1))).toMatchObject({ status: "error", message: adminMessages.imageSaveFailed });
    expect(fake.objects.size).toBe(0);
    expect(fake.tables.product_images).toHaveLength(0);
  });

  it("removes the file, and says why, when it cannot be read back (no silent orphan)", async () => {
    const fake = seed({ objects: [{ path: file(1), bytes: PNG }], failDownload: true });
    const result = await finish(fake, file(1));
    expect(result).toMatchObject({ status: "error", message: imageMessages.uploadMissing });
    expect(result.leftover).toBeUndefined();
    expect(fake.tables.product_images).toHaveLength(0);
    expect(fake.objects.size).toBe(0);
  });

  it("removes the file when the product has gone or is full", async () => {
    const gone = makeFakeDb({ objects: [{ path: file(1), bytes: PNG }] });
    expect(await finish(gone as never, file(1))).toMatchObject({ message: adminMessages.notFound });
    expect(gone.objects.size).toBe(0);

    const full = seed({
      objects: [{ path: file(9), bytes: PNG }],
      product_images: Array.from({ length: MAX_IMAGES_PER_PRODUCT }, (_, index) => ({
        id: IMG(index), product_id: PRODUCT, storage_path: file(index, "jpg"), display_order: index,
      })),
    });
    expect(await finish(full, file(9))).toMatchObject({ message: imageMessages.limit });
    expect(full.objects.has(file(9))).toBe(false);
  });
});

describe("finalize: every failure after the upload cleans up", () => {
  const file = `${PRODUCT}/${IMG(1)}.png`;
  const seed = (extra = {}) =>
    makeFakeDb({ products: [{ id: PRODUCT, name: "HD Receiver" }], objects: [{ path: file, bytes: PNG }], ...extra });
  const finish = (fake: ReturnType<typeof seed>, input: unknown = { path: file, alt: "" }) =>
    finalizeImageUploadRecord(fake.db, PRODUCT, input);
  const removed = (fake: ReturnType<typeof seed>) => fake.objects.has(file) === false;

  it.each([
    ["product lookup", { failSelect: "products" }, adminMessages.generic],
    ["existing-record lookup", { failSelectNth: { table: "product_images", nth: 1 } }, adminMessages.generic],
    ["image-count lookup", { failSelectNth: { table: "product_images", nth: 2 } }, adminMessages.generic],
    ["storage info", { failInfo: true }, imageMessages.uploadMissing],
    ["storage download", { failDownload: true }, imageMessages.uploadMissing],
    ["record insert", { failInsert: "product_images" }, adminMessages.imageSaveFailed],
  ])("%s fails: the file is removed, no record, a clear message", async (_label, extra, message) => {
    const fake = seed(extra);
    const result = await finish(fake);
    expect(result).toMatchObject({ status: "error", message });
    expect(result.leftover).toBeUndefined();
    expect(removed(fake)).toBe(true);
    expect(fake.tables.product_images).toHaveLength(0);
  });

  it.each([
    ["longer than 300 characters", { path: file, alt: "x".repeat(301) }, imageMessages.altTooLong],
    ["not text", { path: file, alt: 5 }, adminMessages.fix],
  ])("an alt that is %s removes the file", async (_label, input, message) => {
    const fake = seed();
    expect(await finish(fake, input)).toMatchObject({ status: "error", message });
    expect(removed(fake)).toBe(true);
    expect(fake.tables.product_images).toHaveLength(0);
  });

  it.each([
    ["product lookup", { failSelect: "products" }],
    ["info", { failInfo: true }],
    ["download", { failDownload: true }],
    ["insert", { failInsert: "product_images" }],
  ])("when %s fails and the cleanup fails too, it says so and logs what a retry needs", async (_label, extra) => {
    const fake = seed({ ...extra, failRemove: true });
    const result = await finish(fake);
    expect(result).toMatchObject({ status: "error", leftover: true });
    expect(fake.objects.has(file)).toBe(true);
    expect(fake.tables.product_images).toHaveLength(0);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("retry abandon"), { productId: PRODUCT, path: file });
  });

  it("keeps the file, and says so, when it cannot tell whether a record uses it", async () => {
    const fake = seed({ failSelect: "product_images" });
    expect(await finish(fake)).toMatchObject({ status: "error", leftover: true });
    expect(fake.objects.has(file)).toBe(true);
  });

  it("the log never carries the alt text or file bytes", async () => {
    const fake = seed({ failInfo: true, failRemove: true });
    await finish(fake, { path: file, alt: "SECRET-ALT" });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("SECRET-ALT");
  });

  it("never removes a file that a record already uses, even when a later step fails", async () => {
    const fake = seed({
      failSelectNth: { table: "product_images", nth: 2 },
      product_images: [{ id: IMG(5), product_id: OTHER_PRODUCT, storage_path: file, display_order: 0 }],
    });
    expect(await finish(fake)).toMatchObject({ status: "error", message: adminMessages.imageAlreadySaved });
    expect(fake.objects.has(file)).toBe(true);
    const mid = seed({
      failSelectNth: { table: "product_images", nth: 3 },
      product_images: [{ id: IMG(5), product_id: OTHER_PRODUCT, storage_path: file, display_order: 0 }],
    });
    expect((await finish(mid)).status).toBe("error");
    expect(mid.objects.has(file)).toBe(true);
  });

  it("a path this app never issued is refused and its file is never touched", async () => {
    const other = `${OTHER_PRODUCT}/${IMG(1)}.png`;
    const fake = seed({ objects: [{ path: other, bytes: PNG }] });
    expect(await finish(fake, { path: other, alt: "" })).toMatchObject({ message: adminMessages.imageForeignPath });
    expect(fake.objects.has(other)).toBe(true);
  });
});

describe("abandon an upload", () => {
  const path = `${PRODUCT}/${IMG(1)}.png`;

  it("removes a file that was uploaded but never saved", async () => {
    const fake = makeFakeDb({ objects: [{ path, bytes: PNG }] });
    expect(await abandonImageUploadRecord(fake.db, PRODUCT, { path })).toMatchObject({ status: "success" });
    expect(fake.objects.size).toBe(0);
  });

  it("succeeds when nothing was uploaded (a cancel before the transfer started)", async () => {
    const fake = makeFakeDb();
    expect((await abandonImageUploadRecord(fake.db, PRODUCT, { path })).status).toBe("success");
  });

  it("never removes a file that has a record", async () => {
    const fake = makeFakeDb({
      objects: [{ path, bytes: PNG }],
      product_images: [{ id: IMG(1), product_id: PRODUCT, storage_path: path }],
    });
    expect(await abandonImageUploadRecord(fake.db, PRODUCT, { path })).toMatchObject({
      status: "success",
      message: adminMessages.imageAlreadySaved,
    });
    expect(fake.objects.has(path)).toBe(true);
  });

  it("only touches a path this app could have issued for this product", async () => {
    const other = `${OTHER_PRODUCT}/${IMG(1)}.png`;
    const fake = makeFakeDb({ objects: [{ path: other, bytes: PNG }] });
    expect((await abandonImageUploadRecord(fake.db, PRODUCT, { path: other })).status).toBe("error");
    expect(fake.objects.has(other)).toBe(true);
  });

  it("reports a failed removal", async () => {
    const fake = makeFakeDb({ objects: [{ path, bytes: PNG }], failRemove: true });
    expect(await abandonImageUploadRecord(fake.db, PRODUCT, { path })).toMatchObject({
      status: "error",
      leftover: true,
      message: imageMessages.leftover,
    });
  });

  it("keeps the file and says so when it cannot check for a record", async () => {
    const fake = makeFakeDb({ objects: [{ path, bytes: PNG }], failSelect: "product_images" });
    expect(await abandonImageUploadRecord(fake.db, PRODUCT, { path })).toMatchObject({ status: "error", leftover: true });
    expect(fake.objects.has(path)).toBe(true);
  });

  it("never removes a file whose record belongs to another product", async () => {
    const fake = makeFakeDb({
      objects: [{ path, bytes: PNG }],
      product_images: [{ id: IMG(7), product_id: OTHER_PRODUCT, storage_path: path }],
    });
    expect((await abandonImageUploadRecord(fake.db, PRODUCT, { path })).status).toBe("success");
    expect(fake.objects.has(path)).toBe(true);
  });
});

describe("manage pictures", () => {
  const paths = [1, 2, 3].map((n) => `${PRODUCT}/${IMG(n)}.jpg`);
  const seed = (extra = {}) =>
    makeFakeDb({
      products: [{ id: PRODUCT }, { id: OTHER_PRODUCT }],
      product_images: [1, 2, 3].map((n, index) => ({
        id: IMG(n),
        product_id: PRODUCT,
        storage_path: paths[index],
        alt_text: `alt ${n}`,
        display_order: index,
      })),
      objects: paths,
      ...extra,
    });
  const order = (fake: ReturnType<typeof seed>) =>
    fake.tables
      .product_images!.filter((row) => row.product_id === PRODUCT)
      .sort((a, b) => (a.display_order as number) - (b.display_order as number))
      .map((row) => row.id);

  it("makes a picture the main one without losing the others", async () => {
    const fake = seed();
    const state = await manageProductImageRecord(fake.db, PRODUCT, form({ intent: "primary", imageId: IMG(3) }));
    expect(state.status).toBe("success");
    expect(order(fake)).toEqual([IMG(3), IMG(1), IMG(2)]);
  });

  it("moves a picture up and down, and stays put at the ends", async () => {
    const fake = seed();
    await manageProductImageRecord(fake.db, PRODUCT, form({ intent: "down", imageId: IMG(1) }));
    expect(order(fake)).toEqual([IMG(2), IMG(1), IMG(3)]);
    await manageProductImageRecord(fake.db, PRODUCT, form({ intent: "up", imageId: IMG(3) }));
    expect(order(fake)).toEqual([IMG(2), IMG(3), IMG(1)]);
    await manageProductImageRecord(fake.db, PRODUCT, form({ intent: "up", imageId: IMG(2) }));
    await manageProductImageRecord(fake.db, PRODUCT, form({ intent: "down", imageId: IMG(1) }));
    expect(order(fake)).toEqual([IMG(2), IMG(3), IMG(1)]);
  });

  describe("deleting a picture", () => {
    const del = (fake: ReturnType<typeof seed>, id = IMG(2), product = PRODUCT) =>
      manageProductImageRecord(fake.db, product, form({ intent: "delete", imageId: id }));
    const removals = (fake: ReturnType<typeof seed>) => fake.calls.filter((call) => call.startsWith("storage.remove"));

    it("deletes a new-style picture: the file first, then the record", async () => {
      const fake = seed();
      expect(await del(fake)).toMatchObject({ status: "success", count: 1 });
      expect(fake.calls.filter((call) => /remove|delete/.test(call))).toEqual(["storage.remove 1", "delete product_images"]);
      expect(fake.objects.has(paths[1]!)).toBe(false);
      expect(order(fake)).toEqual([IMG(1), IMG(3)]);
    });

    it("deletes a legacy picture's file too, not only its record", async () => {
      const legacy = "products/old-receiver.jpg";
      const fake = seed({
        product_images: [{ id: IMG(1), product_id: PRODUCT, storage_path: legacy, alt_text: "a", display_order: 0 }],
        objects: [legacy],
      });
      expect((await del(fake, IMG(1))).status).toBe("success");
      expect(fake.objects.has(legacy)).toBe(false);
      expect(fake.tables.product_images).toHaveLength(0);
    });

    it("keeps a file that another picture still uses, and deletes only this record", async () => {
      const legacy = "products/shared.jpg";
      const fake = seed({
        product_images: [
          { id: IMG(1), product_id: PRODUCT, storage_path: legacy, alt_text: "a", display_order: 0 },
          { id: IMG(2), product_id: OTHER_PRODUCT, storage_path: legacy, alt_text: "b", display_order: 0 },
        ],
        objects: [legacy],
      });
      expect((await del(fake, IMG(1))).status).toBe("success");
      expect(fake.objects.has(legacy)).toBe(true);
      expect(fake.tables.product_images!.map((row) => row.id)).toEqual([IMG(2)]);
    });

    it.each([
      ["another product's folder", `${OTHER_PRODUCT}/${IMG(9)}.jpg`],
      ["a traversal", "products/../x.jpg"],
      ["an absolute path", "/x.jpg"],
      ["a URL", "https://example.com/x.jpg"],
    ])("refuses a record with %s: no file removed, record kept, error logged", async (_label, bad) => {
      const fake = seed({
        product_images: [{ id: IMG(1), product_id: PRODUCT, storage_path: bad, alt_text: "a", display_order: 0 }],
        objects: [bad],
      });
      expect(await del(fake, IMG(1))).toMatchObject({ status: "error", message: adminMessages.imageUnsafePath });
      expect(removals(fake)).toEqual([]);
      expect(fake.tables.product_images).toHaveLength(1);
      expect(fake.objects.has(bad)).toBe(true);
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining("unsafe path"), expect.any(Object));
    });

    it("keeps the record when the file cannot be removed, so deleting can be retried", async () => {
      const fake = seed({ failRemove: true });
      expect(await del(fake)).toMatchObject({ status: "error", message: adminMessages.imageDeleteFailed });
      expect(order(fake)).toHaveLength(3);
      expect(fake.objects.size).toBe(3);
    });

    it("when only the record delete fails, the file is gone and deleting again finishes the job", async () => {
      const fake = seed({ failDelete: "product_images" });
      expect(await del(fake)).toMatchObject({ status: "error", message: adminMessages.imageRowLeftAfterFile });
      expect(fake.objects.has(paths[1]!)).toBe(false);
      expect(order(fake)).toHaveLength(3);

      const retry = seed();
      retry.objects.keys().forEach((key) => key === paths[1] && retry.objects.put(key, PNG)); // file already gone: nothing to remove
      expect((await del(retry)).status).toBe("success");
    });

    it("retries the record delete once: a one-off failure still completes the delete", async () => {
      const fake = seed({ failDelete: "product_images", failDeleteTimes: 1 });
      expect(await del(fake)).toMatchObject({ status: "success", message: adminMessages.imageDeleted });
      expect(fake.objects.has(paths[1]!)).toBe(false);
      expect(order(fake)).toHaveLength(2);
    });

    it("file gone but record delete keeps failing: not a success, an explicit message, a safe log", async () => {
      const fake = seed({ failDelete: "product_images" });
      const result = await del(fake);
      expect(result).toMatchObject({ status: "error", message: adminMessages.imageRowLeftAfterFile });
      expect(result.count).toBe(0);
      expect(fake.objects.has(paths[1]!)).toBe(false);
      expect(order(fake)).toHaveLength(3);
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining("row kept"), {
        productId: PRODUCT,
        imageId: IMG(2),
        path: paths[1],
      });
    });

    it("a shared legacy file stays, and a failed record delete is the plain failure", async () => {
      const shared = "products/shared.jpg";
      const fake = seed({
        failDelete: "product_images",
        product_images: [
          { id: IMG(1), product_id: PRODUCT, storage_path: shared, alt_text: "a", display_order: 0 },
          { id: IMG(2), product_id: OTHER_PRODUCT, storage_path: shared, alt_text: "b", display_order: 0 },
        ],
        objects: [shared],
      });
      expect(await del(fake, IMG(1))).toMatchObject({ status: "error", message: adminMessages.imageDeleteFailed });
      expect(fake.objects.has(shared)).toBe(true);
    });

    it("cannot touch another product's picture", async () => {
      const fake = seed();
      expect(await del(fake, IMG(1), OTHER_PRODUCT)).toMatchObject({ status: "error", message: adminMessages.imageNotFound });
      expect(fake.objects.size).toBe(3);
      expect(fake.tables.product_images).toHaveLength(3);
    });
  });

  it("updates the description, and refuses an empty or over-long one", async () => {
    const fake = seed();
    expect((await manageProductImageRecord(fake.db, PRODUCT, form({ intent: "alt", imageId: IMG(1), alt: " new " }))).status).toBe("success");
    expect(fake.tables.product_images![0]!.alt_text).toBe("new");
    expect(await manageProductImageRecord(fake.db, PRODUCT, form({ intent: "alt", imageId: IMG(1), alt: " " }))).toMatchObject({
      message: imageMessages.altRequired,
    });
    expect(
      await manageProductImageRecord(fake.db, PRODUCT, form({ intent: "alt", imageId: IMG(1), alt: "x".repeat(301) })),
    ).toMatchObject({ message: imageMessages.altTooLong });
  });

  it("refuses an unknown action or a malformed id", async () => {
    const fake = seed();
    for (const values of [
      { intent: "explode", imageId: IMG(1) } as Record<string, string>,
      { intent: "delete", imageId: "nope" },
      { imageId: IMG(1) } as Record<string, string>,
    ]) {
      expect((await manageProductImageRecord(fake.db, PRODUCT, form(values))).status).toBe("error");
    }
    expect(fake.calls).toEqual([]);
  });
});
