import { afterEach, describe, expect, it, vi } from "vitest";

import { getSupabaseEnv } from "@/lib/supabase/env";
import { parseEnv, supabaseEnvSchema } from "@/lib/validations/env";

const url = "https://example.supabase.co";
const jwt = (role: string) => `header.${btoa(JSON.stringify({ role }))}.signature`;
const parse = (key: string) =>
  parseEnv(supabaseEnvSchema, {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  });

describe("supabase environment validation", () => {
  it("accepts publishable and legacy anon keys", () => {
    expect(() => parse("sb_publishable_test")).not.toThrow();
    expect(() => parse(jwt("anon"))).not.toThrow();
  });

  it("rejects secret and service_role keys", () => {
    expect(() => parse("sb_secret_test")).toThrow(/never be public/);
    expect(() => parse(jwt("service_role"))).toThrow(/never be public/);
  });

  it("names missing variables", () => {
    expect(() => parseEnv(supabaseEnvSchema, {})).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("does not leak rejected values", () => {
    expect(() => parse("sb_secret_do_not_print")).not.toThrow(/do_not_print/);
  });
});

describe("getSupabaseEnv (hand-validated for the browser bundle)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns the public settings", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    expect(getSupabaseEnv()).toEqual({ url, publishableKey: "sb_publishable_test" });
  });

  it("rejects secret keys and missing variables without leaking values", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_secret_do_not_print");
    expect(() => getSupabaseEnv()).toThrow(/never be public/);
    expect(() => getSupabaseEnv()).not.toThrow(/do_not_print/);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(() => getSupabaseEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });
});
