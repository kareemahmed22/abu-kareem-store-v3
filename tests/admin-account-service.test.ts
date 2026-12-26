import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  accountAdminMessages as messages,
  grantAdminRecord,
  listAdminAccounts,
  setAccountAccessRecord,
} from "@/features/admin-accounts/service";

const OWNER = "00000000-0000-4000-8000-0000000000c1";
const TARGET = "00000000-0000-4000-8000-0000000000c3";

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
      },
    ]);
    expect(rpc).toHaveBeenCalledWith("list_accounts");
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

  it("maps owner and self refusals", async () => {
    const self = fakeDb({ error: { code: "42501", message: "cannot_modify_self" } });
    await expect(
      grantAdminRecord(self.db, OWNER, form({ email: "owner@example.com" })),
    ).resolves.toMatchObject({ status: "error", message: messages.self });

    const forbidden = fakeDb({ error: { code: "42501", message: "owner_required" } });
    await expect(
      grantAdminRecord(forbidden.db, OWNER, form({ email: "a@example.com" })),
    ).resolves.toMatchObject({ status: "error", message: messages.forbidden });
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
    ).resolves.toMatchObject({ status: "error", message: messages.notFound });
    const state = await setAccountAccessRecord(
      db,
      OWNER,
      TARGET,
      form({ role: "owner", isActive: "true" }),
    );
    expect(state.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps modifying another owner", async () => {
    const { db } = fakeDb({ error: { code: "42501", message: "cannot_modify_owner" } });
    await expect(
      setAccountAccessRecord(db, OWNER, TARGET, form({ role: "admin", isActive: "true" })),
    ).resolves.toMatchObject({ status: "error", message: messages.owner });
  });
});
