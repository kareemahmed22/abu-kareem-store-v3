import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * The real-project suite runs against the real Supabase project with the owner's
 * credentials. It may sign in and out through the site's own pages and read pages;
 * it must never write data or settings. This keeps it that way.
 */
const root = join(__dirname, "..");
const raw = readFileSync(join(root, "e2e/real/auth-real.spec.ts"), "utf8");
// Comments may mention Supabase; only the code counts.
const spec = raw.replace(/^\s*\/\/.*$/gm, "");
const config = readFileSync(join(root, "playwright.real.config.ts"), "utf8");

describe("real-project browser tests", () => {
  it("make no write requests of their own", () => {
    expect(spec).not.toMatch(/\.(post|put|patch|delete|fetch)\(/);
    expect(spec).not.toMatch(/\bfetch\(/);
  });

  it("never call Supabase or its APIs directly", () => {
    expect(spec).not.toMatch(/rest\/v1|auth\/v1|supabase\.co|createClient|service_role|SUPABASE/i);
  });

  it("only read pages by GET and drive the site's own login and logout controls", () => {
    expect([...spec.matchAll(/\.get\(\s*"([^"]+)"/g)].map((m) => m[1]).sort()).toEqual([
      "/admin",
      "/admin",
    ]);
    const buttons = new Set([...spec.matchAll(/getByRole\("button", \{ name: "([^"]+)" \}\)/g)].map((m) => m[1]));
    expect([...buttons].sort()).toEqual(["تسجيل الخروج", "تسجيل الدخول"].sort());
  });

  it("record nothing that could contain the password", () => {
    expect(config).toMatch(/trace: "off"/);
    expect(config).toMatch(/screenshot: "off"/);
    expect(config).toMatch(/video: "off"/);
  });
});
