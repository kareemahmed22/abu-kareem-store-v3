import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LoginForm } from "@/features/auth/login-form";
import { loginMessages } from "@/features/auth/messages";

// The form only needs the action to exist; it is not called when rendering.
vi.mock("@/features/auth/actions", () => ({ signIn: vi.fn() }));

describe("LoginForm and the hCaptcha site key", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("without a site key shows the configuration message and keeps sign-in closed", () => {
    vi.stubEnv("NEXT_PUBLIC_HCAPTCHA_SITE_KEY", "");
    const html = renderToStaticMarkup(<LoginForm />);

    expect(html).toContain(loginMessages.captchaUnconfigured);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>/);
  });

  it("with a site key renders the widget area and a closed submit button until it is solved", () => {
    vi.stubEnv("NEXT_PUBLIC_HCAPTCHA_SITE_KEY", "10000000-ffff-ffff-ffff-000000000001");
    const html = renderToStaticMarkup(<LoginForm />);

    expect(html).not.toContain(loginMessages.captchaUnconfigured);
    expect(html).toContain('name="captchaToken"');
    expect(html).toContain("أكمل التحقق الأمني لتفعيل زر الدخول.");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>/);
  });
});
