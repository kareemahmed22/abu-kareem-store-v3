import { expect, test } from "@playwright/test";

import { seed } from "../support/mock";

// The mobile drawer against the local mock. The owner reported twice that
// he could not find «ثبّت التطبيق» in the side menu: it sat at the drawer
// bottom, below the fold. It now sits first under the «القائمة» header,
// full width, with no dismiss X, and shows without waiting for
// `beforeinstallprompt` (which headless Chromium never fires here).

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async () => {
  await seed();
});

test("install button is the first, full-width item in the drawer, with no dismiss X", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "فتح القائمة" }).click();

  const drawer = page.getByRole("dialog");
  await expect(drawer.getByRole("heading", { name: "القائمة" })).toBeVisible();

  const install = drawer.getByRole("button", { name: "ثبّت التطبيق" });
  await expect(install).toBeVisible();
  // No way to make it vanish from the drawer.
  await expect(drawer.getByRole("button", { name: "إخفاء زر تثبيت التطبيق" })).toHaveCount(0);

  // First actionable item under the header: above every nav link, and
  // wide enough to read as the drawer's main action, not a stray pill.
  const installBox = await install.boundingBox();
  const firstLinkBox = await drawer
    .getByRole("navigation", { name: "القائمة الرئيسية" })
    .getByRole("link")
    .first()
    .boundingBox();
  const drawerBox = await drawer.boundingBox();
  expect(installBox).not.toBeNull();
  expect(firstLinkBox).not.toBeNull();
  expect(drawerBox).not.toBeNull();
  expect(installBox!.y).toBeLessThan(firstLinkBox!.y);
  expect(installBox!.width).toBeGreaterThan(drawerBox!.width - 48);

  // Tapping it opens the steps inside the drawer without breaking it:
  // the panel and the nav links below stay visible and usable.
  await install.click();
  await expect(drawer.getByText("عشان تثبّت تطبيق أبو كريم:")).toBeVisible();
  await expect(
    drawer.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link").first(),
  ).toBeVisible();
  await expect(install).toBeVisible();
});

test("the bottom bar has the five sections with icons, names and the current page lit", async ({
  page,
}) => {
  await page.goto("/");
  const bar = page.getByRole("navigation", { name: "التنقل الرئيسي" });
  await expect(bar).toBeVisible();
  const labels = ["الرئيسية", "المنتجات", "الخدمات", "الفنيين", "التواصل"];
  for (const label of labels) {
    await expect(bar.getByRole("link", { name: label })).toBeVisible();
  }
  await expect(bar.getByRole("link", { name: "الرئيسية" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // No crowding at 390: the bar fits the width and every item is tappable.
  const barBox = await bar.boundingBox();
  expect(barBox).not.toBeNull();
  expect(barBox!.x).toBeGreaterThanOrEqual(0);
  expect(barBox!.x + barBox!.width).toBeLessThanOrEqual(390);
  for (const label of labels) {
    const box = await bar.getByRole("link", { name: label }).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(60);
    expect(box!.height).toBeGreaterThanOrEqual(48);
  }

  await bar.getByRole("link", { name: "الفنيين" }).click();
  await expect(page).toHaveURL(/\/technicians$/);
  await expect(bar.getByRole("link", { name: "الفنيين" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(bar.getByRole("link", { name: "الرئيسية" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("the Gmail invitation greets a signed-out visitor once and stays dismissed", async ({
  page,
}) => {
  await page.goto("/");
  const invite = page.getByRole("region", { name: "دعوة التسجيل بجيميل" });
  await expect(invite).toBeVisible();
  await expect(invite.getByRole("button", { name: "الدخول بجوجل" })).toBeVisible();
  // Light card above the bottom bar, not covering the screen.
  const box = await invite.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeLessThanOrEqual(390);
  expect(box!.height).toBeLessThan(320);

  await invite.getByRole("button", { name: "إغلاق دعوة التسجيل" }).click();
  await expect(invite).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(2000);
  await expect(page.getByRole("region", { name: "دعوة التسجيل بجيميل" })).toHaveCount(0);
});
