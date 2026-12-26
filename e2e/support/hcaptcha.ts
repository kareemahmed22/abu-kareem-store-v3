import type { Page } from "@playwright/test";

/** The token the stub hands out; the mock Supabase accepts it. Not a credential. */
export const VALID_CAPTCHA_TOKEN = "stub-valid-token";
/** A token the mock Supabase rejects, like an expired or already used one. */
export const REJECTED_CAPTCHA_TOKEN = "stub-rejected-token";

// A stand-in for https://js.hcaptcha.com/1/api.js. It exposes the same functions the
// real React wrapper calls, and renders one button that "solves" the challenge.
// The real widget cannot run offline or be automated, so the browser tests use this.
const stubScript = `
(() => {
  const widgets = {};
  let count = 0;
  window.__hcaptcha = { token: "${VALID_CAPTCHA_TOKEN}", resets: 0 };
  window.hcaptcha = {
    render(element, config) {
      const id = "stub-" + count++;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "stub hCaptcha";
      button.setAttribute("data-testid", "stub-hcaptcha");
      button.addEventListener("click", () => {
        widgets[id].response = window.__hcaptcha.token;
        config.callback(widgets[id].response);
      });
      element.appendChild(button);
      widgets[id] = { config, response: "" };
      window.__hcaptcha.last = id;
      return id;
    },
    getResponse: (id) => widgets[id]?.response ?? "",
    getRespKey: () => "stub-key",
    reset(id) { if (widgets[id]) widgets[id].response = ""; window.__hcaptcha.resets++; },
    remove() {},
    execute() {},
    close() {},
    setData() {},
  };
  window.__hcaptcha.expire = () => widgets[window.__hcaptcha.last].config["expired-callback"]();
  window.__hcaptcha.fail = () => widgets[window.__hcaptcha.last].config["error-callback"]("network-error");
  const onload = new URL(document.currentScript.src).searchParams.get("onload");
  if (onload) window[onload]();
})();
`;

export async function installHcaptchaStub(page: Page) {
  await page.route("https://js.hcaptcha.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      headers: { "access-control-allow-origin": "*" },
      body: stubScript,
    }),
  );
}

type StubWindow = { __hcaptcha: { token: string; resets: number; expire(): void; fail(): void } };

/** The widget loads after the page, so wait for it before using it. */
async function widget(page: Page) {
  const button = page.getByTestId("stub-hcaptcha");
  await button.waitFor();
  return button;
}

/** The challenge runs out of time while the person is still on the page. */
export async function expireCaptcha(page: Page) {
  await widget(page);
  await page.evaluate(() => (window as unknown as StubWindow).__hcaptcha.expire());
}

/** The widget reports an error, for example because the network dropped. */
export async function failCaptcha(page: Page) {
  await widget(page);
  await page.evaluate(() => (window as unknown as StubWindow).__hcaptcha.fail());
}

/** How many times the widget was reset (a token works once). */
export async function captchaResets(page: Page) {
  return page.evaluate(() => (window as unknown as StubWindow).__hcaptcha.resets);
}

/** Ticks the stub widget, as a person would tick the real one. */
export async function solveCaptcha(page: Page, token: string = VALID_CAPTCHA_TOKEN) {
  const button = await widget(page);
  await page.evaluate((value) => {
    (window as unknown as StubWindow).__hcaptcha.token = value;
  }, token);
  await button.click();
}
