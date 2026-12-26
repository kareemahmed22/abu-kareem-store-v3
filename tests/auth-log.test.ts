import { afterEach, describe, expect, it, vi } from "vitest";

import { logLoginFailure, loginFailureRecord } from "@/features/auth/log";

describe("loginFailureRecord", () => {
  it("keeps the stage and the safe codes of a Supabase Auth error", () => {
    expect(
      loginFailureRecord("sign_in", { code: "captcha_failed", status: 400, name: "AuthApiError" }),
    ).toEqual({
      event: "auth.login_failed",
      stage: "sign_in",
      code: "captcha_failed",
      status: 400,
      name: "AuthApiError",
      reason: null,
    });
  });

  it("drops anything that is not a short identifier", () => {
    const record = loginFailureRecord("profile", {
      code: "user@example.com",
      name: "has spaces and a password: hunter2",
      reason: { token: "eyJhbGciOi" },
      status: "400",
    });
    expect(record).toMatchObject({ code: null, name: null, reason: null, status: null });
  });

  it("accepts PostgREST and Postgres codes", () => {
    expect(loginFailureRecord("profile", { code: "PGRST301" }).code).toBe("PGRST301");
    expect(loginFailureRecord("profile", { code: "42501" }).code).toBe("42501");
  });
});

describe("logLoginFailure", () => {
  afterEach(() => vi.restoreAllMocks());

  it("writes one JSON line and never the extra fields an error object carries", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logLoginFailure("sign_in", {
      code: "invalid_credentials",
      status: 400,
      // Fields a real error might carry; none of them may be logged.
      ...({ message: "secret-message", password: "hunter2", email: "a@example.com" } as object),
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const line = String(spy.mock.calls[0]?.[0]);
    expect(JSON.parse(line)).toMatchObject({ stage: "sign_in", code: "invalid_credentials" });
    expect(line).not.toMatch(/hunter2|secret-message|a@example\.com/);
  });
});
