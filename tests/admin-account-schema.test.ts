import { describe, expect, it } from "vitest";

import {
  accountFieldMessages,
  parseAccountAccessForm,
  parseGrantAdminForm,
} from "@/features/admin-accounts/schema";

describe("parseGrantAdminForm", () => {
  it("normalises the email", () => {
    expect(parseGrantAdminForm({ email: "  Helper@Example.COM " })).toMatchObject({
      ok: true,
      email: "helper@example.com",
    });
  });

  it("requires a valid email and echoes the input", () => {
    expect(parseGrantAdminForm({ email: "" })).toMatchObject({
      ok: false,
      fieldErrors: { email: accountFieldMessages.emailRequired },
    });
    expect(parseGrantAdminForm({ email: "not-an-email" })).toMatchObject({
      ok: false,
      fieldErrors: { email: accountFieldMessages.emailInvalid },
      values: { email: "not-an-email" },
    });
  });
});

describe("parseAccountAccessForm", () => {
  it("accepts admin/customer with an explicit activation", () => {
    expect(parseAccountAccessForm({ role: "admin", isActive: "true" })).toMatchObject({
      ok: true,
      role: "admin",
      isActive: true,
    });
    expect(parseAccountAccessForm({ role: "customer", isActive: "false" })).toMatchObject({
      ok: true,
      role: "customer",
      isActive: false,
    });
  });

  it("never accepts the owner role from the app", () => {
    expect(parseAccountAccessForm({ role: "owner", isActive: "true" })).toMatchObject({
      ok: false,
      fieldErrors: { role: accountFieldMessages.roleInvalid },
    });
  });

  it("rejects missing activation", () => {
    expect(parseAccountAccessForm({ role: "admin", isActive: "" })).toMatchObject({
      ok: false,
      fieldErrors: { isActive: accountFieldMessages.activeInvalid },
    });
  });
});
