import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  isSupabaseConfigured: vi.fn(),
  result: { data: null, error: null } as { data: unknown; error: { code?: string; message: string } | null },
  calls: [] as Array<{ method: string; args: unknown[] }>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/supabase/env", () => ({ isSupabaseConfigured: mocks.isSupabaseConfigured }));

import {
  getTechnicianBySlug,
  getTechnicians,
  getTechniciansForManager,
} from "@/features/technicians/data";

function makeQuery() {
  const record = (method: string) => (...args: unknown[]) => {
    mocks.calls.push({ method, args });
    return query;
  };
  const query = {
    select: record("select"),
    eq: record("eq"),
    order: record("order"),
    maybeSingle: record("maybeSingle"),
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(mocks.result).then(resolve, reject),
  };
  return query;
}

const row = {
  id: "id-1",
  slug: "ahmed",
  name: "أحمد",
  phone: "01012345678",
  whatsapp: null,
  description: null,
  specialties: ["a"],
  service_areas: ["b"],
  photo_path: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.calls.length = 0;
  mocks.isSupabaseConfigured.mockReturnValue(true);
  mocks.result = { data: [row], error: null };
  mocks.createClient.mockResolvedValue({ from: (table: string) => (mocks.calls.push({ method: "from", args: [table] }), makeQuery()) });
});

describe("getTechnicians", () => {
  it("reads only published, active rows, in display order, with an explicit column list", async () => {
    await getTechnicians();
    const eqs = mocks.calls.filter((call) => call.method === "eq").map((call) => call.args);
    expect(eqs).toEqual(expect.arrayContaining([["is_published", true], ["is_active", true]]));
    expect(mocks.calls.find((call) => call.method === "from")?.args).toEqual(["technicians"]);
    expect(mocks.calls.filter((call) => call.method === "order").map((call) => call.args[0])).toEqual(["sort_order", "name"]);
    const select = String(mocks.calls.find((call) => call.method === "select")?.args[0]);
    expect(select).not.toContain("*");
    expect(select).not.toMatch(/is_published|is_active|created_at|updated_at/);
  });

  it("maps rows to the public shape", async () => {
    await expect(getTechnicians()).resolves.toEqual([
      { id: "id-1", slug: "ahmed", name: "أحمد", phone: "01012345678", whatsapp: null, description: null, specialties: ["a"], serviceAreas: ["b"], photoUrl: null },
    ]);
  });

  it("returns an empty list when there are none, and when Supabase is not configured", async () => {
    mocks.result = { data: [], error: null };
    await expect(getTechnicians()).resolves.toEqual([]);
    mocks.isSupabaseConfigured.mockReturnValue(false);
    await expect(getTechnicians()).resolves.toEqual([]);
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
  });

  it("throws on a database error, so a failure never looks like an empty directory", async () => {
    mocks.result = { data: null, error: { code: "XX000", message: "boom" } };
    await expect(getTechnicians()).rejects.toThrow("Could not load technicians");
  });
});

describe("getTechnicianBySlug", () => {
  it("filters by slug and by the published and active flags", async () => {
    mocks.result = { data: row, error: null };
    await expect(getTechnicianBySlug("ahmed")).resolves.toMatchObject({ slug: "ahmed", serviceAreas: ["b"] });
    const eqs = mocks.calls.filter((call) => call.method === "eq").map((call) => call.args);
    expect(eqs).toEqual(expect.arrayContaining([["slug", "ahmed"], ["is_published", true], ["is_active", true]]));
  });

  it("returns null when nothing matches, and throws on an error", async () => {
    mocks.result = { data: null, error: null };
    await expect(getTechnicianBySlug("x")).resolves.toBeNull();
    mocks.result = { data: null, error: { message: "boom" } };
    await expect(getTechnicianBySlug("x")).rejects.toThrow();
  });
});

describe("getTechniciansForManager", () => {
  it("reads every technician with the visibility flags, no published/active filter", async () => {
    mocks.result = {
      data: [
        { ...row, is_published: true, is_active: true },
        { ...row, id: "id-2", slug: "hidden", is_published: false, is_active: true },
        { ...row, id: "id-3", slug: "off", is_published: true, is_active: false },
      ],
      error: null,
    };
    const technicians = await getTechniciansForManager();
    expect(mocks.calls.filter((call) => call.method === "eq")).toEqual([]);
    const select = String(mocks.calls.find((call) => call.method === "select")?.args[0]);
    expect(select).not.toContain("*");
    expect(select).toContain("is_published");
    expect(select).toContain("is_active");
    expect(select).not.toMatch(/pending_email|profile_id|created_at|updated_at/);
    expect(technicians.map((t) => [t.slug, t.isPublished, t.isActive])).toEqual([
      ["ahmed", true, true],
      ["hidden", false, true],
      ["off", true, false],
    ]);
  });

  it("throws on a database error and returns [] when unconfigured", async () => {
    mocks.result = { data: null, error: { code: "XX000", message: "boom" } };
    await expect(getTechniciansForManager()).rejects.toThrow("Could not load technicians");
    mocks.isSupabaseConfigured.mockReturnValue(false);
    await expect(getTechniciansForManager()).resolves.toEqual([]);
  });
});
