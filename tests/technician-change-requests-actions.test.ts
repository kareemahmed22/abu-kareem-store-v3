import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionState: vi.fn(),
  requirePermission: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
  service: {
    listPendingChanges: vi.fn(),
    reviewTechnicianChangeRecord: vi.fn(),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/auth/session", () => ({
  getSessionState: mocks.getSessionState,
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/features/technician-change-requests/service", () => mocks.service);

import {
  getOwnerTechnicianNotifications,
  reviewTechnicianChange,
} from "@/features/technician-change-requests/actions";

const DB = { marker: "db" };
const REQUEST = "00000000-0000-4000-8000-0000000000e1";
const owner = {
  status: "active",
  user: { id: "owner-id", email: null, fullName: null, role: "owner", isActive: true },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.createClient.mockResolvedValue(DB);
  mocks.requirePermission.mockResolvedValue(owner.user);
});

describe("getOwnerTechnicianNotifications", () => {
  it("answers owner:false to visitors and non-owners without touching the database", async () => {
    for (const session of [
      { status: "anonymous" },
      { status: "unconfigured" },
      { ...owner, user: { ...owner.user, role: "admin" } },
      { ...owner, user: { ...owner.user, role: "technician" } },
      { ...owner, user: { ...owner.user, isActive: false } },
    ]) {
      mocks.getSessionState.mockResolvedValue(session);
      await expect(getOwnerTechnicianNotifications()).resolves.toEqual({
        owner: false,
        requests: [],
      });
    }
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.service.listPendingChanges).not.toHaveBeenCalled();
  });

  it("returns the pending requests to the active owner", async () => {
    mocks.getSessionState.mockResolvedValue(owner);
    mocks.service.listPendingChanges.mockResolvedValue([{ id: REQUEST }]);
    await expect(getOwnerTechnicianNotifications()).resolves.toEqual({
      owner: true,
      requests: [{ id: REQUEST }],
    });
    expect(mocks.service.listPendingChanges).toHaveBeenCalledWith(DB);
  });

  it("still shows the bell, empty, when the list cannot be loaded", async () => {
    mocks.getSessionState.mockResolvedValue(owner);
    mocks.service.listPendingChanges.mockRejectedValue(new Error("down"));
    await expect(getOwnerTechnicianNotifications()).resolves.toEqual({
      owner: true,
      requests: [],
    });
  });
});

describe("reviewTechnicianChange", () => {
  it("stops at the owner permission check and never reaches the database", async () => {
    mocks.requirePermission.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(reviewTechnicianChange(REQUEST, "approve")).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.requirePermission).toHaveBeenCalledWith("technician-changes:review", "/admin");
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.service.reviewTechnicianChangeRecord).not.toHaveBeenCalled();
  });

  it("approves through the service and revalidates the directory", async () => {
    mocks.service.reviewTechnicianChangeRecord.mockResolvedValue({ status: "success" });
    await reviewTechnicianChange(REQUEST, "approve");
    expect(mocks.service.reviewTechnicianChangeRecord).toHaveBeenCalledWith(DB, REQUEST, "approve");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/technicians", "layout");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/technicians");
  });

  it("does not revalidate when the review fails", async () => {
    mocks.service.reviewTechnicianChangeRecord.mockResolvedValue({ status: "error" });
    await reviewTechnicianChange(REQUEST, "reject");
    expect(mocks.service.reviewTechnicianChangeRecord).toHaveBeenCalledWith(DB, REQUEST, "reject");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
