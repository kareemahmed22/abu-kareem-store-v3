import { expect, test } from "@playwright/test";

// These tests use the real Supabase project behind the site at E2E_BASE_URL.
// They only sign in with the owner account you provide; they create, change and
// delete nothing. The password is typed into the form and never logged.

const email = process.env.E2E_ADMIN_EMAIL;
const password = process.env.E2E_ADMIN_PASSWORD;

// /login shows a real hCaptcha that a program cannot (and must not) solve. The tests
// that sign in therefore only run when E2E_CAPTCHA_MANUAL=1 and the browser is
// headed: a person ticks the checkbox, the test continues from there.
const manualCaptcha = process.env.E2E_CAPTCHA_MANUAL === "1";
const CAPTCHA_SKIP_REASON =
  "hCaptcha is enforced on /login. Run headed with E2E_CAPTCHA_MANUAL=1 and tick the checkbox yourself.";
const TICK_TIMEOUT = 180_000;

test.beforeAll(({}, testInfo) => {
  const base = new URL(String(testInfo.project.use.baseURL));
  const local = ["localhost", "127.0.0.1"].includes(base.hostname);
  if (!local && base.protocol !== "https:") {
    throw new Error("Refusing to send credentials over plain HTTP to a remote site.");
  }
});

test.describe("without credentials", () => {
  test("a visitor is sent from /admin to the login page", async ({ request }) => {
    const response = await request.get("/admin", { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toContain("/login");
  });

  test("a wrong password gets the Arabic error and no session", async ({ page, context }) => {
    test.skip(!manualCaptcha, CAPTCHA_SKIP_REASON);
    test.setTimeout(TICK_TIMEOUT + 30_000);
    await page.goto("/login");
    // An address that cannot exist, so the real owner account is never hammered.
    await page.getByLabel("البريد الإلكتروني").fill("e2e-nobody@example.com");
    await page.getByLabel("كلمة المرور").fill("not-the-password");
    // The button opens once the person has ticked the hCaptcha checkbox.
    await expect(page.getByRole("button", { name: "تسجيل الدخول" })).toBeEnabled({ timeout: TICK_TIMEOUT });
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "البريد الإلكتروني أو كلمة المرور غير صحيحة." }),
    ).toBeVisible();
    expect((await context.cookies()).filter((c) => c.name.startsWith("sb-"))).toEqual([]);
  });
});

test.describe("owner account", () => {
  test.skip(
    !email || !password,
    "Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD (shell or .env.e2e.local) to run these.",
  );
  test.skip(!manualCaptcha, CAPTCHA_SKIP_REASON);

  test("signs in, stays signed in, and signs out", async ({ page, context, baseURL }) => {
    test.setTimeout(TICK_TIMEOUT + 60_000);
    await page.goto("/login");
    await page.getByLabel("البريد الإلكتروني").fill(email as string);
    await page.getByLabel("كلمة المرور").fill(password as string);
    // The button opens once the person has ticked the hCaptcha checkbox.
    await expect(page.getByRole("button", { name: "تسجيل الدخول" })).toBeEnabled({ timeout: TICK_TIMEOUT });
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();

    // Signed in as an admin, who goes to /admin.
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByText("مدير المحل", { exact: true })).toBeVisible();
    await expect(page.getByText(email as string)).toBeVisible();

    // Session cookies cannot be read by scripts; nothing sensitive in web storage.
    const cookies = (await context.cookies()).filter((c) => c.name.startsWith("sb-"));
    expect(cookies.length).toBeGreaterThan(0);
    for (const cookie of cookies) {
      expect(cookie.httpOnly, cookie.name).toBe(true);
      expect(cookie.sameSite, cookie.name).toBe("Lax");
      if (baseURL?.startsWith("https:")) expect(cookie.secure, cookie.name).toBe(true);
    }
    expect(await page.evaluate(() => document.cookie)).not.toContain("sb-");
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("access_token");

    // The session survives a reload and a visit to another protected page.
    await page.reload();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/account");
    await expect(page.getByText("مدير المحل", { exact: true })).toBeVisible();

    // Visiting the login page while signed in goes straight back.
    await page.goto("/login");
    await expect(page).toHaveURL(/\/admin$/);

    // Signing out closes both areas.
    await page.getByRole("button", { name: "تسجيل الخروج" }).click();
    await expect(page).toHaveURL(/\/login\?reason=signed-out$/);
    expect((await context.cookies()).filter((c) => c.name.startsWith("sb-"))).toEqual([]);
    const after = await context.request.get("/admin", { maxRedirects: 0 });
    expect(after.status()).toBe(307);
  });
});
