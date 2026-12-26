import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  createTechnicianRecord,
  deleteTechnicianRecord,
  technicianAdminMessages as messages,
  updateTechnicianRecord,
} from "@/features/admin-technicians/service";

import { makeFakeDb } from "./helpers/fake-db";

const ID = "00000000-0000-4000-8000-0000000000b1";
const form = (values: Record<string, string> = {}) => {
  const data = new FormData();
  const base: Record<string, string> = {
    name: "أحمد علي",
    slug: "",
    phone: "01012345678",
    whatsapp: "",
    description: "",
    specialties: "استقبال القنوات",
    serviceAreas: "القاهرة",
    sortOrder: "",
    status: "draft",
    active: "active",
  };
  for (const [key, value] of Object.entries({ ...base, ...values })) data.set(key, value);
  return data;
};
const existing = (over: Record<string, unknown> = {}) => ({
  id: ID,
  name: "قديم",
  slug: "old",
  phone: "01012345678",
  whatsapp: null,
  description: null,
  specialties: ["a"],
  service_areas: ["b"],
  is_active: true,
  is_published: false,
  sort_order: 0,
  ...over,
});

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => undefined));

describe("createTechnicianRecord", () => {
  it("creates a draft, active technician with the parsed values", async () => {
    const { db, tables } = makeFakeDb();
    const result = await createTechnicianRecord(db, form({ phone: "+201012345678", whatsapp: "01112345678" }));
    expect(result.ok).toBe(true);
    expect(tables.technicians).toHaveLength(1);
    expect(tables.technicians![0]).toMatchObject({
      name: "أحمد علي",
      phone: "01012345678",
      whatsapp: "01112345678",
      specialties: ["استقبال القنوات"],
      service_areas: ["القاهرة"],
      is_published: false,
      is_active: true,
      sort_order: 0,
    });
  });

  it("generates a valid slug even when the name is Arabic only", async () => {
    const { db, tables } = makeFakeDb();
    await createTechnicianRecord(db, form());
    expect(tables.technicians![0]!.slug).toBe("technician");
  });

  it("generates a different slug when the base is taken, instead of failing", async () => {
    const { db, tables } = makeFakeDb({ technicians: [existing({ slug: "technician" })] });
    const result = await createTechnicianRecord(db, form());
    expect(result.ok).toBe(true);
    expect(tables.technicians).toHaveLength(2);
    expect(tables.technicians![1]!.slug).toMatch(/^technician-[0-9a-f]{4}$/);
  });

  it("uses a typed slug as given and reports a duplicate instead of changing it", async () => {
    const { db, tables } = makeFakeDb({ technicians: [existing({ slug: "ahmed" })] });
    const result = await createTechnicianRecord(db, form({ slug: "ahmed" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.state.fieldErrors?.slug).toBe(messages.slugTaken);
    expect(tables.technicians).toHaveLength(1);
  });

  it("writes nothing when validation fails, and returns the typed values", async () => {
    const { db, tables } = makeFakeDb();
    const result = await createTechnicianRecord(db, form({ name: "", phone: "12" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.state.fieldErrors).toMatchObject({ name: expect.any(String), phone: expect.any(String) });
    expect(result.state.values?.phone).toBe("12");
    expect(tables.technicians).toHaveLength(0);
  });

  it("shows a generic message and logs no request data when the database fails", async () => {
    const { db } = makeFakeDb({ failInsert: "technicians" });
    const result = await createTechnicianRecord(db, form({ phone: "01099999999" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.state.message).toBe(messages.generic);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("01099999999");
  });
});

describe("updateTechnicianRecord", () => {
  it("updates every editable field, including publish, deactivate and order", async () => {
    const { db, tables } = makeFakeDb({ technicians: [existing()] });
    const state = await updateTechnicianRecord(
      db,
      ID,
      form({ name: "جديد", slug: "new-slug", status: "published", active: "inactive", sortOrder: "4", whatsapp: "01112345678", description: "نبذة" }),
    );
    expect(state.status).toBe("success");
    expect(tables.technicians![0]).toMatchObject({
      name: "جديد",
      slug: "new-slug",
      is_published: true,
      is_active: false,
      sort_order: 4,
      whatsapp: "01112345678",
      description: "نبذة",
    });
  });

  it("keeps the current slug when the field is blank", async () => {
    const { db, tables } = makeFakeDb({ technicians: [existing()] });
    await updateTechnicianRecord(db, ID, form({ slug: "" }));
    expect(tables.technicians![0]!.slug).toBe("old");
  });

  it("clears an optional field when it is emptied", async () => {
    const { db, tables } = makeFakeDb({ technicians: [existing({ whatsapp: "01112345678", description: "x" })] });
    await updateTechnicianRecord(db, ID, form());
    expect(tables.technicians![0]).toMatchObject({ whatsapp: null, description: null });
  });

  it("refuses a slug used by another technician and changes nothing", async () => {
    const other = existing({ id: "00000000-0000-4000-8000-0000000000b2", slug: "taken" });
    const { db, tables } = makeFakeDb({ technicians: [existing(), other] });
    const state = await updateTechnicianRecord(db, ID, form({ slug: "taken", name: "Changed" }));
    expect(state.status).toBe("error");
    expect(state.fieldErrors?.slug).toBe(messages.slugTaken);
    expect(tables.technicians![0]!.name).toBe("قديم");
  });

  it("writes nothing for invalid input", async () => {
    const { db, calls } = makeFakeDb({ technicians: [existing()] });
    const state = await updateTechnicianRecord(db, ID, form({ phone: "bad" }));
    expect(state.status).toBe("error");
    expect(calls).toEqual([]);
  });

  it("reports a missing or malformed id instead of claiming success", async () => {
    const { db } = makeFakeDb({ technicians: [existing()] });
    expect((await updateTechnicianRecord(db, "00000000-0000-4000-8000-0000000000ff", form())).message).toBe(messages.notFound);
    expect((await updateTechnicianRecord(db, "not-a-uuid", form())).message).toBe(messages.notFound);
  });

  it("reports a database failure without saying it was saved", async () => {
    const { db } = makeFakeDb({ technicians: [existing()], failUpdate: "technicians" });
    const state = await updateTechnicianRecord(db, ID, form());
    expect(state.status).toBe("error");
    expect(state.message).toBe(messages.generic);
  });
});

describe("deleteTechnicianRecord", () => {
  it("needs the confirmation", async () => {
    const { db, tables } = makeFakeDb({ technicians: [existing()] });
    const state = await deleteTechnicianRecord(db, ID, false);
    expect(state.message).toBe(messages.confirmDelete);
    expect(tables.technicians).toHaveLength(1);
  });

  it("deletes a confirmed, unpublished technician", async () => {
    const { db, tables } = makeFakeDb({ technicians: [existing()] });
    const state = await deleteTechnicianRecord(db, ID, true);
    expect(state.status).toBe("success");
    expect(tables.technicians).toHaveLength(0);
  });

  it("refuses to delete a published technician", async () => {
    const { db, tables } = makeFakeDb({ technicians: [existing({ is_published: true })] });
    const state = await deleteTechnicianRecord(db, ID, true);
    expect(state.message).toBe(messages.deletePublished);
    expect(tables.technicians).toHaveLength(1);
  });

  it("reports a missing technician, a bad id, and lookup or delete failures", async () => {
    const empty = makeFakeDb();
    expect((await deleteTechnicianRecord(empty.db, ID, true)).message).toBe(messages.notFound);
    expect((await deleteTechnicianRecord(empty.db, "nope", true)).message).toBe(messages.notFound);

    const lookup = makeFakeDb({ technicians: [existing()], failSelect: "technicians" });
    expect((await deleteTechnicianRecord(lookup.db, ID, true)).message).toBe(messages.generic);
    expect(lookup.tables.technicians).toHaveLength(1);

    const remove = makeFakeDb({ technicians: [existing()], failDelete: "technicians" });
    const state = await deleteTechnicianRecord(remove.db, ID, true);
    expect(state.status).toBe("error");
    expect(remove.tables.technicians).toHaveLength(1);
  });
});
