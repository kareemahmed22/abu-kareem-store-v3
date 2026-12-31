import { expect, type Page, test } from "@playwright/test";

import {
  captchaResets,
  expireCaptcha,
  failCaptcha,
  installHcaptchaStub,
  REJECTED_CAPTCHA_TOKEN,
  solveCaptcha,
  VALID_CAPTCHA_TOKEN,
} from "../support/hcaptcha";
import { mock, PASSWORD, SESSION_COOKIE, seed, setSessionCookie, users } from "../support/mock";

// Every test here talks to the local mock of Supabase, never to a real project.

// Tests share one mock, so they run in order on a single worker (see the config).

const ADMIN_ONLY_TEXT = ["متاحة لمالك المحل ومديره فقط", "إدارة المنتجات"];
// Refresh happens when less than 90 s are left; 100 s lets us wait it out in 11 s.
const NEAR_EXPIRY_TTL = 100;
const WAIT_UNTIL_NEAR_EXPIRY = 11_000;

test.beforeEach(async ({ page }) => {
  // The real hCaptcha cannot run offline; its API is replaced by a stub.
  await installHcaptchaStub(page);
  await seed();
  await mock.config({
    alg: "ES256",
    ttl: 3600,
    ttlOnce: undefined,
    profileError: false,
    rejectRefresh: false,
    captchaRequired: true, // like production: Supabase rejects sign-ins without a token
  });
});

async function signIn(
  page: Page,
  email: string,
  options: { next?: string; password?: string; captchaToken?: string } = {},
) {
  await page.goto(options.next ? `/login?next=${encodeURIComponent(options.next)}` : "/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور", { exact: true }).fill(options.password ?? PASSWORD);
  await solveCaptcha(page, options.captchaToken);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
}

const sessionCookies = (page: Page) =>
  page
    .context()
    .cookies()
    .then((all) => all.filter((cookie) => cookie.name.startsWith("sb-")));

async function expectNoAdminContent(body: string) {
  for (const text of ADMIN_ONLY_TEXT) expect(body).not.toContain(text);
  expect(body).not.toContain(users.admin);
}

test.describe("1-3: the owner signs in", () => {
  test("lands on /admin and sees the admin role", async ({ page }) => {
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "أهلًا المدير" })).toBeVisible();
    await expect(page.getByText("مدير المحل", { exact: true })).toBeVisible();
    await expect(page.getByText(users.admin)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("منطقة الإدارة");
  });

  test("an admin returning to /login is sent to /admin", async ({ page }) => {
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/login");
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("the public pages stay open to everyone", async ({ request }) => {
    for (const path of ["/", "/products", "/services", "/contact"]) {
      expect((await request.get(path)).status(), path).toBe(200);
    }
    expect((await request.get("/nope")).status()).toBe(404);
  });
});

test.describe("4: visitors", () => {
  test("are redirected from /admin and /account to the login page", async ({ request }) => {
    for (const path of ["/admin", "/account"]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(307);
      expect(response.headers().location).toContain(`/login?next=${encodeURIComponent(path)}`);
      await expectNoAdminContent(await response.text());
    }
  });

  test("see the login form and return to the page they wanted", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
    await page.getByLabel("البريد الإلكتروني").fill(users.admin);
    await page.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
    await solveCaptcha(page);
    await expect(page.getByRole("button", { name: "تسجيل الدخول" })).toBeEnabled();
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("cannot reach /admin through a Server Action POST either", async ({ request }) => {
    for (const headers of [
      {} as Record<string, string>,
      { "next-action": "0".repeat(42), "content-type": "text/plain;charset=UTF-8" },
    ]) {
      const response = await request.post("/admin", { headers, data: "[]", maxRedirects: 0 });
      await expectNoAdminContent(await response.text());
      expect(response.status()).not.toBe(200);
    }
  });
});

test.describe("5: customers and staff", () => {
  for (const [label, email] of [
    ["customer", users.customer],
    ["staff", users.staff],
  ] as const) {
    test(`a ${label} cannot open /admin`, async ({ page, context }) => {
      await signIn(page, email);
      await expect(page).toHaveURL(/\/account$/);
      await expect(page.getByRole("link", { name: "منطقة الإدارة" })).toHaveCount(0);

      await page.goto("/admin");
      await expect(page).toHaveURL(/\/account\?error=forbidden$/);
      await expect(page.getByText("ليست لديك صلاحية لفتح هذه الصفحة.")).toBeVisible();

      // Server side, with the session cookie but no UI involved.
      const response = await context.request.get("/admin", { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      expect(response.headers().location).toBe("/account?error=forbidden");
      await expectNoAdminContent(await response.text());

      const action = await context.request.post("/admin", {
        headers: { "next-action": "0".repeat(42), "content-type": "text/plain;charset=UTF-8" },
        data: "[]",
        maxRedirects: 0,
      });
      await expectNoAdminContent(await action.text());
    });
  }

  test("a customer asking for /admin after login still lands on /account", async ({ page }) => {
    await signIn(page, users.customer, { next: "/admin" });
    await expect(page).toHaveURL(/\/account$/);
  });
});

test.describe("6: signing out", () => {
  test("ends the session on the server and in the browser", async ({ page, context }) => {
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);
    expect((await sessionCookies(page)).length).toBeGreaterThan(0);

    await page.getByRole("button", { name: "تسجيل الخروج" }).click();
    await expect(page).toHaveURL(/\/login\?reason=signed-out$/);
    await expect(page.getByText("تم تسجيل الخروج.")).toBeVisible();
    expect(await sessionCookies(page)).toEqual([]);
    expect((await mock.stats()).logout).toBe(1);

    const response = await context.request.get("/admin", { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toContain("/login");
  });
});

test.describe("7: reloading", () => {
  test("keeps the session", async ({ page }) => {
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);
    await page.reload();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByText("مدير المحل", { exact: true })).toBeVisible();
    await page.goto("/account");
    await expect(page.getByRole("heading", { name: "أهلًا المدير" })).toBeVisible();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin$/);
  });
});

test.describe("8-9: session refresh and expiry", () => {
  test("a token close to expiry is refreshed once and the user stays signed in", async ({ page }) => {
    const before = (await mock.stats()).refresh;
    await mock.config({ ttlOnce: NEAR_EXPIRY_TTL });
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);
    expect((await mock.stats()).refresh).toBe(before); // still fresh enough

    const issued = (await sessionCookies(page)).map((cookie) => cookie.value).join();
    await page.waitForTimeout(WAIT_UNTIL_NEAR_EXPIRY);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByText("مدير المحل", { exact: true })).toBeVisible();
    expect((await mock.stats()).refresh).toBe(before + 1);
    expect((await sessionCookies(page)).map((cookie) => cookie.value).join()).not.toBe(issued);

    // The refreshed token lasts, so later requests do not refresh again.
    await page.goto("/account");
    await page.goto("/admin");
    expect((await mock.stats()).refresh).toBe(before + 1);
  });

  test("a session that expires and cannot be refreshed sends the user to login, with a notice", async ({ page }) => {
    // The token lives 6 s and the Auth server refuses every refresh.
    await mock.config({ ttlOnce: 6, rejectRefresh: true });
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin"); // still valid: a failed refresh does not end a live token
    await expect(page).toHaveURL(/\/admin$/);

    await page.waitForTimeout(7000);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin&reason=expired$/);
    await expect(page.getByText("انتهت الجلسة. سجّل الدخول مرة أخرى.")).toBeVisible();
    expect(await sessionCookies(page)).toEqual([]);

    // Signing in again works once the Auth server is back, and returns to /admin.
    await mock.config({ rejectRefresh: false });
    await page.getByLabel("البريد الإلكتروني").fill(users.admin);
    await page.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
    await solveCaptcha(page);
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("role and activation are read on every request, not cached in the session", async ({ page }) => {
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);

    await mock.setProfile(users.admin, { role: "staff" });
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/account\?error=forbidden$/);

    await mock.setProfile(users.admin, { role: "admin", is_active: false });
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login\?reason=inactive$/);
    await expect(page.getByText("هذا الحساب موقوف.", { exact: false }).first()).toBeVisible();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?reason=inactive$|\/login\?next=/);
  });
});

test.describe("sign-in errors", () => {
  test("a wrong password and an unknown email look the same", async ({ page }) => {
    await signIn(page, users.admin, { password: "wrong-password" });
    const alert = page.getByRole("alert").filter({ hasText: "غير صحيحة" });
    await expect(alert).toHaveText("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
    expect(await sessionCookies(page)).toEqual([]);
    await expect(page.getByLabel("البريد الإلكتروني")).toHaveValue(users.admin);
    await expect(page.getByLabel("كلمة المرور", { exact: true })).toHaveValue("");

    await signIn(page, "nobody@e2e.test");
    await expect(page.getByRole("alert").filter({ hasText: "غير صحيحة" })).toHaveText(
      "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    );
  });

  test("login cannot proceed without a CAPTCHA token", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("البريد الإلكتروني").fill(users.admin);
    await page.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
    const submit = page.getByRole("button", { name: "تسجيل الدخول" });
    await expect(submit).toBeDisabled();
    await expect(page.getByText("أكمل التحقق الأمني لتفعيل زر الدخول.")).toBeVisible();

    // Even with the button forced on, the server refuses and never calls Supabase.
    await submit.evaluate((button) => button.removeAttribute("disabled"));
    await submit.click();
    await expect(page.getByRole("alert").filter({ hasText: "أكمل التحقق الأمني" })).toHaveText(
      "أكمل التحقق الأمني قبل تسجيل الدخول.",
    );
    expect((await mock.stats()).password).toBe(0);
    expect(await sessionCookies(page)).toEqual([]);
  });

  test("the CAPTCHA token reaches the Supabase Auth endpoint", async ({ page }) => {
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);
    expect(await mock.lastCaptchaToken()).toBe(VALID_CAPTCHA_TOKEN);
  });

  test("an expired CAPTCHA disables sign-in again and says why", async ({ page }) => {
    await page.goto("/login");
    await solveCaptcha(page);
    const submit = page.getByRole("button", { name: "تسجيل الدخول" });
    await expect(submit).toBeEnabled();

    await expireCaptcha(page);
    await expect(submit).toBeDisabled();
    await expect(page.getByRole("alert").filter({ hasText: "انتهت صلاحية" })).toHaveText(
      "انتهت صلاحية التحقق الأمني. أعد التحقق ثم حاول مرة أخرى.",
    );

    await solveCaptcha(page);
    await expect(submit).toBeEnabled();
    await expect(page.getByRole("alert").filter({ hasText: "انتهت صلاحية" })).toHaveCount(0);
  });

  test("a widget error is explained and keeps sign-in closed", async ({ page }) => {
    await page.goto("/login");
    await failCaptcha(page);
    await expect(page.getByRole("alert").filter({ hasText: "تعذر إكمال التحقق" })).toBeVisible();
    await expect(page.getByRole("button", { name: "تسجيل الدخول" })).toBeDisabled();
  });

  test("a CAPTCHA rejected by Supabase gets its own message, no session, and a fresh challenge", async ({ page }) => {
    await signIn(page, users.admin, { captchaToken: REJECTED_CAPTCHA_TOKEN });
    await expect(page.getByRole("alert").filter({ hasText: "فشل التحقق الأمني" })).toHaveText(
      "فشل التحقق الأمني. أعد التحقق ثم حاول مرة أخرى.",
    );
    expect(await mock.lastCaptchaToken()).toBe(REJECTED_CAPTCHA_TOKEN);
    expect(await sessionCookies(page)).toEqual([]);
    // A token works once: the widget was reset and the button is closed again.
    expect(await captchaResets(page)).toBeGreaterThan(0);
    await expect(page.getByRole("button", { name: "تسجيل الدخول" })).toBeDisabled();

    // A new challenge lets the same user in.
    await page.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
    await solveCaptcha(page);
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("empty and malformed input is explained in Arabic", async ({ page }) => {
    await page.goto("/login");
    await solveCaptcha(page);
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await expect(page.getByText("اكتب بريدًا إلكترونيًا صحيحًا.")).toBeVisible();
    await expect(page.getByText("اكتب كلمة المرور.")).toBeVisible();
    expect((await mock.stats()).password).toBe(0);
  });

  test("an inactive account is refused and keeps no session", async ({ page }) => {
    await signIn(page, users.inactive);
    await expect(page.getByRole("alert").filter({ hasText: "موقوف" })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    expect(await sessionCookies(page)).toEqual([]);
    expect((await mock.stats()).logout).toBeGreaterThan(0);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login/);
  });

  test("an account without a profile is refused", async ({ page }) => {
    await signIn(page, users.noProfile);
    await expect(page.getByRole("alert").filter({ hasText: "غير مكتمل" })).toBeVisible();
    expect(await sessionCookies(page)).toEqual([]);
  });

  test("a failing profile lookup denies access instead of guessing", async ({ page }) => {
    await mock.config({ profileError: true });
    await signIn(page, users.admin);
    await expect(page.getByRole("alert").filter({ hasText: "تعذر التحقق" })).toBeVisible();
    expect(await sessionCookies(page)).toEqual([]);
  });

  test("the next parameter cannot send users to another site", async ({ page }) => {
    for (const next of ["https://evil.example", "//evil.example", "/products", "/admin/../account"]) {
      await signIn(page, users.admin, { next });
      await expect(page).toHaveURL(/localhost:3100\/admin$/);
      await page.getByRole("button", { name: "تسجيل الخروج" }).click();
      await expect(page).toHaveURL(/signed-out/);
    }
  });
});

test.describe("cookies", () => {
  test("session cookies are httpOnly, SameSite=Lax and Secure", async ({ page }) => {
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);

    const cookies = await sessionCookies(page);
    expect(cookies.length).toBeGreaterThan(0);
    for (const cookie of cookies) {
      expect(cookie, cookie.name).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });
    }
    expect(await page.evaluate(() => document.cookie)).not.toContain("sb-");
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("access_token");
  });

  test("the session cookie is named as the tests expect", async ({ page }) => {
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);
    expect((await sessionCookies(page)).map((cookie) => cookie.name)).toContain(SESSION_COOKIE);
  });
});

for (const alg of ["ES256", "HS256"] as const) {
  test.describe(`token verification (${alg})`, () => {
    test.beforeEach(async () => {
      await mock.config({ alg });
    });

    test("a real session works and uses the expected verification path", async ({ page }) => {
      const before = await mock.stats();
      await signIn(page, users.admin);
      await expect(page).toHaveURL(/\/admin$/);
      await page.goto("/admin");
      const after = await mock.stats();
      if (alg === "ES256") {
        // Verified locally against the published keys: the Auth server was never asked.
        expect(after.user).toBe(before.user);
      } else {
        // Symmetric keys cannot be checked locally, so the Auth server vouches for the token.
        expect(after.user).toBeGreaterThan(before.user);
        expect(after.jwks).toBe(before.jwks);
      }
    });

    test("a token signed with the wrong key is not accepted", async ({ browser, baseURL }) => {
      const context = await browser.newContext();
      const forged = await mock.forge(users.admin);
      await setSessionCookie(context, baseURL as string, {
        access_token: forged.token,
        user: forged.user,
      });
      const page = await context.newPage();

      const response = await context.request.get("/admin", { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      expect(response.headers().location).toContain("/login");
      await expectNoAdminContent(await response.text());

      await page.goto("/admin");
      await expect(page).toHaveURL(/\/login/);
      await expect(page.getByRole("button", { name: "تسجيل الدخول" })).toBeVisible();
      await context.close();
    });

    test("a real token with edited claims is not accepted", async ({ page, browser, baseURL }) => {
      await signIn(page, users.customer);
      await expect(page).toHaveURL(/\/account$/);
      const [cookie] = (await sessionCookies(page)).filter((c) => c.name === SESSION_COOKIE);
      const session = JSON.parse(
        Buffer.from(cookie!.value.replace("base64-", ""), "base64url").toString(),
      ) as { access_token: string; user: unknown };

      const [header, payload, signature] = session.access_token.split(".") as [string, string, string];
      const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as Record<string, unknown>;
      const admin = await mock.forge(users.admin);
      claims.sub = (admin.user as { id: string }).id;
      claims.email = users.admin;
      const edited = [header, Buffer.from(JSON.stringify(claims)).toString("base64url"), signature].join(".");

      const context = await browser.newContext();
      await setSessionCookie(context, baseURL as string, { access_token: edited, user: admin.user });
      const response = await context.request.get("/admin", { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      expect(response.headers().location).toContain("/login");
      await expectNoAdminContent(await response.text());
      await context.close();
    });
  });
}

test.describe("10: Server Actions called directly", () => {
  test("cross-site and forged calls achieve nothing", async ({ page, context, baseURL }) => {
    const actionIds: string[] = [];
    page.on("request", (request) => {
      const id = request.headers()["next-action"];
      if (request.method() === "POST" && id) actionIds.push(id);
    });

    // One real sign-in and one real sign-out reveal the actions' ids.
    await signIn(page, users.admin);
    await expect(page).toHaveURL(/\/admin$/);
    await page.getByRole("button", { name: "تسجيل الخروج" }).click();
    await expect(page).toHaveURL(/signed-out/);
    const [signInId, signOutId] = actionIds;
    expect(signInId).toBeTruthy();
    expect(signOutId).toBeTruthy();

    const attempts = (await mock.stats()).password;
    const anonymous = await context.request.storageState().then(() => context.request);

    // From another origin the CSRF check refuses the call before it runs.
    const crossSite = await anonymous.post("/login", {
      headers: {
        "next-action": signInId as string,
        origin: "https://evil.example",
        "content-type": "text/plain;charset=UTF-8",
      },
      data: "[]",
      maxRedirects: 0,
    });
    expect(crossSite.status()).not.toBe(200);
    expect(crossSite.headers()["set-cookie"]).toBeUndefined();
    expect((await mock.stats()).password).toBe(attempts);

    // A same-origin call with a body that is not valid form data signs nobody in.
    const malformed = await anonymous.post("/login", {
      headers: {
        "next-action": signInId as string,
        origin: baseURL as string,
        "content-type": "text/plain;charset=UTF-8",
      },
      data: "[]",
      maxRedirects: 0,
    });
    expect(malformed.headers()["set-cookie"] ?? "").not.toContain("sb-");
    await expectNoAdminContent(await malformed.text());
    expect((await mock.stats()).password).toBe(attempts);

    // Signing out is harmless without a session, and an unknown id does nothing.
    for (const id of [signOutId as string, "f".repeat(42)]) {
      const response = await anonymous.post("/admin", {
        headers: { "next-action": id, origin: baseURL as string, "content-type": "text/plain;charset=UTF-8" },
        data: "[]",
        maxRedirects: 0,
      });
      await expectNoAdminContent(await response.text());
      expect(response.headers()["set-cookie"] ?? "").not.toContain("sb-");
    }

    // Still signed out: /admin is closed.
    const admin = await anonymous.get("/admin", { maxRedirects: 0 });
    expect(admin.status()).toBe(307);
  });
});
