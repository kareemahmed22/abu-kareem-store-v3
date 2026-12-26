import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  service: {
    createProductRecord: vi.fn(),
    updateProductRecord: vi.fn(),
    deleteProductRecord: vi.fn(),
    requestImageUploadRecord: vi.fn(),
    finalizeImageUploadRecord: vi.fn(),
    abandonImageUploadRecord: vi.fn(),
    manageProductImageRecord: vi.fn(),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/auth/session", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => {
    mocks.redirect(...args);
    throw new Error("NEXT_REDIRECT");
  },
}));
vi.mock("@/features/admin-products/service", () => mocks.service);

import {
  abandonImageUpload,
  createProduct,
  deleteProduct,
  finalizeImageUpload,
  requestImageUpload,
  updateProduct,
  updateProductImages,
} from "@/features/admin-products/actions";
import { initialFormState, initialImageState } from "@/features/admin-products/types";

const DB = { marker: "db" };
const ID = "00000000-0000-4000-8000-0000000000d1";
const data = (values: Record<string, string> = {}) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
};

const calls = {
  create: () => createProduct(initialFormState, data()),
  update: () => updateProduct(ID, initialFormState, data()),
  remove: () => deleteProduct(ID, initialFormState, data({ confirm: "yes" })),
  images: () => updateProductImages(ID, initialImageState, data({ intent: "delete" })),
  requestUpload: () => requestImageUpload(ID, { mime: "image/png", size: 10 }),
  finalizeUpload: () => finalizeImageUpload(ID, { path: "p", alt: "" }, 0),
  abandonUpload: () => abandonImageUpload(ID, { path: "p" }),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue(undefined);
  mocks.createClient.mockResolvedValue(DB);
});

describe.each(Object.entries(calls))("action %s", (_name, run) => {
  it("stops at the server-side permission check and never reaches the database", async () => {
    mocks.requirePermission.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(run()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.requirePermission).toHaveBeenCalledWith("catalog:manage", "/admin");
    expect(mocks.createClient).not.toHaveBeenCalled();
    for (const fn of Object.values(mocks.service)) expect(fn).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("createProduct", () => {
  it("returns validation errors without redirecting or revalidating", async () => {
    const state = { status: "error", fieldErrors: { name: "x" } };
    mocks.service.createProductRecord.mockResolvedValue({ ok: false, state });
    await expect(createProduct(initialFormState, data())).resolves.toBe(state);
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("revalidates the catalog and goes to the new product", async () => {
    mocks.service.createProductRecord.mockResolvedValue({ ok: true, id: ID });
    await expect(createProduct(initialFormState, data())).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.service.createProductRecord).toHaveBeenCalledWith(DB, expect.any(FormData));
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/products");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
    expect(mocks.redirect).toHaveBeenCalledWith(`/admin/products/${ID}?created=1`);
  });
});

describe("updateProduct", () => {
  it("revalidates only on success", async () => {
    mocks.service.updateProductRecord.mockResolvedValueOnce({ status: "error" });
    await updateProduct(ID, initialFormState, data());
    expect(mocks.revalidatePath).not.toHaveBeenCalled();

    mocks.service.updateProductRecord.mockResolvedValueOnce({ status: "success" });
    await updateProduct(ID, initialFormState, data());
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/admin/products/${ID}`);
  });
});

describe("deleteProduct", () => {
  it("passes the confirmation through and does not redirect when the service refuses", async () => {
    mocks.service.deleteProductRecord.mockResolvedValue({ status: "error" });
    await deleteProduct(ID, initialFormState, data());
    expect(mocks.service.deleteProductRecord).toHaveBeenCalledWith(DB, ID, false);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("redirects to the list after a confirmed delete", async () => {
    mocks.service.deleteProductRecord.mockResolvedValue({ status: "success" });
    await expect(remove()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.service.deleteProductRecord).toHaveBeenCalledWith(DB, ID, true);
    expect(mocks.redirect).toHaveBeenCalledWith("/admin/products?deleted=1");
  });
  const remove = () => deleteProduct(ID, initialFormState, data({ confirm: "yes" }));
});

describe("updateProductImages", () => {
  it("only edits existing pictures, with the running count, and revalidates on success only", async () => {
    mocks.service.manageProductImageRecord.mockResolvedValueOnce({ status: "error", count: 2 });
    await updateProductImages(ID, { ...initialImageState, count: 2 }, data({ intent: "delete" }));
    expect(mocks.service.manageProductImageRecord).toHaveBeenCalledWith(DB, ID, expect.any(FormData), 2);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();

    mocks.service.manageProductImageRecord.mockResolvedValueOnce({ status: "success", count: 3 });
    await updateProductImages(ID, { ...initialImageState, count: 2 }, data({ intent: "alt" }));
    expect(mocks.revalidatePath).toHaveBeenCalledTimes(3);
  });
});

describe("the three upload steps", () => {
  it("hand the untrusted input to the service as it is, after the admin check", async () => {
    const ticket = { ok: true, path: "x", token: "t" };
    mocks.service.requestImageUploadRecord.mockResolvedValue(ticket);
    const input = { mime: "image/png", size: 10, path: "../evil" };
    expect(await requestImageUpload(ID, input)).toBe(ticket);
    expect(mocks.service.requestImageUploadRecord).toHaveBeenCalledWith(DB, ID, input);
    expect(mocks.revalidatePath).not.toHaveBeenCalled(); // issuing a ticket changes nothing visible
  });

  it("finalize revalidates only when the picture was saved", async () => {
    mocks.service.finalizeImageUploadRecord.mockResolvedValueOnce({ status: "error", count: 0 });
    await finalizeImageUpload(ID, { path: "p", alt: "" });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();

    mocks.service.finalizeImageUploadRecord.mockResolvedValueOnce({ status: "success", count: 1 });
    await finalizeImageUpload(ID, { path: "p", alt: "a" }, 0);
    expect(mocks.service.finalizeImageUploadRecord).toHaveBeenLastCalledWith(DB, ID, { path: "p", alt: "a" }, 0);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/admin/products/${ID}`);
  });

  it("abandon passes the path through", async () => {
    mocks.service.abandonImageUploadRecord.mockResolvedValue({ status: "success", count: 0 });
    await abandonImageUpload(ID, { path: "p" });
    expect(mocks.service.abandonImageUploadRecord).toHaveBeenCalledWith(DB, ID, { path: "p" });
  });
});
