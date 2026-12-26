import { afterEach, describe, expect, it, vi } from "vitest";

async function loadOptions() {
  vi.resetModules();
  return (await import("@/lib/supabase/cookies")).authCookieOptions;
}

afterEach(() => vi.unstubAllEnvs());

describe("session cookie options", () => {
  it("are httpOnly and SameSite=Lax everywhere", async () => {
    for (const env of ["development", "test", "production"]) {
      vi.stubEnv("NODE_ENV", env);
      expect(await loadOptions()).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
    }
  });

  it("are Secure in production only", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect((await loadOptions()).secure).toBe(true);
    vi.stubEnv("NODE_ENV", "development");
    expect((await loadOptions()).secure).toBe(false);
  });
});
