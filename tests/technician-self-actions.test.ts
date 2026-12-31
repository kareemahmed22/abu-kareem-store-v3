import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
  service: {
    updateOwnTechnicianRecord: vi.fn(),
    cancelOwnTechnicianChangeRecord: vi.fn(),
    requestOwnTechnicianPhotoUploadRecord: vi.fn(),
    finalizeOwnTechnicianPhotoUploadRecord: vi.fn(),
    abandonOwnTechnicianPhotoUploadRecord: vi.fn(),
    deleteOwnTechnicianPhotoRecord: vi.fn(),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/auth/session", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/features/technician-self/service", () => ({
  ...mocks.service,
  technicianSelfMessages: {},
  getOwnTechnician: vi.fn(),
}));

import {
  abandonOwnTechnicianPhotoUpload,
  cancelOwnTechnicianChange,
  deleteOwnTechnicianPhoto,
  finalizeOwnTechnicianPhotoUpload,
  requestOwnTechnicianPhotoUpload,
  updateOwnTechnician,
} from "@/features/technician-self/actions";
import { initialTechnicianSelfFormState as initial } from "@/features/technician-self/types";

const DB = { marker: "db" };
const TECHNICIAN = { id: "00000000-0000-4000-8000-0000000000d3", role: "technician" };
const PATH = "00000000-0000-4000-8000-0000000000b1/00000000-0000-4000-8000-0000000000f1.jpg";

const calls = {
  update: () => updateOwnTechnician(initial, new FormData()),
  cancel: () => cancelOwnTechnicianChange(),
  request: () => requestOwnTechnicianPhotoUpload({ mime: "image/jpeg", size: 10 }),
  finalize: () => finalizeOwnTechnicianPhotoUpload({ path: PATH }),
  abandon: () => abandonOwnTechnicianPhotoUpload({ path: PATH }),
  remove: () => deleteOwnTechnicianPhoto(),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue(TECHNICIAN);
  mocks.createClient.mockResolvedValue(DB);
});

describe.each(Object.entries(calls))("action %s", (_name, run) => {
  it("stops at the technician permission check and never reaches the database", async () => {
    mocks.requirePermission.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(run()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.requirePermission).toHaveBeenCalledWith("technician:self", "/technician");
    expect(mocks.createClient).not.toHaveBeenCalled();
    for (const fn of Object.values(mocks.service)) expect(fn).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("updateOwnTechnician", () => {
  it("passes the actor id and revalidates only on success", async () => {
    mocks.service.updateOwnTechnicianRecord.mockResolvedValueOnce({ status: "error" });
    await calls.update();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();

    mocks.service.updateOwnTechnicianRecord.mockResolvedValueOnce({ status: "success" });
    await calls.update();
    expect(mocks.service.updateOwnTechnicianRecord).toHaveBeenCalledWith(
      DB,
      TECHNICIAN.id,
      expect.any(FormData),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/technician");
    // Nothing is published by a proposal, so the directory is not revalidated.
    expect(mocks.revalidatePath).not.toHaveBeenCalledWith("/technicians", "layout");
  });

  it("cancels the pending proposal through the service", async () => {
    mocks.service.cancelOwnTechnicianChangeRecord.mockResolvedValue({ status: "success" });
    await calls.cancel();
    expect(mocks.service.cancelOwnTechnicianChangeRecord).toHaveBeenCalledWith(DB, TECHNICIAN.id);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/technician");
  });
});

describe("photo actions", () => {
  it("resolve the record from the actor id, never from the browser", async () => {
    mocks.service.requestOwnTechnicianPhotoUploadRecord.mockResolvedValue({ ok: true });
    await calls.request();
    expect(mocks.service.requestOwnTechnicianPhotoUploadRecord).toHaveBeenCalledWith(
      DB,
      TECHNICIAN.id,
      { mime: "image/jpeg", size: 10 },
    );

    mocks.service.abandonOwnTechnicianPhotoUploadRecord.mockResolvedValue({ status: "success" });
    await calls.abandon();
    expect(mocks.service.abandonOwnTechnicianPhotoUploadRecord).toHaveBeenCalledWith(
      DB,
      TECHNICIAN.id,
      { path: PATH },
    );
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("revalidate after a saved or deleted photo, not after a failure", async () => {
    mocks.service.finalizeOwnTechnicianPhotoUploadRecord.mockResolvedValueOnce({
      status: "error",
    });
    await calls.finalize();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();

    mocks.service.finalizeOwnTechnicianPhotoUploadRecord.mockResolvedValueOnce({
      status: "success",
    });
    await calls.finalize();
    expect(mocks.service.finalizeOwnTechnicianPhotoUploadRecord).toHaveBeenCalledWith(
      DB,
      TECHNICIAN.id,
      { path: PATH },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/technician");

    vi.clearAllMocks();
    mocks.requirePermission.mockResolvedValue(TECHNICIAN);
    mocks.createClient.mockResolvedValue(DB);
    mocks.service.deleteOwnTechnicianPhotoRecord.mockResolvedValue({ status: "success" });
    await calls.remove();
    expect(mocks.service.deleteOwnTechnicianPhotoRecord).toHaveBeenCalledWith(DB, TECHNICIAN.id);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/technician");
  });
});
