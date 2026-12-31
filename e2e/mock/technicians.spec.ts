import { expect, type Page, test } from "@playwright/test";

import { installHcaptchaStub, solveCaptcha } from "../support/hcaptcha";
import { mock, PASSWORD, seed, users } from "../support/mock";

// The technicians directory and its administration against the local mock of Supabase
// (never a real project). The mock enforces the same constraints as the schema and
// shows visitors published, active rows only; the real policies are tested in pgTAP.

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
  await page.waitForURL(/\/(admin|account|technician)(\?|$)/);
}

const published = (name: string, slug: string, extra: Record<string, unknown> = {}) =>
  mock.addTechnician({ name, slug, is_published: true, ...extra });

test.describe("public directory", () => {
  test("shows the empty state, with no technicians in the page, when there are none", async ({ page }) => {
    await page.goto("/technicians");
    await expect(page.getByRole("heading", { name: "الفنيين", level: 1 })).toBeVisible();
    await expect(page.getByText("لسه ما ضفناش فنيين هنا")).toBeVisible();
    await expect(page.getByRole("link", { name: /^اتصال/ })).toHaveCount(0);
  });

  test("lists published, active technicians only, in display order", async ({ page }) => {
    await published("فني ثانٍ", "second", { sort_order: 2 });
    await published("فني أول", "first", { sort_order: 1 });
    await mock.addTechnician({ name: "فني مسودة", slug: "draft-tech", is_published: false });
    await published("فني معطّل", "inactive-tech", { is_active: false });

    await page.goto("/technicians");
    // The list streams in after the loading skeleton, so wait for it before reading.
    await expect(page.getByRole("heading", { name: "فني أول", level: 2 })).toBeVisible();
    const names = await page.locator("main li h2").allTextContents();
    expect(names.map((name) => name.trim())).toEqual(["فني أول", "فني ثانٍ"]);
    await expect(page.getByText("فني مسودة")).toHaveCount(0);
    await expect(page.getByText("فني معطّل")).toHaveCount(0);
    // And not in the HTML either.
    const html = await (await page.request.get("/technicians")).text();
    expect(html).not.toContain("فني مسودة");
    expect(html).not.toContain("draft-tech");
  });

  test("a card links to the details page by slug, with working call and WhatsApp links", async ({ page }) => {
    await published("أحمد علي", "ahmed-ali", {
      phone: "01148054555",
      whatsapp: "01012345678",
      description: "فني استقبال",
      specialties: ["استقبال القنوات", "صيانة الدش"],
      service_areas: ["القاهرة", "الجيزة"],
    });
    await page.goto("/technicians");
    const card = page.locator("li", { hasText: "أحمد علي" });
    await expect(card.getByText("استقبال القنوات")).toBeVisible();
    await expect(card.getByText("الجيزة")).toBeVisible();
    await expect(card.locator('a[href="tel:+201148054555"]')).toBeVisible();
    await expect(card.locator('a[href^="https://wa.me/201012345678"]')).toBeVisible();

    await card.getByRole("link", { name: /التفاصيل/ }).click();
    await expect(page).toHaveURL(/\/technicians\/ahmed-ali$/);
    await expect(page.getByRole("heading", { name: "أحمد علي", level: 1 })).toBeVisible();
    await expect(page.locator('main a[href="tel:+201148054555"]').first()).toBeVisible();
    await expect(page.locator('main a[href^="https://wa.me/201012345678"]').first()).toBeVisible();
  });

  test("no WhatsApp button when the technician has no WhatsApp number", async ({ page }) => {
    await published("بدون واتساب", "no-wa", { whatsapp: null });
    await page.goto("/technicians/no-wa");
    await expect(page.locator('main a[href^="tel:"]').first()).toBeVisible();
    // The shop's own WhatsApp links live in the header/footer; the card has none.
    await expect(page.locator('main a[href*="wa.me"]')).toHaveCount(0);
  });

  test("a draft, a deactivated and a missing technician are all 404 by slug", async ({ request }) => {
    await mock.addTechnician({ name: "مسودة", slug: "hidden-draft", is_published: false });
    await published("معطّل", "hidden-inactive", { is_active: false });
    for (const slug of ["hidden-draft", "hidden-inactive", "no-such-technician", "Bad_Slug"]) {
      const response = await request.get(`/technicians/${slug}`);
      expect(response.status(), slug).toBe(404);
      expect(await response.text()).not.toContain("01012345678");
    }
  });

  test("is linked from the main navigation", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("banner").getByRole("link", { name: "الفنيين" }).first()).toBeVisible();
  });
});

test.describe("admin access", () => {
  test("visitors are redirected to login from every technician admin page", async ({ request }) => {
    const { id } = await mock.addTechnician({ name: "س", slug: "s" });
    for (const path of ["/admin/technicians", "/admin/technicians/new", `/admin/technicians/${id}`]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(307);
      expect(response.headers().location, path).toMatch(/^\/login/);
      expect(await response.text()).not.toContain("إضافة فني");
    }
  });

  test("a customer and a staff member cannot open them or see draft data", async ({ page }) => {
    const { id } = await mock.addTechnician({ name: "سري", slug: "secret", phone: "01099990000" });
    for (const email of [users.customer, users.staff]) {
      await signIn(page, email);
      for (const path of ["/admin/technicians", "/admin/technicians/new", `/admin/technicians/${id}`]) {
        await page.goto(path);
        await expect(page, `${email} ${path}`).not.toHaveURL(/\/admin\/technicians/);
        await expect(page.getByText("سري", { exact: true })).toHaveCount(0);
      }
      await page.context().clearCookies();
    }
    expect((await mock.catalog()).writes.technicians).toBe(0);
  });

  test("a deactivated admin is refused as well", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("البريد الإلكتروني").fill(users.inactive);
    await page.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
    await solveCaptcha(page);
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "موقوف" })).toBeVisible();
    for (const path of ["/admin/technicians", "/admin/technicians/new"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
    expect((await mock.catalog()).writes.technicians).toBe(0);
  });
});

test.describe("administration", () => {
  test("lists everything, including drafts, with clear statuses", async ({ page }) => {
    await published("منشور ومفعّل", "pub");
    await mock.addTechnician({ name: "مسودة", slug: "dr" });
    await published("منشور ومعطّل", "off", { is_active: false });
    await signIn(page, users.admin);
    await page.goto("/admin/technicians");
    await expect(page.getByText("عدد الفنيين: ٣").or(page.getByText("عدد الفنيين: 3"))).toBeVisible();
    const badge = (row: ReturnType<Page["locator"]>, text: string) =>
      row.locator('[data-slot="badge"]', { hasText: new RegExp(`^${text}$`) });
    const draft = page.locator("li", { hasText: "مسودة" });
    await expect(badge(draft, "مخفي")).toBeVisible();
    await expect(draft.getByText("غير ظاهر للزوار")).toBeVisible();
    const off = page.locator("li", { hasText: "منشور ومعطّل" });
    await expect(badge(off, "معطّل")).toBeVisible();
    await expect(off.getByText("غير ظاهر للزوار")).toBeVisible();
    await expect(page.locator("li", { hasText: "منشور ومفعّل" }).getByText("غير ظاهر للزوار")).toHaveCount(0);
  });

  test("shows an empty state with an add button", async ({ page }) => {
    await signIn(page, users.admin);
    await page.goto("/admin/technicians");
    await expect(page.getByText("لم تُضف فنيين بعد")).toBeVisible();
    await expect(page.getByRole("link", { name: "إضافة أول فني" })).toBeVisible();
  });

  test("adds a technician hidden, then publishes it and visitors see it", async ({ page, browser }) => {
    await signIn(page, users.admin);
    await page.goto("/admin/technicians/new");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("اسم الفني").fill("خالد حسن");
    await page.getByLabel("رقم التليفون").fill("+20 114 805 4555");
    await page.getByLabel("رقم واتساب").fill("٠١٠١٢٣٤٥٦٧٨");
    await page.getByLabel("التخصصات").fill("استقبال القنوات\nتركيب الدش");
    await page.getByLabel("مناطق الخدمة").fill("القاهرة، الجيزة");
    await page.getByLabel("نبذة").fill("خبرة عشر سنوات");
    await page.getByLabel("الظهور في الموقع").selectOption("draft");
    await page.getByRole("button", { name: "إضافة الفني" }).click();

    await expect(page).toHaveURL(/\/admin\/technicians\/[0-9a-f-]{36}\?created=1&link=none$/);
    await expect(page.getByText("تمت إضافة الفني من غير حساب.")).toBeVisible();
    const stored = (await mock.catalog()).technicians[0]!;
    expect(stored).toMatchObject({
      name: "خالد حسن",
      phone: "01148054555",
      whatsapp: "01012345678",
      specialties: ["استقبال القنوات", "تركيب الدش"],
      service_areas: ["القاهرة", "الجيزة"],
      is_published: false,
      is_active: true,
      sort_order: 0,
    });
    expect(stored.slug).toMatch(/^technician(-[0-9a-f]{4})?$/);

    // A visitor does not see the draft.
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`http://localhost:3100/technicians/${stored.slug}`);
    await expect(visitor.getByText("خالد حسن")).toHaveCount(0);

    await page.getByLabel("حالة النشر").selectOption("published");
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByText("تم حفظ التغييرات.")).toBeVisible();

    await visitor.goto("http://localhost:3100/technicians");
    await expect(visitor.getByRole("heading", { name: "خالد حسن" })).toBeVisible();
    await expect(visitor.locator('main a[href="tel:+201148054555"]').first()).toBeVisible();
    await visitor.context().close();
  });

  test("editing keeps the stored values, and deactivating hides it from visitors at once", async ({ page, request }) => {
    const { id } = await published("فني قديم", "old-tech", { specialties: ["أ", "ب"], service_areas: ["ج"], sort_order: 5 });
    await signIn(page, users.admin);
    await page.goto(`/admin/technicians/${id}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByLabel("اسم الفني")).toHaveValue("فني قديم");
    await expect(page.getByLabel("التخصصات")).toHaveValue("أ\nب");
    await expect(page.getByLabel("حالة النشر")).toHaveValue("published");
    await expect(page.getByLabel("ترتيب العرض")).toHaveValue("5");

    expect((await request.get("/technicians/old-tech")).status()).toBe(200);
    await page.getByLabel("اسم الفني").fill("فني معدّل");
    await page.getByLabel("التفعيل").selectOption("inactive");
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByText("تم حفظ التغييرات.")).toBeVisible();

    expect((await mock.catalog()).technicians[0]).toMatchObject({ name: "فني معدّل", is_active: false, slug: "old-tech" });
    expect((await request.get("/technicians/old-tech")).status()).toBe(404);
  });

  test("shows field errors, keeps what was typed, and writes nothing", async ({ page }) => {
    await signIn(page, users.admin);
    await page.goto("/admin/technicians/new");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("رقم التليفون").fill("12345");
    await page.getByLabel("نبذة").fill("نص مكتوب");
    await page.getByRole("button", { name: "إضافة الفني" }).click();
    await expect(page.getByText("اكتب اسم الفني.")).toBeVisible();
    await expect(page.getByText("اكتب رقم موبايل مصريًا صحيحًا")).toBeVisible();
    await expect(page.getByText("اكتب تخصصًا واحدًا على الأقل.")).toBeVisible();
    await expect(page.getByText("اكتب منطقة خدمة واحدة على الأقل.")).toBeVisible();
    await expect(page.getByLabel("رقم التليفون")).toHaveValue("12345");
    await expect(page.getByLabel("نبذة")).toHaveValue("نص مكتوب");
    expect((await mock.catalog()).technicians).toHaveLength(0);
  });

  test("generates a free slug on create and refuses a duplicate slug on edit", async ({ page }) => {
    await mock.addTechnician({ name: "موجود", slug: "technician" });
    const other = await mock.addTechnician({ name: "تاني", slug: "taken" });
    await signIn(page, users.admin);
    await page.goto("/admin/technicians/new");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("اسم الفني").fill("جديد");
    await page.getByLabel("رقم التليفون").fill("01012345678");
    await page.getByLabel("التخصصات").fill("أ");
    await page.getByLabel("مناطق الخدمة").fill("ب");
    await page.getByRole("button", { name: "إضافة الفني" }).click();
    await expect(page).toHaveURL(/\/admin\/technicians\/[0-9a-f-]{36}\?created=1&link=none$/);
    const created = (await mock.catalog()).technicians.find((row) => row.name === "جديد")!;
    expect(created.slug).toMatch(/^technician-[0-9a-f]{4}$/);
    expect(created.is_published).toBe(true);

    await page.goto(`/admin/technicians/${other.id}`);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("رابط الصفحة").fill("technician");
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByText("هذا الرابط مستخدم لفني آخر.")).toBeVisible();
  });

  test("the manager adds a technician with a pending email, then one linked at once", async ({ page }) => {
    await signIn(page, users.admin);
    await page.goto("/admin/technicians/new");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("اسم الفني").fill("فني منتظر");
    await page.getByLabel("رقم التليفون").fill("01012345678");
    await page.getByLabel("إيميل الفني").fill("waiting@e2e.test");
    await page.getByLabel("التخصصات").fill("تركيب الدش");
    await page.getByLabel("مناطق الخدمة").fill("القاهرة");
    await page.getByRole("button", { name: "إضافة الفني" }).click();
    await expect(page).toHaveURL(/created=1&link=pending$/);
    await expect(page.getByText(/ربط معلّق/)).toBeVisible();
    expect((await mock.catalog()).technicians[0]).toMatchObject({
      pending_email: "waiting@e2e.test",
      profile_id: null,
    });

    await page.goto("/admin/technicians/new");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("اسم الفني").fill("فني مربوط");
    await page.getByLabel("رقم التليفون").fill("01012345679");
    await page.getByLabel("إيميل الفني").fill(users.customer);
    await page.getByLabel("التخصصات").fill("صيانة");
    await page.getByLabel("مناطق الخدمة").fill("الجيزة");
    await page.getByRole("button", { name: "إضافة الفني" }).click();
    await expect(page).toHaveURL(/created=1&link=linked$/);
    await expect(page.getByText("تمت إضافة الفني وربط حسابه")).toBeVisible();
    const accounts = await mock.accounts();
    expect(accounts.find((account) => account.email === users.customer)).toMatchObject({
      role: "technician",
    });

    await page.goto("/admin/technicians");
    const waiting = page.locator("li", { hasText: "فني منتظر" });
    await expect(waiting.getByText("في انتظار تسجيل الفني", { exact: true })).toBeVisible();
    const linked = page.locator("li", { hasText: "فني مربوط" });
    await expect(linked.getByText("مربوط بحساب", { exact: true })).toBeVisible();
  });

  test("the list hides and deletes published and draft technicians, after confirming", async ({ page }) => {
    const draft = await mock.addTechnician({ name: "للحذف", slug: "to-delete" });
    const live = await published("منشور", "live");
    await signIn(page, users.admin);

    // Hide the published technician from the list; cancelling changes nothing.
    await page.goto("/admin/technicians");
    await page.getByRole("button", { name: "إخفاء فني «منشور» من العرض" }).click();
    await expect(page.getByRole("dialog")).toContainText("منشور");
    await page.getByRole("button", { name: "إلغاء" }).click();
    expect((await mock.catalog()).technicians.find((row) => row.id === live.id)).toMatchObject({
      is_published: true,
    });

    await page.getByRole("button", { name: "إخفاء فني «منشور» من العرض" }).click();
    await page.getByRole("button", { name: "إخفاء من العرض", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/technicians\?hidden=1$/);
    await expect(page.getByText("تم إخفاء الفني من العرض")).toBeVisible();
    expect((await mock.catalog()).technicians.find((row) => row.id === live.id)).toMatchObject({
      is_published: false,
      is_active: true,
    });

    // Delete the draft from the list through the confirmation dialog.
    await page.getByRole("button", { name: "حذف فني «للحذف»" }).click();
    await expect(page.getByRole("dialog")).toContainText("للحذف");
    await page.getByRole("button", { name: "احذف نهائيًا" }).click();
    await expect(page).toHaveURL(/\/admin\/technicians\?deleted=1$/);
    await expect(page.getByText("تم حذف الفني نهائيًا.")).toBeVisible();
    expect((await mock.catalog()).technicians.map((row) => row.slug)).toEqual(["live"]);
    expect(draft.id).not.toBe(live.id);
  });

  test("a failed save says so and is not reported as saved", async ({ page }) => {
    const { id } = await mock.addTechnician({ name: "س", slug: "s" });
    await signIn(page, users.admin);
    await page.goto(`/admin/technicians/${id}`);
    await page.waitForLoadState("networkidle");
    await mock.failStorage("technician-write");
    await page.getByLabel("اسم الفني").fill("جديد");
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByText("تعذر إتمام العملية.")).toBeVisible();
    await expect(page.getByText("تم حفظ التغييرات.")).toHaveCount(0);
    await mock.failStorage(null);
  });

  test("the browser cannot write directly as a visitor: the mock refuses and counts it", async ({ request }) => {
    const response = await request.post(`http://127.0.0.1:54399/rest/v1/technicians`, {
      data: { name: "x", slug: "x", phone: "01012345678", specialties: ["a"], service_areas: ["b"] },
      headers: { apikey: "sb_publishable_e2e_mock_key", "content-type": "application/json" },
    });
    expect(response.status()).toBe(403);
    expect((await mock.catalog()).technicians).toHaveLength(0);
  });
});

test.describe("owner controls on the public directory", () => {
  test("the owner manages technicians from their public cards and stays on the page", async ({ page }) => {
    const live = await published("فني ظاهر", "live-card");
    await mock.addTechnician({ name: "فني مخفي", slug: "hidden-card", is_published: false });
    await signIn(page, users.owner);

    await page.goto("/technicians");
    await expect(page.getByText(/وضع الإدارة/)).toBeVisible();
    await expect(page.getByRole("link", { name: "إضافة فني" })).toHaveAttribute(
      "href",
      "/admin/technicians/new?from=technicians",
    );
    // Hidden records show for the owner, labelled, with a show control.
    const hiddenCard = page.locator("li", { hasText: "فني مخفي" });
    await expect(hiddenCard.getByText("مخفي من العرض")).toBeVisible();
    await expect(hiddenCard.getByRole("button", { name: "إظهار فني «فني مخفي» في العرض" })).toBeVisible();
    await expect(hiddenCard.getByRole("link", { name: /شوف التفاصيل/ })).toHaveCount(0);
    // Edit goes straight to the technician form, marked to return here.
    await expect(page.getByRole("link", { name: "تعديل فني «فني ظاهر»" })).toHaveAttribute(
      "href",
      `/admin/technicians/${live.id}?from=technicians`,
    );

    // Hide from the card: lands back on the public page, card now labelled.
    await page.getByRole("button", { name: "إخفاء فني «فني ظاهر» من العرض" }).click();
    await page.getByRole("button", { name: "إخفاء من العرض", exact: true }).click();
    await expect(page).toHaveURL(/\/technicians\?hidden=1$/);
    await expect(page.getByText(/تم إخفاء الفني من العرض/)).toBeVisible();
    const liveCard = page.locator("li", { hasText: "فني ظاهر" });
    await expect(liveCard.getByText("مخفي من العرض")).toBeVisible();

    // Show it again from the same card.
    await liveCard.getByRole("button", { name: "إظهار فني «فني ظاهر» في العرض" }).click();
    await page.getByRole("button", { name: "إظهار", exact: true }).click();
    await expect(page).toHaveURL(/\/technicians\?shown=1$/);
    expect((await mock.catalog()).technicians.find((row) => row.id === live.id)).toMatchObject({
      is_published: true,
    });

    // Delete from the card, still on the public page.
    await page
      .locator("li", { hasText: "فني مخفي" })
      .getByRole("button", { name: "حذف فني «فني مخفي»" })
      .click();
    await page.getByRole("button", { name: "احذف نهائيًا" }).click();
    await expect(page).toHaveURL(/\/technicians\?deleted=1$/);
    await expect(page.getByText("تم حذف الفني نهائيًا.")).toBeVisible();
    expect((await mock.catalog()).technicians.map((row) => row.slug)).toEqual(["live-card"]);
  });

  test("a customer and a technician see no management controls on the directory", async ({ page }) => {
    await published("فني ظاهر", "live-card");
    await mock.addTechnician({ name: "فني مخفي", slug: "hidden-card", is_published: false });
    await mock.addUser({ email: "tech@e2e.test", role: "technician" });

    for (const email of [users.customer, "tech@e2e.test"]) {
      await signIn(page, email);
      await page.goto("/technicians");
      await expect(page.getByRole("heading", { name: "فني ظاهر", level: 2 })).toBeVisible();
      await expect(page.getByText("فني مخفي")).toHaveCount(0);
      await expect(page.getByText(/وضع الإدارة/)).toHaveCount(0);
      await expect(page.getByRole("link", { name: "إضافة فني" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: /تعديل فني/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /إخفاء فني|حذف فني/ })).toHaveCount(0);
      await page.context().clearCookies();
    }
  });
});
