import { describe, expect, it } from "vitest";

import { loginErrorMessage, loginMessages, reasonMessage } from "@/features/auth/messages";
import { loginSchema } from "@/features/auth/schema";

describe("loginErrorMessage", () => {
  it("maps known Auth errors to Arabic", () => {
    expect(loginErrorMessage({ code: "invalid_credentials", status: 400 })).toBe(
      loginMessages.invalidCredentials,
    );
    expect(loginErrorMessage({ code: "email_not_confirmed" })).toBe(loginMessages.emailNotConfirmed);
    expect(loginErrorMessage({ code: "user_banned" })).toBe(loginMessages.inactive);
    expect(loginErrorMessage({ status: 429 })).toBe(loginMessages.tooManyAttempts);
    expect(loginErrorMessage({ name: "AuthRetryableFetchError", status: 0 })).toBe(
      loginMessages.network,
    );
  });

  it("tells a CAPTCHA rejection apart from an unknown failure", () => {
    expect(loginErrorMessage({ code: "captcha_failed", status: 400 })).toBe(loginMessages.captcha);
    expect(loginMessages.captcha).not.toBe(loginMessages.unknown);
  });

  it("falls back to a generic Arabic message", () => {
    expect(loginErrorMessage({ code: "something_new" })).toBe(loginMessages.unknown);
  });

  it("gives no hint whether the email exists", () => {
    expect(loginErrorMessage({ code: "invalid_credentials" })).not.toMatch(/غير مسجل|غير موجود/);
  });
});

describe("reasonMessage", () => {
  it("knows reasons and ignores everything else", () => {
    expect(reasonMessage("expired")).toMatch(/انتهت/);
    expect(reasonMessage("constructor")).toBeUndefined();
    expect(reasonMessage(["expired"])).toBeUndefined();
    expect(reasonMessage(undefined)).toBeUndefined();
  });
});

describe("loginSchema", () => {
  it("trims the email and requires a password", () => {
    expect(loginSchema.safeParse({ email: " a@example.com ", password: "x" }).data?.email).toBe(
      "a@example.com",
    );
    expect(loginSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@example.com", password: "" }).success).toBe(false);
  });
});
