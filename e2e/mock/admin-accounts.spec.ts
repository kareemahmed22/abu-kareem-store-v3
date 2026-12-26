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
  await page.getByLabel("كلمة المرور").fill(PASSWORD);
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

test("granting an unknown email explains the dashboard step", async ({ page }) => {
  await signIn(page, users.owner);
  await page.goto("/admin/accounts");
  await page.getByLabel("البريد الإلكتروني للحساب").fill("ghost@e2e.test");
  await page.getByRole("button", { name: "منح صلاحيات مدير المحل" }).click();
  await expect(page.getByText(/لا يوجد حساب مؤكد بهذا البريد/)).toBeVisible();
});

test("the owner links a technician account, who lands on /technician and edits only their record", async ({
  page,
}) => {
  const record = await mock.addTechnician({ name: "أحمد الفني", slug: "ahmed-tech" });
  await signIn(page, users.owner);
  await page.goto("/admin/accounts");

  await page.getByLabel("البريد الإلكتروني لحساب الفني").fill(users.customer);
  await page.getByLabel("سجل الفني").selectOption({ label: "أحمد الفني" });
  await page.getByRole("button", { name: "منح دور فني وربط السجل" }).click();
  await expect(page.getByText("تم منح الحساب دور فني وربط السجل.")).toBeVisible();
  await expect(page.getByText("فني مربوط بسجل")).toBeVisible();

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
  await page.getByLabel("كلمة المرور").fill(PASSWORD);
  await solveCaptcha(page);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await expect(page).toHaveURL(/\/technician$/);
  await expect(page.getByRole("heading", { name: "صفحة الفني" })).toBeVisible();
  await expect(page.getByLabel("اسمك")).toHaveValue("أحمد الفني");

  await page.getByLabel("اسمك").fill("أحمد الفني الجديد");
  await page.getByRole("button", { name: "حفظ بياناتي" }).click();
  await expect(page.getByText("تم حفظ بياناتك.")).toBeVisible();

  const after = await mock.catalog();
  expect(after.technicians.find((t) => t.id === record.id)).toMatchObject({
    name: "أحمد الفني الجديد",
    phone: "01012345678",
    is_published: false,
  });

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/account\?error=forbidden/);
});
