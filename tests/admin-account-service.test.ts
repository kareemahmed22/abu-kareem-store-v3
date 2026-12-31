import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  accountAdminMessages as messages,
  grantAdminRecord,
  grantTechnicianRecord,
  listAdminAccounts,
  setAccountAccessRecord,
} from "@/features/admin-accounts/service";

const OWNER = "00000000-0000-4000-8000-0000000000c1";
const TARGET = "00000000-0000-4000-8000-0000000000c3";
const TECHNICIAN_ID = "00000000-0000-4000-8000-0000000000b1";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

function fakeDb(result: { data?: unknown; error?: unknown } = {}) {
  const rpc = vi.fn(async () => ({ data: result.data ?? null, error: result.error ?? null }));
  return { db: { rpc } as never, rpc };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("listAdminAccounts", () => {
  it("maps RPC rows to accounts", async () => {
    const { db, rpc } = fakeDb({
      data: [
        {
          id: OWNER,
          email: "owner@example.com",
          full_name: "المالك",
          role: "owner",
          is_active: true,
          created_at: "2026-12-26T00:00:00Z",
          technician_id: null,
          technician_name: null,
        },
        {
          id: TARGET,
          email: "tech@example.com",
          full_name: "أحمد الفني",
          role: "technician",
          is_active: true,
          created_at: "2026-12-27T00:00:00Z",
          technician_id: TECHNICIAN_ID,
          technician_name: "أحمد علي",
        },
      ],
    });
    await expect(listAdminAccounts(db)).resolves.toEqual([
      {
        id: OWNER,
        email: "owner@example.com",
        fullName: "المالك",
        role: "owner",
        isActive: true,
        createdAt: "2026-12-26T00:00:00Z",
        technicianId: null,
        technicianName: null,
      },
      {
        id: TARGET,
        email: "tech@example.com",
        fullName: "أحمد الفني",
        role: "technician",
        isActive: true,
        createdAt: "2026-12-27T00:00:00Z",
        technicianId: TECHNICIAN_ID,
        technicianName: "أحمد علي",
      },
    ]);
    expect(rpc).toHaveBeenCalledWith("list_accounts");
  });

  it("still maps rows from before the technician-accounts migration", async () => {
    const { db } = fakeDb({
      data: [
        {
          id: OWNER,
          email: "owner@example.com",
          full_name: null,
          role: "owner",
          is_active: true,
          created_at: "2026-12-26T00:00:00Z",
        },
      ],
    });
    await expect(listAdminAccounts(db)).resolves.toMatchObject([
      { technicianId: null, technicianName: null },
    ]);
  });

  it("throws on RPC errors and malformed rows", async () => {
    await expect(
      listAdminAccounts(fakeDb({ error: { code: "42501", message: "owner_required" } }).db),
    ).rejects.toThrow("Could not load accounts");
    await expect(listAdminAccounts(fakeDb({ data: [{ id: "x" }] }).db)).rejects.toThrow(
      "Could not load accounts",
    );
  });
});

describe("grantAdminRecord", () => {
  it("grants by normalised email", async () => {
    const { db, rpc } = fakeDb();
    const state = await grantAdminRecord(db, OWNER, form({ email: " Helper@Example.com " }));
    expect(state).toMatchObject({ status: "success", message: messages.granted });
    expect(rpc).toHaveBeenCalledWith("grant_admin_by_email", {
      target_email: "helper@example.com",
    });
  });

  it("validates before calling the RPC", async () => {
    const { db, rpc } = fakeDb();
    const state = await grantAdminRecord(db, OWNER, form({ email: "nope" }));
    expect(state.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps a missing account to an email field error without logging the email", async () => {
    const { db } = fakeDb({ error: { code: "P0002", message: "account_not_found" } });
    const state = await grantAdminRecord(db, OWNER, form({ email: "ghost@example.com" }));
    expect(state).toMatchObject({
      status: "error",
      fieldErrors: { email: messages.notFound },
    });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("ghost@example.com");
  });

  it("maps every refusal reason to its own message with a next step", async () => {
    const cases = [
      ["account_not_found", "P0002", { email: messages.notFound }],
      ["email_not_confirmed", "42501", { email: messages.emailNotConfirmed }],
      ["cannot_modify_self", "42501", { email: messages.self }],
      ["cannot_modify_owner", "42501", { email: messages.owner }],
      ["account_inactive", "42501", { email: messages.accountInactive }],
    ] as const;
    for (const [message, code, fieldErrors] of cases) {
      const { db } = fakeDb({ error: { code, message } });
      const state = await grantAdminRecord(db, OWNER, form({ email: "a@example.com" }));
      expect(state, message).toMatchObject({ status: "error", fieldErrors });
      expect(state.message, message).not.toBe(messages.generic);
    }

    const forbidden = fakeDb({ error: { code: "42501", message: "owner_required" } });
    await expect(
      grantAdminRecord(forbidden.db, OWNER, form({ email: "a@example.com" })),
    ).resolves.toMatchObject({ status: "error", message: messages.forbidden });
  });

  it("names a missing migration instead of the generic failure", async () => {
    for (const error of [
      { code: "PGRST202", message: "Could not find the function public.grant_admin_by_email" },
      { code: "42703", message: "column technicians.pending_email does not exist" },
    ]) {
      const { db } = fakeDb({ error });
      await expect(
        grantAdminRecord(db, OWNER, form({ email: "a@example.com" })),
      ).resolves.toMatchObject({ status: "error", message: messages.notActivated });
    }
  });

  it("keeps the generic message only for a truly unexpected error", async () => {
    const { db } = fakeDb({ error: { code: "XX000", message: "boom" } });
    await expect(
      grantAdminRecord(db, OWNER, form({ email: "a@example.com" })),
    ).resolves.toMatchObject({ status: "error", message: messages.generic });
  });
});

describe("grantTechnicianRecord", () => {
  it("grants by normalised email and chosen record", async () => {
    const { db, rpc } = fakeDb();
    const state = await grantTechnicianRecord(
      db,
      OWNER,
      form({ email: " Tech@Example.com ", technicianId: TECHNICIAN_ID }),
    );
    expect(state).toMatchObject({ status: "success", message: messages.technicianGranted });
    expect(rpc).toHaveBeenCalledWith("grant_technician_by_email", {
      target_email: "tech@example.com",
      target_technician_id: TECHNICIAN_ID,
    });
  });

  it("validates before calling the RPC", async () => {
    const { db, rpc } = fakeDb();
    const state = await grantTechnicianRecord(db, OWNER, form({ email: "a@example.com" }));
    expect(state.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps every refusal reason to the field that caused it", async () => {
    const cases = [
      ["technician_not_found", "P0002", { technicianId: messages.technicianNotFound }],
      ["technician_already_linked", "23505", { technicianId: messages.technicianLinked }],
      ["account_already_linked", "23505", { email: messages.accountLinked }],
      // A unique-constraint race names the constraint, not the guard reason.
      [
        'duplicate key value violates unique constraint "technicians_profile_id_key"',
        "23505",
        { email: messages.accountLinked },
      ],
      ["pending_email_taken", "23505", { email: messages.pendingEmailTaken }],
      [
        'duplicate key value violates unique constraint "technicians_pending_email_key"',
        "23505",
        { email: messages.pendingEmailTaken },
      ],
      ["account_not_found", "P0002", { email: messages.notFound }],
      ["email_not_confirmed", "42501", { email: messages.emailNotConfirmed }],
      ["cannot_modify_self", "42501", { email: messages.self }],
      ["cannot_modify_owner", "42501", { email: messages.owner }],
      ["account_is_admin", "42501", { email: messages.accountIsAdmin }],
      ["account_inactive", "42501", { email: messages.accountInactive }],
    ] as const;
    for (const [message, code, fieldErrors] of cases) {
      const { db } = fakeDb({ error: { code, message } });
      const state = await grantTechnicianRecord(
        db,
        OWNER,
        form({ email: "tech@example.com", technicianId: TECHNICIAN_ID }),
      );
      expect(state, message).toMatchObject({ status: "error", fieldErrors });
      expect(state.message, message).not.toBe(messages.generic);
    }
  });

  it("maps missing permission and a missing migration, generic only otherwise", async () => {
    const grant = (error: { code: string; message: string }) =>
      grantTechnicianRecord(
        fakeDb({ error }).db,
        OWNER,
        form({ email: "tech@example.com", technicianId: TECHNICIAN_ID }),
      );
    await expect(grant({ code: "42501", message: "owner_required" })).resolves.toMatchObject({
      status: "error",
      message: messages.forbidden,
    });
    await expect(
      grant({ code: "PGRST202", message: "Could not find the function public.grant_technician_by_email" }),
    ).resolves.toMatchObject({ status: "error", message: messages.notActivated });
    await expect(grant({ code: "XX000", message: "boom" })).resolves.toMatchObject({
      status: "error",
      message: messages.generic,
    });
  });
});

describe("setAccountAccessRecord", () => {
  it("sets role and activation through the RPC", async () => {
    const { db, rpc } = fakeDb();
    const state = await setAccountAccessRecord(
      db,
      OWNER,
      TARGET,
      form({ role: "customer", isActive: "false" }),
    );
    expect(state).toMatchObject({ status: "success", message: messages.saved });
    expect(rpc).toHaveBeenCalledWith("set_account_access", {
      target_id: TARGET,
      new_role: "customer",
      new_is_active: false,
    });
  });

  it("refuses self-modification before any RPC", async () => {
    const { db, rpc } = fakeDb();
    const state = await setAccountAccessRecord(
      db,
      OWNER,
      OWNER,
      form({ role: "customer", isActive: "false" }),
    );
    expect(state).toMatchObject({ status: "error", message: messages.self });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses bad ids and the owner role before any RPC", async () => {
    const { db, rpc } = fakeDb();
    await expect(
      setAccountAccessRecord(db, OWNER, "nope", form({ role: "admin", isActive: "true" })),
    ).resolves.toMatchObject({ status: "error", message: messages.accountGone });
    const state = await setAccountAccessRecord(
      db,
      OWNER,
      TARGET,
      form({ role: "owner", isActive: "true" }),
    );
    expect(state.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sets the technician role through the RPC when linked", async () => {
    const { db, rpc } = fakeDb();
    const state = await setAccountAccessRecord(
      db,
      OWNER,
      TARGET,
      form({ role: "technician", isActive: "false" }),
    );
    expect(state).toMatchObject({ status: "success", message: messages.saved });
    expect(rpc).toHaveBeenCalledWith("set_account_access", {
      target_id: TARGET,
      new_role: "technician",
      new_is_active: false,
    });
  });

  it("explains when the technician role has no linked record", async () => {
    const { db } = fakeDb({ error: { code: "42501", message: "technician_not_linked" } });
    await expect(
      setAccountAccessRecord(db, OWNER, TARGET, form({ role: "technician", isActive: "true" })),
    ).resolves.toMatchObject({ status: "error", message: messages.technicianNotLinked });
  });

  it("maps modifying another owner", async () => {
    const { db } = fakeDb({ error: { code: "42501", message: "cannot_modify_owner" } });
    await expect(
      setAccountAccessRecord(db, OWNER, TARGET, form({ role: "admin", isActive: "true" })),
    ).resolves.toMatchObject({ status: "error", message: messages.owner });
  });

  it("puts every refusal reason in the banner, where this form can show it", async () => {
    const access = (error: { code: string; message: string }) =>
      setAccountAccessRecord(
        fakeDb({ error }).db,
        OWNER,
        TARGET,
        form({ role: "admin", isActive: "true" }),
      );
    // No email field here: a missing account must not hide in a field error.
    const gone = await access({ code: "P0002", message: "account_not_found" });
    expect(gone).toMatchObject({ status: "error", message: messages.accountGone });
    expect(gone.fieldErrors?.email).toBeUndefined();
    await expect(access({ code: "42501", message: "cannot_modify_self" })).resolves.toMatchObject({
      status: "error",
      message: messages.self,
    });
    await expect(access({ code: "42501", message: "owner_role_sql_only" })).resolves.toMatchObject({
      status: "error",
      message: messages.owner,
    });
    await expect(access({ code: "42501", message: "owner_required" })).resolves.toMatchObject({
      status: "error",
      message: messages.forbidden,
    });
    await expect(
      access({ code: "PGRST202", message: "Could not find the function public.set_account_access" }),
    ).resolves.toMatchObject({ status: "error", message: messages.notActivated });
    await expect(access({ code: "XX000", message: "boom" })).resolves.toMatchObject({
      status: "error",
      message: messages.generic,
    });
    // An unmanageable role attaches to the role field the owner picked.
    await expect(access({ code: "42501", message: "role_not_manageable" })).resolves.toMatchObject({
      status: "error",
      fieldErrors: { role: messages.roleNotManageable },
    });
  });
});
