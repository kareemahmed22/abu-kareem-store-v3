import { describe, expect, it } from "vitest";

import {
  accountFieldMessages,
  parseAccountAccessForm,
  parseGrantAdminForm,
  parseGrantTechnicianForm,
} from "@/features/admin-accounts/schema";

const TECHNICIAN_ID = "00000000-0000-4000-8000-0000000000b1";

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

describe("parseGrantTechnicianForm", () => {
  it("normalises the email and keeps the chosen record", () => {
    expect(
      parseGrantTechnicianForm({ email: " Tech@Example.COM ", technicianId: TECHNICIAN_ID }),
    ).toMatchObject({ ok: true, email: "tech@example.com", technicianId: TECHNICIAN_ID });
  });

  it("requires a valid email and a chosen record", () => {
    expect(parseGrantTechnicianForm({ email: "", technicianId: "" })).toMatchObject({
      ok: false,
      fieldErrors: {
        email: accountFieldMessages.emailRequired,
        technicianId: accountFieldMessages.technicianRequired,
      },
    });
    expect(parseGrantTechnicianForm({ email: "a@example.com", technicianId: "nope" })).toMatchObject({
      ok: false,
      fieldErrors: { technicianId: accountFieldMessages.technicianInvalid },
    });
  });
});

describe("parseAccountAccessForm", () => {
  it("accepts admin/technician/customer with an explicit activation", () => {
    expect(parseAccountAccessForm({ role: "technician", isActive: "true" })).toMatchObject({
      ok: true,
      role: "technician",
      isActive: true,
    });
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

  it("never accepts the owner or staff role from the app", () => {
    for (const role of ["owner", "staff"]) {
      expect(parseAccountAccessForm({ role, isActive: "true" })).toMatchObject({
        ok: false,
        fieldErrors: { role: accountFieldMessages.roleInvalid },
      });
    }
  });

  it("rejects missing activation", () => {
    expect(parseAccountAccessForm({ role: "admin", isActive: "" })).toMatchObject({
      ok: false,
      fieldErrors: { isActive: accountFieldMessages.activeInvalid },
    });
  });
});
