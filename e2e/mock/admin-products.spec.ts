import { expect, type Page, test } from "@playwright/test";

import { installHcaptchaStub, solveCaptcha } from "../support/hcaptcha";
import { mock, PASSWORD, seed, users } from "../support/mock";

// Product management against the local mock of Supabase (never a real project).
// The mock enforces the same constraints as the schema (unique slug, price >= 0,
// existing category, folder-scoped Storage paths); the real policies are tested in pgTAP.

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const png = (name = "photo.png") => ({ name, mimeType: "image/png", buffer: PNG_1X1 });

test.beforeEach(async ({ page }) => {
  await installHcaptchaStub(page);
  await seed();
  await mock.config({ captchaRequired: true });
});

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
  await solveCaptcha(page);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  // Wait for the session cookie: navigating away mid-login would lose it.
  await page.waitForURL(/\/(admin|account)(\?|$)/);
}

async function addProduct(
  page: Page,
  fields: {
    name: string;
    slug?: string;
    price?: string;
    status?: "draft" | "published";
    availability?: "in_stock" | "out_of_stock" | "on_request";
  },
) {
  await page.goto("/admin/products/new");
  await page.getByLabel("اسم المنتج").fill(fields.name);
  if (fields.slug !== undefined) await page.getByLabel("رابط المنتج").fill(fields.slug);
  await page.getByLabel("القسم").selectOption({ index: 1 });
  if (fields.price !== undefined) await page.getByLabel("السعر بالجنيه").fill(fields.price);
  if (fields.status) await page.getByLabel("حالة النشر").selectOption(fields.status);
  if (fields.availability) await page.getByLabel("حالة التوفر").selectOption(fields.availability);
  await page.getByRole("button", { name: "إضافة المنتج" }).click();
}

test.describe("access", () => {
  test("visitors are sent to the login page from every product-management page", async ({ request }) => {
    const { id } = await mock.addProduct({ slug: "x", name: "X", category_id: "00000000-0000-4000-8000-00000000c001" });
    for (const path of ["/admin/products", "/admin/products/new", `/admin/products/${id}`]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(307);
      expect(response.headers().location, path).toMatch(/^\/login/);
      expect(await response.text()).not.toContain("إضافة منتج");
    }
  });

  for (const [label, email] of [
    ["customer", users.customer],
    ["staff", users.staff],
  ] as const) {
    test(`a ${label} cannot open or change anything`, async ({ page, context }) => {
      const { id } = await mock.addProduct({ slug: "x", name: "X", category_id: "00000000-0000-4000-8000-00000000c001" });
      await signIn(page, email);
      for (const path of ["/admin/products", "/admin/products/new", `/admin/products/${id}`]) {
        const response = await context.request.get(path, { maxRedirects: 0 });
        expect(response.status(), path).toBe(307);
        expect(response.headers().location, path).toMatch(/^\/(account\?error=forbidden|login)/);
        expect(await response.text()).not.toContain("إضافة المنتج");
      }
      const before = await mock.catalog();
      const forged = await context.request.post("/admin/products/new", {
        headers: { "next-action": "0".repeat(42), "content-type": "text/plain;charset=UTF-8" },
        data: "[]",
        maxRedirects: 0,
      });
      expect(await forged.text()).not.toContain("إضافة المنتج");
      expect(await mock.catalog()).toEqual(before);
    });
  }
});

test("an admin deactivated mid-session loses access at once, and writes nothing", async ({ page, context }) => {
  await signIn(page, users.admin);
  await addProduct(page, { name: "Before", status: "draft" });
  await expect(page).toHaveURL(/created=1/);
  const before = await mock.catalog();

  await mock.setProfile(users.admin, { is_active: false });
  const response = await context.request.get("/admin/products", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(await response.text()).not.toContain("إضافة المنتج");

  await page.getByLabel("اسم المنتج").fill("After");
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(page.getByText("Before")).toHaveCount(0).catch(() => {});
  const after = await mock.catalog();
  expect(after.products).toEqual(before.products);
  expect(after.writes.products).toBe(before.writes.products);
});

test.describe("managing products", () => {
  test("starts empty, and the admin home links to the product list", async ({ page }) => {
    await signIn(page, users.admin);
    await page.getByRole("link", { name: "إدارة المنتجات" }).click();
    await expect(page).toHaveURL(/\/admin\/products$/);
    await expect(page.getByText("ابدأ بإضافة أول منتج")).toBeVisible();
  });

  test("a new product without a price keeps NULL, stays hidden as a draft, then shows «اسأل عن السعر» once published", async ({
    page,
  }) => {
    await signIn(page, users.admin);
    await addProduct(page, { name: "HD Receiver", price: "" });
    await expect(page).toHaveURL(/\/admin\/products\/[0-9a-f-]{36}\?created=1$/);

    let { products } = await mock.catalog();
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ slug: "hd-receiver", price: null, is_published: false });

    // A draft is invisible to the public storefront.
    expect((await page.request.get("/products/hd-receiver")).status()).toBe(404);

    await page.getByLabel("حالة النشر").selectOption("published");
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByText("تم حفظ التغييرات.")).toBeVisible();

    ({ products } = await mock.catalog());
    expect(products[0]).toMatchObject({ price: null, is_published: true });

    await page.goto("/products/hd-receiver");
    await expect(page.getByText("اسأل عن السعر").first()).toBeVisible();
  });

  test("zero is stored as zero and a price is stored in piasters", async ({ page }) => {
    await signIn(page, users.admin);
    await addProduct(page, { name: "Free item", price: "0" });
    await expect(page).toHaveURL(/created=1/);
    await addProduct(page, { name: "Paid item", price: "1250.50" });
    await expect(page).toHaveURL(/created=1/);
    const { products } = await mock.catalog();
    expect(products.map((product) => [product.slug, product.price])).toEqual([
      ["free-item", 0],
      ["paid-item", 125050],
    ]);
  });

  test("a missing name or a taken slug is refused with a clear message and writes nothing", async ({ page }) => {
    await signIn(page, users.admin);
    await addProduct(page, { name: "  " });
    await expect(page.getByText("اكتب اسم المنتج.").first()).toBeVisible();
    expect((await mock.catalog()).products).toHaveLength(0);

    await addProduct(page, { name: "One", slug: "same-slug" });
    await expect(page).toHaveURL(/created=1/);
    await addProduct(page, { name: "Two", slug: "same-slug" });
    await expect(page.getByText("هذا الرابط مستخدم لمنتج آخر.").first()).toBeVisible();
    expect((await mock.catalog()).products).toHaveLength(1);
  });

  test("the list searches by name and filters by publication", async ({ page }) => {
    await mock.addProduct({ slug: "alpha", name: "Alpha Receiver", category_id: "00000000-0000-4000-8000-00000000c001", is_published: true });
    await mock.addProduct({ slug: "beta", name: "Beta Remote", category_id: "00000000-0000-4000-8000-00000000c002", is_published: false });
    await signIn(page, users.admin);

    await page.goto("/admin/products");
    await expect(page.getByText("Alpha Receiver")).toBeVisible();
    await expect(page.getByText("Beta Remote")).toBeVisible();

    await page.goto("/admin/products?q=beta");
    await expect(page.getByText("Beta Remote")).toBeVisible();
    await expect(page.getByText("Alpha Receiver")).toHaveCount(0);

    await page.goto("/admin/products?status=published");
    await expect(page.getByText("Alpha Receiver")).toBeVisible();
    await expect(page.getByText("Beta Remote")).toHaveCount(0);
  });

  test("published and draft products are deleted from the list, only after confirming in the dialog", async ({ page }) => {
    await mock.addProduct({ slug: "live", name: "Live", category_id: "00000000-0000-4000-8000-00000000c001", is_published: true });
    const draft = await mock.addProduct({ slug: "draft", name: "Draft", category_id: "00000000-0000-4000-8000-00000000c001" });
    await signIn(page, users.admin);

    // Every row carries a delete button; the dialog names the product and
    // cancelling it deletes nothing.
    await page.goto("/admin/products");
    await page.getByRole("button", { name: "حذف منتج «Live»" }).click();
    await expect(page.getByRole("dialog")).toContainText("Live");
    await expect(page.getByRole("dialog")).toContainText("بصوره نهائيًا");
    await page.getByRole("button", { name: "إلغاء" }).click();
    expect((await mock.catalog()).products).toHaveLength(2);

    // Confirming deletes the published product and lands back on the list
    // with the success message.
    await page.getByRole("button", { name: "حذف منتج «Live»" }).click();
    await page.getByRole("button", { name: "احذف نهائيًا" }).click();
    await expect(page).toHaveURL(/\/admin\/products\?deleted=1$/);
    await expect(page.getByText("تم حذف المنتج نهائيًا.")).toBeVisible();
    expect((await mock.catalog()).products.map((product) => product.slug)).toEqual(["draft"]);

    // The same dialog on the edit page deletes the draft.
    await page.goto(`/admin/products/${draft.id}`);
    await page.getByRole("button", { name: "حذف منتج «Draft»" }).click();
    await page.getByRole("button", { name: "احذف نهائيًا" }).click();
    await expect(page).toHaveURL(/\/admin\/products\?deleted=1$/);
    expect((await mock.catalog()).products).toHaveLength(0);
  });
});

test.describe("product availability", () => {
  const CATEGORY = "00000000-0000-4000-8000-00000000c001";
  const labels = { in_stock: "متوفر", out_of_stock: "غير متوفر", on_request: "متوفر عند الطلب" } as const;

  test("a new product starts as «متوفر عند الطلب» and is saved that way", async ({ page }) => {
    await signIn(page, users.admin);
    await page.goto("/admin/products/new");
    await expect(page.getByLabel("حالة التوفر")).toHaveValue("on_request");
    await expect(page.getByLabel("حالة التوفر").locator("option")).toHaveText([
      labels.in_stock,
      labels.out_of_stock,
      labels.on_request,
    ]);
    await page.getByLabel("اسم المنتج").fill("Default status");
    await page.getByLabel("القسم").selectOption({ index: 1 });
    await page.getByRole("button", { name: "إضافة المنتج" }).click();
    await expect(page).toHaveURL(/created=1/);
    expect((await mock.catalog()).products[0]).toMatchObject({ availability_status: "on_request", is_published: false });
  });

  test("each state is saved from the form and shown on the storefront card and the product page", async ({ page }) => {
    await signIn(page, users.admin);
    for (const availability of ["in_stock", "out_of_stock", "on_request"] as const) {
      await addProduct(page, { name: `Item ${availability}`, slug: `item-${availability.replaceAll("_", "-")}`, price: "1250", status: "published", availability });
      await expect(page).toHaveURL(/created=1/);
    }
    const { products } = await mock.catalog();
    expect(products.map((p) => [p.slug, p.availability_status, p.is_published])).toEqual([
      ["item-in-stock", "in_stock", true],
      ["item-out-of-stock", "out_of_stock", true],
      ["item-on-request", "on_request", true],
    ]);

    await page.goto("/admin/products");
    for (const availability of ["in_stock", "out_of_stock", "on_request"] as const) {
        await expect(page.getByRole("heading", { name: `Item ${availability}` }).locator("xpath=ancestor::*[contains(@class,'flex')][2]")).toContainText(labels[availability]);
    }

    await page.goto("/products");
    for (const availability of ["in_stock", "out_of_stock", "on_request"] as const) {
      const card = page.locator("article, li, div").filter({ hasText: `Item ${availability}` }).filter({ has: page.getByRole("link", { name: /عرض التفاصيل/ }) }).last();
      await expect(card).toContainText(labels[availability]);
    }

    await page.goto("/products/item-out-of-stock");
    await expect(page.getByText("غير متوفر", { exact: true })).toBeVisible(); // visible, not hidden
    await expect(page.getByRole("link", { name: "اسأل عن موعد التوفر" })).toBeVisible();
    await expect(page.getByRole("link", { name: /اطلب على واتساب/ })).toHaveCount(0);

    for (const availability of ["in_stock", "on_request"] as const) {
      await page.goto(`/products/item-${availability.replaceAll("_", "-")}`);
      await expect(page.getByText(labels[availability], { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: /اطلب على واتساب/ })).toBeVisible();
    }
  });

  test("editing shows the stored state, changes only the state, and keeps price, publication and pictures", async ({ page }) => {
    const { id } = await mock.addProduct({
      slug: "old-receiver", name: "Old Receiver", category_id: CATEGORY, description: "Full HD",
      price: 125000, availability_status: "in_stock", is_published: true,
    });
    await mock.addImage({ product_id: id, storage_path: "products/old-1.png", alt_text: "قديمة", display_order: 0 });
    await signIn(page, users.admin);
    await page.goto(`/admin/products/${id}`);
    // The stored value is shown, not reset to the default.
    await expect(page.getByLabel("حالة التوفر")).toHaveValue("in_stock");

    await page.getByLabel("حالة التوفر").selectOption("out_of_stock");
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByText("تم حفظ التغييرات.")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("حالة التوفر")).toHaveValue("out_of_stock");

    const { products, images } = await mock.catalog();
    expect(products[0]).toMatchObject({
      availability_status: "out_of_stock", is_published: true, price: 125000, description: "Full HD", slug: "old-receiver",
    });
    expect(images).toHaveLength(1);

    await page.goto("/products/old-receiver");
    await expect(page.getByText("غير متوفر", { exact: true })).toBeVisible();
    await expect(page.getByText("Old Receiver").first()).toBeVisible(); // still listed
  });

  test("a draft stays hidden from visitors whatever its availability", async ({ page, request }) => {
    for (const availability of ["in_stock", "out_of_stock", "on_request"]) {
      await mock.addProduct({ slug: `draft-${availability.replaceAll("_", "-")}`, name: `Draft ${availability}`, category_id: CATEGORY, availability_status: availability, is_published: false });
    }
    await mock.addProduct({ slug: "live-one", name: "Live One", category_id: CATEGORY, availability_status: "in_stock", is_published: true });
    for (const availability of ["in_stock", "out_of_stock", "on_request"]) {
      expect((await request.get(`/products/draft-${availability.replaceAll("_", "-")}`)).status()).toBe(404);
    }
    await page.goto("/products");
    await expect(page.getByRole("heading", { name: "Live One" })).toBeVisible();
    await expect(page.getByText(/Draft (in_stock|out_of_stock|on_request)/)).toHaveCount(0);
  });

  test("an empty price still says «اسأل عن السعر» next to any state, and stays NULL", async ({ page }) => {
    await mock.addProduct({ slug: "no-price", name: "No Price", category_id: CATEGORY, price: null, availability_status: "out_of_stock", is_published: true });
    await page.goto("/products/no-price");
    await expect(page.getByText("اسأل عن السعر").first()).toBeVisible();
    await expect(page.getByText("غير متوفر", { exact: true })).toBeVisible();
    expect((await mock.catalog()).products[0]).toMatchObject({ price: null });
  });

  test("a value outside the three states is refused and nothing is written", async ({ page }) => {
    const { id } = await mock.addProduct({ slug: "keep", name: "Keep", category_id: CATEGORY, availability_status: "in_stock", is_published: true });
    await signIn(page, users.admin);
    await page.goto(`/admin/products/${id}`);
    await page.waitForLoadState("networkidle"); // hydrated: React would otherwise rebuild the select
    await page.getByLabel("حالة التوفر").evaluate((select: HTMLSelectElement) => {
      const option = document.createElement("option");
      option.value = "sold";
      option.textContent = "sold";
      select.append(option);
      select.value = "sold";
    });
    const before = (await mock.catalog()).writes.products;
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByText("اختر حالة التوفر.")).toBeVisible();
    const after = await mock.catalog();
    expect(after.writes.products).toBe(before);
    expect(after.products[0]).toMatchObject({ availability_status: "in_stock" });
  });

  test("a customer cannot change the availability of a product", async ({ page, context }) => {
    const { id } = await mock.addProduct({ slug: "locked", name: "Locked", category_id: CATEGORY, availability_status: "in_stock", is_published: true });
    await signIn(page, users.customer);
    const response = await context.request.get(`/admin/products/${id}`, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    const before = await mock.catalog();
    const forged = await context.request.post(`/admin/products/${id}`, {
      headers: { "next-action": "0".repeat(42), "content-type": "text/plain;charset=UTF-8" },
      data: "[]",
      maxRedirects: 0,
    });
    expect(forged.status()).not.toBe(200);
    expect((await mock.catalog()).products).toEqual(before.products);
    expect(before.products[0]).toMatchObject({ availability_status: "in_stock" });
  });
});

test.describe("product pictures", () => {
  const MIB = 1024 * 1024;
  const pngOfSize = (size: number) => Buffer.concat([PNG_1X1, Buffer.alloc(size - PNG_1X1.length)]);
  const APP = "http://localhost:3100";
  const MOCK = "http://127.0.0.1:54399";

  async function openImages(page: Page, name: string) {
    await signIn(page, users.admin);
    await addProduct(page, { name, status: "draft" });
    await expect(page).toHaveURL(/created=1/);
    return page.url().match(/products\/([0-9a-f-]{36})/)![1]!;
  }

  /** Records what the browser sends to the app, and to Storage. */
  function watchTraffic(page: Page) {
    const seen = { appPostBytes: 0, storagePuts: [] as Array<{ url: string; bytes: number }> };
    page.on("request", (request) => {
      if (request.url().startsWith(APP) && request.method() === "POST") {
        seen.appPostBytes = Math.max(seen.appPostBytes, request.postDataBuffer()?.length ?? 0);
      }
      if (request.url().startsWith(`${MOCK}/storage/v1/object/upload/sign/`) && request.method() === "PUT") {
        seen.storagePuts.push({ url: request.url(), bytes: request.postDataBuffer()?.length ?? 0 });
      }
    });
    return seen;
  }

  async function upload(page: Page, file: { name: string; mimeType: string; buffer: Buffer }, alt = "") {
    await page.getByLabel(/صورة جديدة/).setInputFiles(file);
    if (alt) await page.locator("#image-alt").fill(alt);
    await page.getByRole("button", { name: "رفع الصورة" }).click();
  }

  test("an uploaded picture goes straight to Storage, is stored in the product's folder, linked to it, and shown", async ({ page }) => {
    const id = await openImages(page, "Receiver");
    const traffic = watchTraffic(page);
    await upload(page, png(), "واجهة الرسيفر");
    await expect(page.getByText("تم رفع الصورة.")).toBeVisible();

    const { images, objects, writes } = await mock.catalog();
    expect(writes.uploads).toBe(1);
    expect(objects).toHaveLength(1);
    expect(objects[0]).toMatch(new RegExp(`^${id}/[0-9a-f-]{36}\\.png$`));
    expect(images).toEqual([
      expect.objectContaining({ product_id: id, storage_path: objects[0], alt_text: "واجهة الرسيفر", display_order: 0 }),
    ]);
    // The picture's bytes went to Storage, never to the app (and so never through a Netlify Function).
    expect(traffic.storagePuts).toHaveLength(1);
    expect(traffic.storagePuts[0]!.bytes).toBeGreaterThan(PNG_1X1.length);
    expect(traffic.appPostBytes).toBeLessThan(2_000);

    const thumb = page.getByRole("img", { name: "واجهة الرسيفر" });
    await expect(thumb).toBeVisible();
    await expect.poll(() => thumb.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  });

  test("a picture of exactly 5 MiB is accepted, and still does not pass through the app", async ({ page }) => {
    await openImages(page, "Receiver");
    const traffic = watchTraffic(page);
    await upload(page, { name: "five.png", mimeType: "image/png", buffer: pngOfSize(5 * MIB) });
    await expect(page.getByText("تم رفع الصورة.")).toBeVisible({ timeout: 30_000 });
    expect((await mock.catalog()).objects).toHaveLength(1);
    expect(traffic.storagePuts[0]!.bytes).toBeGreaterThanOrEqual(5 * MIB);
    expect(traffic.appPostBytes).toBeLessThan(2_000); // far below Netlify's 6 MB request limit
  });

  test("a picture over 5 MiB is refused in the page, and by Storage even if the page is bypassed", async ({ page }) => {
    await openImages(page, "Receiver");
    await page.getByLabel(/صورة جديدة/).setInputFiles({ name: "big.png", mimeType: "image/png", buffer: pngOfSize(5 * MIB + 1) });
    await expect(page.getByText("حجم الصورة أكبر من 5 ميجابايت.").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "رفع الصورة" })).toBeDisabled();
    expect((await mock.catalog()).writes.tickets).toBe(0);

    // Bypass: a small file is chosen, then the request body is swapped for an oversized one.
    await page.route(`${MOCK}/storage/v1/object/upload/sign/**`, async (route) => {
      const boundary = /boundary=(.+)$/.exec(route.request().headers()["content-type"] ?? "")?.[1];
      const body = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name=""; filename="x.png"\r\nContent-Type: image/png\r\n\r\n`),
        pngOfSize(5 * MIB + 1),
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      await route.continue({ postData: body });
    });
    await upload(page, png());
    await expect(page.getByText("تعذر رفع الملف").first()).toBeVisible();
    const { images, objects } = await mock.catalog();
    expect(objects).toHaveLength(0);
    expect(images).toHaveLength(0);
  });

  test("a file that claims to be a PNG but is not is removed after upload, and nothing is saved", async ({ page }) => {
    await openImages(page, "Receiver");
    await upload(page, { name: "evil.png", mimeType: "image/png", buffer: Buffer.from("<script>alert(1)</script>") });
    await expect(page.getByText("نوع الملف غير مسموح.").first()).toBeVisible();
    const { images, objects, writes } = await mock.catalog();
    expect(writes.uploads).toBe(1); // Storage took it (it only sees the claimed type)...
    expect(objects).toHaveLength(0); // ...and the server removed it after reading the real bytes.
    expect(images).toHaveLength(0);
  });

  test("cancelling stops the transfer and leaves no file and no record", async ({ page }) => {
    await openImages(page, "Receiver");
    await mock.config({ uploadDelayMs: 4_000 });
    await upload(page, png());
    await page.getByRole("button", { name: "إلغاء الرفع" }).click();
    await expect(page.getByText("أُلغي الرفع. لم يُحفظ شيء.")).toBeVisible();
    await page.waitForTimeout(4_500); // longer than the mock's delay: a cancelled upload must not land late
    const { images, objects } = await mock.catalog();
    expect(objects).toHaveLength(0);
    expect(images).toHaveLength(0);
    await expect(page.getByRole("button", { name: "رفع الصورة" })).toBeEnabled();
  });

  test("no file is left behind when approving the picture fails", async ({ page }) => {
    await openImages(page, "Receiver");
    await mock.failStorage("image-row");
    await upload(page, png());
    await expect(page.getByText("تعذر حفظ بيانات الصورة").first()).toBeVisible();
    const { images, objects, writes } = await mock.catalog();
    expect(writes.uploads).toBe(1); // it was uploaded...
    expect(writes.removals).toBe(1); // ...and cleaned up
    expect(objects).toHaveLength(0);
    expect(images).toHaveLength(0);
  });

  test("when approving fails and the cleanup fails too, the admin is told the file may remain", async ({ page }) => {
    await openImages(page, "Receiver");
    await mock.failStorage("image-row,remove");
    await upload(page, png());
    await expect(page.getByText("تعذر حفظ بيانات الصورة").first()).toBeVisible();
    await expect(page.getByText("تعذر حذف الملف المرفوع تلقائيًا").first()).toBeVisible();
    const { images, objects } = await mock.catalog();
    expect(images).toHaveLength(0); // no record was created without a good file
    expect(objects).toHaveLength(1); // the file is still there, and the admin knows
  });

  test("a failed upload leaves no record and no file", async ({ page }) => {
    await openImages(page, "Receiver");
    await mock.failStorage("upload");
    await upload(page, png());
    await expect(page.getByText("تعذر رفع الملف").first()).toBeVisible();
    const { images, objects } = await mock.catalog();
    expect(images).toHaveLength(0);
    expect(objects).toHaveLength(0);
  });

  test("a failure to issue the upload permission is explained, and nothing is created", async ({ page }) => {
    await openImages(page, "Receiver");
    await mock.failStorage("sign");
    await upload(page, png());
    await expect(page.getByText("تعذر رفع الصورة. لم يُحفظ شيء").first()).toBeVisible();
    expect((await mock.catalog()).objects).toHaveLength(0);
  });

  test("an admin deactivated between the permission and the approval saves nothing, and the leftover file goes with the product", async ({ page }) => {
    const id = await openImages(page, "Receiver");
    await page.route(`${MOCK}/storage/v1/object/upload/sign/**`, async (route) => {
      const response = await route.fetch(); // the upload itself completes...
      await mock.setProfile(users.admin, { is_active: false }); // ...then the account is switched off
      await route.fulfill({ response });
    });
    await upload(page, png());
    await expect(page).toHaveURL(/\/(account\?error=forbidden|login)/);

    let { images, objects } = await mock.catalog();
    expect(images).toHaveLength(0); // the approval was refused: no record
    expect(objects).toHaveLength(1); // a deactivated admin cannot remove it, so it waits in the product's folder

    // Re-activated, the same admin deletes the draft product, which also clears that folder.
    await mock.setProfile(users.admin, { is_active: true });
    await page.unroute(`${MOCK}/storage/v1/object/upload/sign/**`);
    await page.goto(`/admin/products/${id}`);
    await page.getByRole("button", { name: /حذف منتج/ }).click();
    await page.getByRole("button", { name: "احذف نهائيًا" }).click();
    await expect(page).toHaveURL(/deleted=1/);
    ({ images, objects } = await mock.catalog());
    expect(images).toHaveLength(0);
    expect(objects).toHaveLength(0);
  });

  test("an upload permission works once, only for its own path, and cannot overwrite or be reused", async ({ page }) => {
    await openImages(page, "Receiver");
    const traffic = watchTraffic(page);
    await upload(page, png());
    await expect(page.getByText("تم رفع الصورة.")).toBeVisible();
    const issued = traffic.storagePuts[0]!.url;
    const before = (await mock.catalog()).objects;
    const headers = { apikey: "sb_publishable_e2e_mock_key" };
    const attempt = (url: string, bytes = PNG_1X1) =>
      page.request.put(url, { headers, multipart: { file: { name: "x.png", mimeType: "image/png", buffer: bytes } } });

    // Same permission again: the file exists, so nothing is overwritten.
    expect((await attempt(issued, pngOfSize(2_000))).status()).toBe(409);
    // The same token aimed at another path (or another product's folder) is not valid.
    const other = issued.replace(/object\/upload\/sign\/product-images\/[^?]+/, `object/upload/sign/product-images/${id0()}/${id0()}.png`);
    expect((await attempt(other)).status()).toBe(401);
    // No token at all.
    expect((await attempt(issued.split("?")[0]!)).status()).toBe(401);

    expect((await mock.catalog()).objects).toEqual(before);
    function id0() {
      return "00000000-0000-4000-8000-000000000999";
    }
  });

  test("the main picture can be changed, and deleting removes the file then the record", async ({ page }) => {
    await openImages(page, "Receiver");
    for (const [index, alt] of ["أولى", "ثانية"].entries()) {
      await upload(page, png(`${alt}.png`), alt);
      // The success banner from the first upload is still on screen, so wait on the data itself.
      await expect.poll(async () => (await mock.catalog()).images.length).toBe(index + 1);
      await expect(page.getByRole("button", { name: "رفع الصورة" })).toBeEnabled();
    }
    await expect(page.getByRole("button", { name: "تقديم الصورة" })).toHaveCount(2);
    let { images } = await mock.catalog();
    expect(images.map((image) => [image.alt_text, image.display_order])).toEqual([["أولى", 0], ["ثانية", 1]]);

    await page.getByRole("button", { name: "تقديم الصورة" }).nth(1).click();
    await expect(page.getByText("تم تحديث الصور.")).toBeVisible();
    ({ images } = await mock.catalog());
    expect(images.map((image) => [image.alt_text, image.display_order]).sort((a, b) => Number(a[1]) - Number(b[1]))).toEqual([
      ["ثانية", 0],
      ["أولى", 1],
    ]);

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: /حذف/ }).first().click();
    await expect(page.getByText("تم حذف الصورة.")).toBeVisible();
    const after = await mock.catalog();
    expect(after.images).toHaveLength(1);
    expect(after.objects).toHaveLength(1);
  });

  test("older pictures (paths from Phase 04A) are removed from Storage too, one by one and with their product", async ({ page }) => {
    const { id } = await mock.addProduct({ slug: "legacy", name: "Legacy", category_id: "00000000-0000-4000-8000-00000000c001" });
    await mock.addImage({ product_id: id, storage_path: "products/old-1.png", alt_text: "قديمة 1", display_order: 0 });
    await mock.addImage({ product_id: id, storage_path: "products/old-2.png", alt_text: "قديمة 2", display_order: 1 });
    await mock.addImage({ product_id: id, storage_path: `${id}/aaaaaaaa-0000-4000-8000-000000000001.png`, alt_text: "جديدة", display_order: 2 });
    await signIn(page, users.admin);
    await page.goto(`/admin/products/${id}`);

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: /حذف/ }).first().click(); // the first picture has a legacy path
    await expect(page.getByText("تم حذف الصورة.")).toBeVisible();
    let { images, objects } = await mock.catalog();
    expect(images).toHaveLength(2);
    expect(objects).not.toContain("products/old-1.png");
    expect(objects).toContain("products/old-2.png");

    await page.getByRole("button", { name: /حذف منتج/ }).click();
    await page.getByRole("button", { name: "احذف نهائيًا" }).click();
    await expect(page).toHaveURL(/deleted=1/);
    ({ images, objects } = await mock.catalog());
    expect(images).toHaveLength(0);
    expect(objects).toHaveLength(0); // legacy and new files alike
  });

  test("a record with an unsafe path is never deleted silently", async ({ page }) => {
    const { id } = await mock.addProduct({ slug: "odd", name: "Odd", category_id: "00000000-0000-4000-8000-00000000c001" });
    await mock.addImage({ product_id: id, storage_path: "products/../secret.png", alt_text: "غريبة", store: false });
    await signIn(page, users.admin);
    await page.goto(`/admin/products/${id}`);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: /حذف/ }).first().click();
    await expect(page.getByText("مسار ملف هذه الصورة غير آمن").first()).toBeVisible();
    expect((await mock.catalog()).images).toHaveLength(1);
  });

  test("the public sees pictures of published products only", async ({ page, browser, baseURL }) => {
    await openImages(page, "Receiver");
    await upload(page, png(), "صورة عامة");
    await expect(page.getByText("تم رفع الصورة.")).toBeVisible();

    const visitor = await (await browser.newContext({ baseURL })).newPage();
    // Draft: the product page and its picture are not available.
    expect((await visitor.request.get("/products/receiver")).status()).toBe(404);
    expect(await (await visitor.request.get("/products")).text()).not.toContain("صورة عامة");

    await page.getByLabel("حالة النشر").selectOption("published");
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByText("تم حفظ التغييرات.")).toBeVisible();

    await visitor.goto(`/products/receiver`);
    const picture = visitor.getByRole("img", { name: "صورة عامة" });
    await expect(picture).toBeVisible();
    await expect.poll(() => picture.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    await visitor.context().close();
  });
});
