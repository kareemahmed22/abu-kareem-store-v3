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
