import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  service: {
    technicianAdminMessages: {
      createdLinked: "تمت إضافة الفني وربط حسابه، وبقى دوره فني على طول.",
      createdPending: "تمت إضافة الفني، وإيميله محفوظ كربط معلّق.",
      createdNone: "تمت إضافة الفني من غير حساب.",
    },
    createTechnicianRecord: vi.fn(),
    updateTechnicianRecord: vi.fn(),
    deleteTechnicianRecord: vi.fn(),
    setTechnicianPublishedRecord: vi.fn(),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/auth/session", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => {
    mocks.redirect(...args);
    throw new Error("NEXT_REDIRECT");
  },
}));
vi.mock("@/features/admin-technicians/service", () => mocks.service);

import {
  createTechnician,
  deleteTechnician,
  setTechnicianVisibility,
  updateTechnician,
} from "@/features/admin-technicians/actions";
import { initialTechnicianFormState as initial } from "@/features/admin-technicians/types";

const DB = { marker: "db" };
const ID = "00000000-0000-4000-8000-0000000000b1";
const data = (values: Record<string, string> = {}) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
};
const calls = {
  create: () => createTechnician(initial, data()),
  update: () => updateTechnician(ID, initial, data()),
  remove: () => deleteTechnician(ID, initial, data({ confirm: "yes" })),
  hide: () => setTechnicianVisibility(ID, false),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue(undefined);
  mocks.createClient.mockResolvedValue(DB);
});

describe.each(Object.entries(calls))("action %s", (_name, run) => {
  it("stops at the server-side permission check and never reaches the database", async () => {
    mocks.requirePermission.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(run()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.requirePermission).toHaveBeenCalledWith("technicians:manage", "/admin");
    expect(mocks.createClient).not.toHaveBeenCalled();
    for (const fn of Object.values(mocks.service)) {
      if (typeof fn === "function") expect(fn).not.toHaveBeenCalled();
    }
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("createTechnician", () => {
  it("returns validation errors without redirecting or revalidating", async () => {
    const state = { status: "error", fieldErrors: { name: "x" } };
    mocks.service.createTechnicianRecord.mockResolvedValue({ ok: false, state });
    await expect(createTechnician(initial, data())).resolves.toBe(state);
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("revalidates and returns the new id with its link outcome for the photo step", async () => {
    mocks.service.createTechnicianRecord.mockResolvedValue({
      ok: true,
      id: ID,
      linkStatus: "pending",
    });
    const state = await createTechnician(initial, data());
    expect(mocks.service.createTechnicianRecord).toHaveBeenCalledWith(DB, expect.any(FormData));
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/technicians");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/admin/technicians/${ID}`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/technicians", "layout");
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "success", technicianId: ID, linkStatus: "pending" });
    expect(state.message).toContain("ربط معلّق");
  });
});

describe("updateTechnician", () => {
  it("revalidates only on success", async () => {
    mocks.service.updateTechnicianRecord.mockResolvedValueOnce({ status: "error" });
    await updateTechnician(ID, initial, data());
    expect(mocks.revalidatePath).not.toHaveBeenCalled();

    mocks.service.updateTechnicianRecord.mockResolvedValueOnce({ status: "success" });
    await updateTechnician(ID, initial, data());
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/admin/technicians/${ID}`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/technicians", "layout");
  });
});

describe("deleteTechnician", () => {
  it("passes the missing confirmation through and does not redirect when the service refuses", async () => {
    mocks.service.deleteTechnicianRecord.mockResolvedValue({ status: "error" });
    await deleteTechnician(ID, initial, data());
    expect(mocks.service.deleteTechnicianRecord).toHaveBeenCalledWith(DB, ID, false);
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("redirects to the list after a confirmed delete", async () => {
    mocks.service.deleteTechnicianRecord.mockResolvedValue({ status: "success" });
    await expect(deleteTechnician(ID, initial, data({ confirm: "yes" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.service.deleteTechnicianRecord).toHaveBeenCalledWith(DB, ID, true);
    expect(mocks.redirect).toHaveBeenCalledWith("/admin/technicians?deleted=1");
  });
});


describe("setTechnicianVisibility", () => {
  it("hides, revalidates and lands on the list with the hidden message", async () => {
    mocks.service.setTechnicianPublishedRecord.mockResolvedValue({ status: "success" });
    await expect(setTechnicianVisibility(ID, false)).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.service.setTechnicianPublishedRecord).toHaveBeenCalledWith(DB, ID, false);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/technicians", "layout");
    expect(mocks.redirect).toHaveBeenCalledWith("/admin/technicians?hidden=1");
  });

  it("shows again, and does not redirect when the service refuses", async () => {
    mocks.service.setTechnicianPublishedRecord.mockResolvedValueOnce({ status: "success" });
    await expect(setTechnicianVisibility(ID, true)).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/admin/technicians?shown=1");

    mocks.service.setTechnicianPublishedRecord.mockResolvedValueOnce({ status: "error" });
    await setTechnicianVisibility(ID, false);
    expect(mocks.redirect).toHaveBeenCalledTimes(1);
  });
});

describe("returning to the public directory (inline card controls)", () => {
  it("lands back on /technicians after hide, show and delete from a card", async () => {
    mocks.service.setTechnicianPublishedRecord.mockResolvedValue({ status: "success" });
    await expect(
      setTechnicianVisibility(ID, false, initial, data({ returnTo: "/technicians" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/technicians?hidden=1");

    await expect(
      setTechnicianVisibility(ID, true, initial, data({ returnTo: "/technicians" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/technicians?shown=1");

    mocks.service.deleteTechnicianRecord.mockResolvedValue({ status: "success" });
    await expect(
      deleteTechnician(ID, initial, data({ confirm: "yes", returnTo: "/technicians" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/technicians?deleted=1");
  });

  it("ignores a tampered returnTo and lands on the admin list", async () => {
    mocks.service.setTechnicianPublishedRecord.mockResolvedValue({ status: "success" });
    await expect(
      setTechnicianVisibility(ID, false, initial, data({ returnTo: "https://evil.example" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/admin/technicians?hidden=1");

    mocks.service.deleteTechnicianRecord.mockResolvedValue({ status: "success" });
    await expect(
      deleteTechnician(ID, initial, data({ confirm: "yes", returnTo: "//evil.example" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/admin/technicians?deleted=1");
  });
});
