import { expect, type Page, test } from "@playwright/test";

import { installHcaptchaStub, solveCaptcha } from "../support/hcaptcha";
import { mock, PASSWORD, seed, users } from "../support/mock";

// Owner account management against the local mock of Supabase.

test.beforeEach(async ({ page }) => {
  await installHcaptchaStub(page);
  await seed();
  await mock.config({ alg: "ES256", ttl: 3600, captchaRequired: true });
});

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
  await solveCaptcha(page);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test("visitors and admins cannot open the accounts page", async ({ page, request }) => {
  const response = await request.get("/admin/accounts", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toContain("/login");
  expect(await response.text()).not.toContain("الحسابات والصلاحيات");

  await signIn(page, users.admin);
  await expect(page.getByRole("link", { name: "الحسابات والصلاحيات" })).toHaveCount(0);
  await page.goto("/admin/accounts");
  await expect(page).toHaveURL(/\/account\?error=forbidden/);
});

test("the owner sees every account and grants admin by email", async ({ page }) => {
  await signIn(page, users.owner);
  await expect(page.getByText("مالك المحل", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "الحسابات والصلاحيات" }).click();
  await expect(page).toHaveURL(/\/admin\/accounts$/);
  await expect(page.getByRole("heading", { name: "الحسابات والصلاحيات" })).toBeVisible();
  await expect(page.getByText(users.customer).first()).toBeVisible();
  await expect(page.getByText("حساب المالك لا يُعدَّل من هنا")).toBeVisible();

  await page.getByLabel("البريد الإلكتروني للحساب").fill(users.customer);
  await page.getByRole("button", { name: "منح صلاحيات مدير المحل" }).click();
  await expect(page.getByText("تم منح الحساب صلاحيات مدير المحل.")).toBeVisible();

  const accounts = await mock.accounts();
  expect(accounts.find((account) => account.email === users.customer)).toMatchObject({
    role: "admin",
    is_active: true,
  });
});

test("the owner deactivates and revokes an admin, who then loses access", async ({ page }) => {
  await signIn(page, users.owner);
  await page.goto("/admin/accounts");

  const adminCard = page.locator("li", { hasText: users.admin });
  await adminCard.getByLabel("الصلاحية").selectOption("customer");
  await adminCard.getByLabel("حالة الحساب").selectOption("false");
  await adminCard.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("تم حفظ صلاحيات الحساب.")).toBeVisible();

  const accounts = await mock.accounts();
  expect(accounts.find((account) => account.email === users.admin)).toMatchObject({
    role: "customer",
    is_active: false,
  });
  // The owner row is untouched.
  expect(accounts.find((account) => account.email === users.owner)).toMatchObject({
    role: "owner",
    is_active: true,
  });
});

test("granting an unknown email explains the registration step", async ({ page }) => {
  await signIn(page, users.owner);
  await page.goto("/admin/accounts");
  await page.getByLabel("البريد الإلكتروني للحساب").fill("ghost@e2e.test");
  await page.getByRole("button", { name: "منح صلاحيات مدير المحل" }).click();
  await expect(page.getByText(/مفيش حساب مسجل ومؤكد بالإيميل ده/)).toBeVisible();
});

test("the owner links a technician, who proposes bio and phone and the owner approves from the bell", async ({
  page,
}) => {
  const record = await mock.addTechnician({ name: "أحمد الفني", slug: "ahmed-tech" });
  await signIn(page, users.owner);
  await page.goto("/admin/accounts");

  await page.getByLabel("البريد الإلكتروني لحساب الفني").fill(users.customer);
  await page.getByLabel("سجل الفني").selectOption({ label: "أحمد الفني" });
  await page.getByRole("button", { name: "منح دور فني وربط السجل" }).click();
  await expect(page.getByText("تم منح الحساب دور فني وربطه بسجل الفني.")).toBeVisible();
  await expect(page.getByText("فني مربوط بسجل", { exact: true })).toBeVisible();

  const accounts = await mock.accounts();
  const customer = accounts.find((account) => account.email === users.customer);
  expect(customer).toMatchObject({ role: "technician", is_active: true });
  const catalog = await mock.catalog();
  expect(catalog.technicians.find((t) => t.id === record.id)).toMatchObject({
    profile_id: customer?.id,
  });

  await page.goto("/account");
  await page.getByRole("button", { name: "تسجيل الخروج" }).click();
  await expect(page.getByText("تم تسجيل الخروج.")).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(users.customer);
  await page.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
  await solveCaptcha(page);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await expect(page).toHaveURL(/\/technician$/);
  await expect(page.getByRole("heading", { name: "صفحة الفني" })).toBeVisible();
  // Name, specialties and areas are shop-managed: no inputs for them here.
  await expect(page.getByLabel("اسمك")).toHaveCount(0);
  await expect(page.getByLabel("رقم تليفونك")).toHaveValue("01012345678");

  await page.getByLabel("نبذة عنك").fill("نبذة جديدة من الفني");
  await page.getByLabel("رقم تليفونك").fill("01112345678");
  await page.getByRole("button", { name: "إرسال التعديل للموافقة" }).click();
  await expect(page.getByText(/اتبعت طلب التعديل لمالك المحل/)).toBeVisible();

  // Nothing is published yet: the record is untouched, the request waits.
  const proposed = await mock.catalog();
  expect(proposed.technicians.find((t) => t.id === record.id)).toMatchObject({
    name: "أحمد الفني",
    description: null,
    phone: "01012345678",
    is_published: false,
  });
  expect(proposed.changeRequests).toHaveLength(1);
  expect(proposed.changeRequests[0]).toMatchObject({
    status: "pending",
    new_description: "نبذة جديدة من الفني",
    new_phone: "01112345678",
  });

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/account\?error=forbidden/);

  // The owner approves from the notification bell in the header, from any
  // page (here: products, not the homepage).
  await page.goto("/account");
  await page.getByRole("button", { name: "تسجيل الخروج" }).click();
  await expect(page.getByText("تم تسجيل الخروج.")).toBeVisible();
  await signIn(page, users.owner);
  await page.goto("/products");
  const bell = page.getByRole("button", { name: /إشعارات المالك/ });
  await expect(bell).toBeVisible();
  await expect(bell).toContainText("١");
  await bell.click();
  await expect(page.getByRole("dialog")).toContainText("أحمد الفني");
  await expect(page.getByRole("dialog")).toContainText("نبذة جديدة من الفني");
  await page.getByRole("button", { name: "موافقة ونشر" }).click();
  await expect(page.getByText(/تمت الموافقة/)).toBeVisible();

  const after = await mock.catalog();
  expect(after.technicians.find((t) => t.id === record.id)).toMatchObject({
    name: "أحمد الفني",
    description: "نبذة جديدة من الفني",
    phone: "01112345678",
  });
  expect(after.changeRequests[0]).toMatchObject({ status: "approved" });
});
