import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
  service: {
    grantAdminRecord: vi.fn(),
    grantTechnicianRecord: vi.fn(),
    setAccountAccessRecord: vi.fn(),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/auth/session", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/features/admin-accounts/service", () => mocks.service);

import { grantAdmin, grantTechnician, updateAccountAccess } from "@/features/admin-accounts/actions";
import { initialAccountFormState as initial } from "@/features/admin-accounts/types";

const DB = { marker: "db" };
const OWNER = { id: "00000000-0000-4000-8000-0000000000c1", role: "owner" };
const TARGET = "00000000-0000-4000-8000-0000000000c3";
const data = (values: Record<string, string> = {}) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
};
const calls = {
  grant: () => grantAdmin(initial, data({ email: "a@example.com" })),
  grantTechnician: () =>
    grantTechnician(
      initial,
      data({ email: "a@example.com", technicianId: "00000000-0000-4000-8000-0000000000b1" }),
    ),
  update: () => updateAccountAccess(TARGET, initial, data({ role: "admin", isActive: "true" })),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue(OWNER);
  mocks.createClient.mockResolvedValue(DB);
});

describe.each(Object.entries(calls))("action %s", (_name, run) => {
  it("stops at the owner permission check and never reaches the database", async () => {
    mocks.requirePermission.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(run()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.requirePermission).toHaveBeenCalledWith("accounts:manage", "/admin");
    expect(mocks.createClient).not.toHaveBeenCalled();
    for (const fn of Object.values(mocks.service)) expect(fn).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("grantAdmin", () => {
  it("revalidates only on success and passes the actor id", async () => {
    mocks.service.grantAdminRecord.mockResolvedValueOnce({ status: "error" });
    await grantAdmin(initial, data());
    expect(mocks.revalidatePath).not.toHaveBeenCalled();

    mocks.service.grantAdminRecord.mockResolvedValueOnce({ status: "success" });
    await grantAdmin(initial, data());
    expect(mocks.service.grantAdminRecord).toHaveBeenCalledWith(DB, OWNER.id, expect.any(FormData));
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/accounts");
  });
});

describe("grantTechnician", () => {
  it("revalidates only on success and passes the actor id", async () => {
    mocks.service.grantTechnicianRecord.mockResolvedValueOnce({ status: "error" });
    await grantTechnician(initial, data());
    expect(mocks.revalidatePath).not.toHaveBeenCalled();

    mocks.service.grantTechnicianRecord.mockResolvedValueOnce({ status: "success" });
    await grantTechnician(initial, data());
    expect(mocks.service.grantTechnicianRecord).toHaveBeenCalledWith(
      DB,
      OWNER.id,
      expect.any(FormData),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/accounts");
  });
});

describe("updateAccountAccess", () => {
  it("revalidates only on success and passes actor and target ids", async () => {
    mocks.service.setAccountAccessRecord.mockResolvedValueOnce({ status: "error" });
    await updateAccountAccess(TARGET, initial, data());
    expect(mocks.revalidatePath).not.toHaveBeenCalled();

    mocks.service.setAccountAccessRecord.mockResolvedValueOnce({ status: "success" });
    await updateAccountAccess(TARGET, initial, data());
    expect(mocks.service.setAccountAccessRecord).toHaveBeenCalledWith(
      DB,
      OWNER.id,
      TARGET,
      expect.any(FormData),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/accounts");
  });
});
