import { describe, expect, it } from "vitest";

import {
  canManageTechnicians,
  decideAccess,
  destinationAfterLogin,
  homePathFor,
  identityFromClaims,
  isProtectedPath,
  type SessionState,
  toSessionState,
} from "@/features/auth/access";

const id = "00000000-0000-4000-8000-00000000000a";
const identity = { id, email: "a@example.com" };
const profile = (data: unknown, error: unknown = null) => ({ data, error });
const row = (over = {}) => ({ full_name: "أحمد", role: "customer", is_active: true, ...over });
const active = (role: "owner" | "admin" | "staff" | "technician" | "customer"): SessionState => ({
  status: "active",
  user: { id, email: null, fullName: null, role, isActive: true },
});

describe("identityFromClaims", () => {
  it("accepts verified authenticated claims", () => {
    expect(identityFromClaims({ sub: id, role: "authenticated", email: "a@example.com" })).toEqual(
      identity,
    );
  });

  it("rejects anon, anonymous sign-ins, bad ids and garbage", () => {
    expect(identityFromClaims({ sub: id, role: "anon" })).toBeNull();
    expect(identityFromClaims({ sub: id, role: "authenticated", is_anonymous: true })).toBeNull();
    expect(identityFromClaims({ sub: "1", role: "authenticated" })).toBeNull();
    expect(identityFromClaims(null)).toBeNull();
    expect(identityFromClaims(undefined)).toBeNull();
  });
});

describe("toSessionState", () => {
  it("is active for an active profile", () => {
    expect(toSessionState(identity, profile(row({ role: "admin" })))).toMatchObject({
      status: "active",
      user: { role: "admin", isActive: true },
    });
  });

  it("rejects inactive accounts", () => {
    expect(toSessionState(identity, profile(row({ is_active: false })))).toEqual({
      status: "inactive",
    });
  });

  it("reports a missing profile", () => {
    expect(toSessionState(identity, profile(null))).toEqual({ status: "no-profile" });
  });

  it("fails closed on query errors and malformed rows", () => {
    expect(toSessionState(identity, profile(null, new Error("x")))).toEqual({
      status: "unavailable",
    });
    expect(toSessionState(identity, profile(row({ role: "superuser" })))).toEqual({
      status: "unavailable",
    });
    expect(toSessionState(identity, profile(row({ is_active: "true" })))).toEqual({
      status: "unavailable",
    });
  });
});

describe("decideAccess", () => {
  it("allows the owner into /admin and accounts", () => {
    expect(decideAccess(active("owner"), "admin:access", "/admin").allowed).toBe(true);
    expect(decideAccess(active("owner"), "accounts:manage", "/admin").allowed).toBe(true);
    expect(decideAccess(active("admin"), "accounts:manage", "/admin")).toEqual({
      allowed: false,
      redirectTo: "/account?error=forbidden",
    });
  });

  it("allows an admin into /admin", () => {
    expect(decideAccess(active("admin"), "admin:access", "/admin").allowed).toBe(true);
  });

  it("sends staff away from /admin to /account, which cannot loop", () => {
    expect(decideAccess(active("staff"), "admin:access", "/admin")).toEqual({
      allowed: false,
      redirectTo: "/account?error=forbidden",
    });
    expect(decideAccess(active("staff"), "account:view", "/account").allowed).toBe(true);
  });

  it("allows a technician into /technician and nobody else", () => {
    expect(decideAccess(active("technician"), "technician:self", "/technician").allowed).toBe(true);
    for (const role of ["owner", "admin", "staff", "customer"] as const) {
      expect(decideAccess(active(role), "technician:self", "/technician")).toEqual({
        allowed: false,
        redirectTo: "/account?error=forbidden",
      });
    }
    expect(decideAccess(active("technician"), "admin:access", "/admin").allowed).toBe(false);
    expect(decideAccess(active("technician"), "account:view", "/account").allowed).toBe(true);
  });

  it("sends visitors to login and remembers the page", () => {
    expect(decideAccess({ status: "anonymous" }, "admin:access", "/admin")).toEqual({
      allowed: false,
      redirectTo: "/login?next=%2Fadmin",
    });
  });

  it("never allows inactive, unavailable, profile-less or unconfigured states", () => {
    for (const status of ["inactive", "no-profile", "unavailable", "unconfigured"] as const) {
      const decision = decideAccess({ status }, "account:view", "/account");
      expect(decision.allowed).toBe(false);
      if (!decision.allowed) expect(decision.redirectTo.startsWith("/login")).toBe(true);
    }
  });
});

describe("homePathFor", () => {
  it("sends each role to its own home", () => {
    expect(homePathFor("owner")).toBe("/admin");
    expect(homePathFor("admin")).toBe("/admin");
    expect(homePathFor("technician")).toBe("/technician");
    expect(homePathFor("staff")).toBe("/account");
    expect(homePathFor("customer")).toBe("/account");
  });
});

describe("destinationAfterLogin", () => {
  it("only follows known internal paths", () => {
    expect(destinationAfterLogin("owner", undefined)).toBe("/admin");
    expect(destinationAfterLogin("owner", "/admin")).toBe("/admin");
    expect(destinationAfterLogin("admin", "/account")).toBe("/account");
    expect(destinationAfterLogin("admin", "/admin")).toBe("/admin");
    for (const evil of ["https://evil.example", "//evil.example", "/admin/../x", "/products", 5, null]) {
      expect(destinationAfterLogin("admin", evil)).toBe("/admin");
    }
  });

  it("does not send non-admins to /admin", () => {
    expect(destinationAfterLogin("staff", "/admin")).toBe("/account");
    expect(destinationAfterLogin("customer", undefined)).toBe("/account");
  });

  it("sends technicians to /technician and respects a technician next", () => {
    expect(destinationAfterLogin("technician", undefined)).toBe("/technician");
    expect(destinationAfterLogin("technician", "/technician")).toBe("/technician");
    expect(destinationAfterLogin("technician", "/account")).toBe("/account");
    expect(destinationAfterLogin("technician", "/admin")).toBe("/technician");
  });

  it("does not send non-technicians to /technician", () => {
    expect(destinationAfterLogin("owner", "/technician")).toBe("/admin");
    expect(destinationAfterLogin("admin", "/technician")).toBe("/admin");
    expect(destinationAfterLogin("staff", "/technician")).toBe("/account");
    expect(destinationAfterLogin("customer", "/technician")).toBe("/account");
  });
});

describe("isProtectedPath", () => {
  it("matches protected areas and their children only", () => {
    expect(isProtectedPath("/admin")).toBe(true);
    expect(isProtectedPath("/admin/users")).toBe(true);
    expect(isProtectedPath("/account")).toBe(true);
    expect(isProtectedPath("/technician")).toBe(true);
    expect(isProtectedPath("/technician/profile")).toBe(true);
    // The public directory is plural and stays public.
    expect(isProtectedPath("/technicians")).toBe(false);
    expect(isProtectedPath("/technicians/ahmed")).toBe(false);
    expect(isProtectedPath("/administrator")).toBe(false);
    expect(isProtectedPath("/products")).toBe(false);
    expect(isProtectedPath("/login")).toBe(false);
  });
});

describe("canManageTechnicians (inline controls on the public directory)", () => {
  it("allows the owner and the manager, who hold technicians:manage", () => {
    expect(canManageTechnicians(active("owner"))).toBe(true);
    expect(canManageTechnicians(active("admin"))).toBe(true);
  });

  it("never allows visitors, technicians, customers or staff", () => {
    expect(canManageTechnicians({ status: "anonymous" })).toBe(false);
    expect(canManageTechnicians(active("technician"))).toBe(false);
    expect(canManageTechnicians(active("customer"))).toBe(false);
    expect(canManageTechnicians(active("staff"))).toBe(false);
  });

  it("fails closed on inactive, missing or unreadable profiles", () => {
    expect(canManageTechnicians({ status: "inactive" })).toBe(false);
    expect(canManageTechnicians({ status: "no-profile" })).toBe(false);
    expect(canManageTechnicians({ status: "unavailable" })).toBe(false);
    expect(canManageTechnicians({ status: "unconfigured" })).toBe(false);
  });
});
