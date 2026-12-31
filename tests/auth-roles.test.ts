import { describe, expect, it } from "vitest";

import { hasPermission, userRoles } from "@/features/auth/roles";

const user = (role: (typeof userRoles)[number], isActive = true) => ({ role, isActive });

describe("role permissions", () => {
  it("lets only an active owner or admin open the admin area", () => {
    expect(hasPermission(user("owner"), "admin:access")).toBe(true);
    expect(hasPermission(user("admin"), "admin:access")).toBe(true);
    for (const role of ["staff", "technician", "customer"] as const) {
      expect(hasPermission(user(role), "admin:access")).toBe(false);
    }
  });

  it("lets the owner manage accounts, and nobody else", () => {
    expect(hasPermission(user("owner"), "accounts:manage")).toBe(true);
    expect(hasPermission(user("owner", false), "accounts:manage")).toBe(false);
    for (const role of ["admin", "staff", "technician", "customer"] as const) {
      expect(hasPermission(user(role), "accounts:manage")).toBe(false);
    }
  });

  it("gives the owner every shop permission the admin has", () => {
    for (const permission of ["catalog:manage", "technicians:manage", "orders:manage", "tasks:assign"] as const) {
      expect(hasPermission(user("owner"), permission)).toBe(true);
    }
  });

  it("lets only the active owner review technician change requests", () => {
    expect(hasPermission(user("owner"), "technician-changes:review")).toBe(true);
    expect(hasPermission(user("owner", false), "technician-changes:review")).toBe(false);
    for (const role of ["admin", "staff", "technician", "customer"] as const) {
      expect(hasPermission(user(role), "technician-changes:review")).toBe(false);
    }
  });

  it("lets only an active owner or admin manage technicians", () => {
    expect(hasPermission(user("owner"), "technicians:manage")).toBe(true);
    expect(hasPermission(user("admin"), "technicians:manage")).toBe(true);
    expect(hasPermission(user("admin", false), "technicians:manage")).toBe(false);
    for (const role of ["staff", "technician", "customer"] as const) {
      expect(hasPermission(user(role), "technicians:manage")).toBe(false);
    }
  });

  it("lets only an active technician open the technician self page", () => {
    expect(hasPermission(user("technician"), "technician:self")).toBe(true);
    expect(hasPermission(user("technician", false), "technician:self")).toBe(false);
    for (const role of ["owner", "admin", "staff", "customer"] as const) {
      expect(hasPermission(user(role), "technician:self")).toBe(false);
    }
  });

  it("lets every active role view its account", () => {
    for (const role of userRoles) expect(hasPermission(user(role), "account:view")).toBe(true);
  });

  it("gives staff and technicians no admin-only permissions", () => {
    for (const permission of ["catalog:manage", "technicians:manage", "tasks:assign"] as const) {
      expect(hasPermission(user("staff"), permission)).toBe(false);
      expect(hasPermission(user("technician"), permission)).toBe(false);
    }
  });

  it("denies everything to inactive users", () => {
    for (const role of userRoles) {
      expect(hasPermission(user(role, false), "account:view")).toBe(false);
      expect(hasPermission(user(role, false), "admin:access")).toBe(false);
    }
  });

  it("denies unknown roles", () => {
    expect(hasPermission({ role: "toString" as never, isActive: true }, "account:view")).toBe(false);
    expect(hasPermission({ role: "superuser" as never, isActive: true }, "admin:access")).toBe(false);
  });
});
