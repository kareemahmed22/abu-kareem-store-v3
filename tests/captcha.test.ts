import { afterEach, describe, expect, it, vi } from "vitest";

import { captchaTokenSchema } from "@/features/auth/schema";
import { getHcaptchaSiteKey } from "@/lib/captcha";

const TEST_KEY = "10000000-ffff-ffff-ffff-000000000001";

describe("getHcaptchaSiteKey", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns a well-formed public site key, trimmed", () => {
    vi.stubEnv("NEXT_PUBLIC_HCAPTCHA_SITE_KEY", `  ${TEST_KEY} `);
    expect(getHcaptchaSiteKey()).toBe(TEST_KEY);
  });

  it("is null when the variable is missing or empty", () => {
    vi.stubEnv("NEXT_PUBLIC_HCAPTCHA_SITE_KEY", "");
    expect(getHcaptchaSiteKey()).toBeNull();
    vi.stubEnv("NEXT_PUBLIC_HCAPTCHA_SITE_KEY", undefined);
    expect(getHcaptchaSiteKey()).toBeNull();
  });

  it("is null for anything that is not a site key, such as a pasted secret", () => {
    for (const value of [
      "0x0000000000000000000000000000000000000000",
      "not-a-key",
      "ES_abc123",
      `${TEST_KEY}x`,
    ]) {
      vi.stubEnv("NEXT_PUBLIC_HCAPTCHA_SITE_KEY", value);
      expect(getHcaptchaSiteKey(), value).toBeNull();
    }
  });
});

describe("captchaTokenSchema", () => {
  it("accepts an opaque token and rejects empty, blank, huge or non-string values", () => {
    expect(captchaTokenSchema.safeParse("P1_eyJ0eXAi.token").success).toBe(true);
    for (const value of ["", "   ", "x".repeat(8193), null, undefined, 42]) {
      expect(captchaTokenSchema.safeParse(value).success).toBe(false);
    }
  });
});
