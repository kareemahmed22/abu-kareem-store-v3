import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  createTechnicianRecord,
  deleteTechnicianRecord,
  setTechnicianPublishedRecord,
  technicianAdminMessages as messages,
  updateTechnicianRecord,
} from "@/features/admin-technicians/service";

import { makeFakeDb, type FakeOptions } from "./helpers/fake-db";

const ID = "00000000-0000-4000-8000-0000000000b1";
const form = (values: Record<string, string> = {}) => {
  const data = new FormData();
  const base: Record<string, string> = {
    name: "أحمد علي",
    slug: "",
    email: "",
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
const ACCOUNT_ID = "00000000-0000-4000-8000-0000000000c1";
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

  it.each([
    ["an unpublished", false],
    ["a published", true],
  ])("deletes a confirmed %s technician, photo files first", async (_label, published) => {
    const photo = `${ID}/00000000-0000-4000-8000-0000000000f1.jpg`;
    const proposed = `${ID}/00000000-0000-4000-8000-0000000000f2.jpg`;
    const { db, tables, objects, calls } = makeFakeDb({
      technicians: [existing({ is_published: published, photo_path: photo })],
      technician_change_requests: [
        {
          id: "00000000-0000-4000-8000-0000000000e1",
          technician_id: ID,
          status: "pending",
          photo_change: "replace",
          new_photo_path: proposed,
        },
      ],
      objects: [photo, proposed],
    });
    const state = await deleteTechnicianRecord(db, ID, true);
    expect(state.status).toBe("success");
    expect(calls.indexOf("storage.remove 2")).toBeGreaterThanOrEqual(0);
    expect(calls.indexOf("storage.remove 2")).toBeLessThan(calls.indexOf("delete technicians"));
    expect(objects.size).toBe(0);
    expect(tables.technicians).toHaveLength(0);
    expect(tables.technician_change_requests).toHaveLength(0);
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


describe("setTechnicianPublishedRecord", () => {
  it("hides a published technician without touching anything else, and shows them again", async () => {
    const { db, tables } = makeFakeDb({
      technicians: [existing({ is_published: true, is_active: true, name: "أحمد" })],
    });
    expect(await setTechnicianPublishedRecord(db, ID, false)).toMatchObject({
      status: "success",
      message: messages.hidden,
    });
    expect(tables.technicians![0]).toMatchObject({ is_published: false, is_active: true, name: "أحمد" });

    expect(await setTechnicianPublishedRecord(db, ID, true)).toMatchObject({
      status: "success",
      message: messages.shown,
    });
    expect(tables.technicians![0]!.is_published).toBe(true);
  });

  it("reports a missing or malformed id instead of claiming success", async () => {
    const { db } = makeFakeDb({ technicians: [existing()] });
    expect((await setTechnicianPublishedRecord(db, "00000000-0000-4000-8000-0000000000ff", false)).message).toBe(
      messages.notFound,
    );
    expect((await setTechnicianPublishedRecord(db, "not-a-uuid", false)).message).toBe(messages.notFound);
  });
});

describe("createTechnicianRecord account link", () => {
  it("links a confirmed account immediately and grants the technician role", async () => {
    const { db, tables, accounts } = makeFakeDb({
      accounts: [{ id: ACCOUNT_ID, email: "tech@example.com" }],
    });
    const result = await createTechnicianRecord(db, form({ email: "Tech@Example.com" }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.linkStatus).toBe("linked");
    expect(tables.technicians![0]).toMatchObject({ profile_id: ACCOUNT_ID, pending_email: null });
    expect(accounts[0]).toMatchObject({ role: "technician", isActive: true });
  });

  it("saves an unregistered email as a pending link", async () => {
    const { db, tables } = makeFakeDb();
    const result = await createTechnicianRecord(db, form({ email: "new@example.com" }));
    expect(result.ok && result.linkStatus).toBe("pending");
    expect(tables.technicians![0]).toMatchObject({
      profile_id: null,
      pending_email: "new@example.com",
    });
  });

  it("keeps an unconfirmed account pending until it confirms", async () => {
    const { db, tables, accounts } = makeFakeDb({
      accounts: [{ id: ACCOUNT_ID, email: "tech@example.com", confirmed: false }],
    });
    const result = await createTechnicianRecord(db, form({ email: "tech@example.com" }));
    expect(result.ok && result.linkStatus).toBe("pending");
    expect(tables.technicians![0]!.pending_email).toBe("tech@example.com");
    expect(accounts[0]!.role).toBe("customer");
  });

  it("creates without an account when the email is blank", async () => {
    const { db, tables } = makeFakeDb();
    const result = await createTechnicianRecord(db, form());
    expect(result.ok && result.linkStatus).toBe("none");
    expect(tables.technicians![0]).toMatchObject({ profile_id: null, pending_email: null });
  });

  it("refuses an email pending on another record and creates nothing", async () => {
    const { db, tables } = makeFakeDb({
      technicians: [existing({ pending_email: "tech@example.com" })],
    });
    const result = await createTechnicianRecord(db, form({ email: "tech@example.com" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.state.fieldErrors?.email).toBe(messages.emailPendingTaken);
    expect(tables.technicians).toHaveLength(1);
  });

  it.each([
    ["the caller's own account", { id: ACCOUNT_ID, email: "me@example.com" }, ACCOUNT_ID, messages.emailSelf],
    ["an owner account", { id: ACCOUNT_ID, email: "boss@example.com", role: "owner" }, undefined, messages.emailShopAccount],
    ["a manager account", { id: ACCOUNT_ID, email: "boss@example.com", role: "admin" }, undefined, messages.emailShopAccount],
    ["a deactivated account", { id: ACCOUNT_ID, email: "off@example.com", isActive: false }, undefined, messages.emailInactive],
  ])("refuses linking %s and creates nothing", async (_label, account, actorId, message) => {
    const { db, tables } = makeFakeDb({ accounts: [account], actorId });
    const result = await createTechnicianRecord(db, form({ email: account.email }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.state.fieldErrors?.email).toBe(message);
    expect(tables.technicians).toHaveLength(0);
  });

  it("refuses an account already linked to another record", async () => {
    const { db, tables } = makeFakeDb({
      accounts: [{ id: ACCOUNT_ID, email: "tech@example.com", role: "technician" }],
      technicians: [existing({ profile_id: ACCOUNT_ID })],
    });
    const result = await createTechnicianRecord(db, form({ email: "tech@example.com" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.state.fieldErrors?.email).toBe(messages.emailAccountLinked);
    expect(tables.technicians).toHaveLength(1);
  });
});

describe("updateTechnicianRecord account link", () => {
  it("links an existing record when the email is added in the edit form", async () => {
    const { db, tables, accounts } = makeFakeDb({
      technicians: [existing()],
      accounts: [{ id: ACCOUNT_ID, email: "tech@example.com" }],
    });
    const state = await updateTechnicianRecord(db, ID, form({ email: "tech@example.com" }));
    expect(state.status).toBe("success");
    expect(state.linkStatus).toBe("linked");
    expect(state.message).toBe(messages.savedLinked);
    expect(tables.technicians![0]!.profile_id).toBe(ACCOUNT_ID);
    expect(accounts[0]!.role).toBe("technician");
  });

  it("saves, changes and clears a pending email", async () => {
    const { db, tables } = makeFakeDb({ technicians: [existing()] });
    let state = await updateTechnicianRecord(db, ID, form({ email: "wait@example.com" }));
    expect(state.linkStatus).toBe("pending");
    expect(state.message).toBe(messages.savedPending);
    expect(tables.technicians![0]!.pending_email).toBe("wait@example.com");

    state = await updateTechnicianRecord(db, ID, form({ email: "other@example.com" }));
    expect(tables.technicians![0]!.pending_email).toBe("other@example.com");

    state = await updateTechnicianRecord(db, ID, form({ email: "" }));
    expect(state.linkStatus).toBe("none");
    expect(tables.technicians![0]!.pending_email).toBeNull();
  });

  it("re-saving a linked technician's own email is a no-op success", async () => {
    const { db, tables } = makeFakeDb({
      technicians: [existing({ profile_id: ACCOUNT_ID })],
      accounts: [{ id: ACCOUNT_ID, email: "tech@example.com", role: "technician" }],
    });
    const state = await updateTechnicianRecord(db, ID, form({ email: "tech@example.com" }));
    expect(state.status).toBe("success");
    expect(state.linkStatus).toBe("linked");
    expect(tables.technicians![0]!.profile_id).toBe(ACCOUNT_ID);
  });

  it("refuses re-pointing a linked record, and says the data was saved", async () => {
    const { db, tables } = makeFakeDb({
      technicians: [existing({ profile_id: ACCOUNT_ID })],
      accounts: [{ id: ACCOUNT_ID, email: "tech@example.com", role: "technician" }],
    });
    const state = await updateTechnicianRecord(
      db,
      ID,
      form({ name: "اسم جديد", email: "someone-else@example.com" }),
    );
    expect(state.status).toBe("error");
    expect(state.fieldErrors?.email).toBe(messages.emailRecordLinked);
    expect(state.message).toContain(messages.linkFailedAfterSave);
    expect(tables.technicians![0]).toMatchObject({ name: "اسم جديد", profile_id: ACCOUNT_ID });
  });
});

describe("adding a technician registered with Google", () => {
  it("links a confirmed Google account at once and grants the technician role", async () => {
    // Google sign-in arrives with a confirmed email; the typed address may
    // differ in case and surrounding spaces from the stored one.
    const { db, tables, accounts } = makeFakeDb({
      accounts: [{ id: ACCOUNT_ID, email: "tech@gmail.com", confirmed: true, role: "customer" }],
    });
    const result = await createTechnicianRecord(db, form({ email: " Tech@Gmail.com " }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.linkStatus).toBe("linked");
    expect(tables.technicians![0]).toMatchObject({ profile_id: ACCOUNT_ID, pending_email: null });
    expect(accounts[0]).toMatchObject({ role: "technician", isActive: true });
  });

  it("says the link is not activated yet when the migration is missing, not a generic failure", async () => {
    const { db, tables } = makeFakeDb({
      accounts: [{ id: ACCOUNT_ID, email: "tech@gmail.com", confirmed: true }],
      failLinkRpc: {
        code: "PGRST202",
        message:
          "Could not find the function public.create_technician_with_account_link in the schema cache",
      },
    });
    const result = await createTechnicianRecord(db, form({ email: "tech@gmail.com" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.state.message).toBe(messages.linkNotActivated);
    expect(result.state.message).toContain("20261231130000");
    expect(tables.technicians).toHaveLength(0);
  });

  it("maps every link refusal on create to its own email message, never generic", async () => {
    const cases: Array<{ name: string; options: FakeOptions; message: string }> = [
      {
        name: "self",
        options: { actorId: ACCOUNT_ID, accounts: [{ id: ACCOUNT_ID, email: "tech@example.com" }] },
        message: messages.emailSelf,
      },
      {
        name: "owner",
        options: { accounts: [{ id: ACCOUNT_ID, email: "tech@example.com", role: "owner" }] },
        message: messages.emailShopAccount,
      },
      {
        name: "admin",
        options: { accounts: [{ id: ACCOUNT_ID, email: "tech@example.com", role: "admin" }] },
        message: messages.emailShopAccount,
      },
      {
        name: "inactive",
        options: { accounts: [{ id: ACCOUNT_ID, email: "tech@example.com", isActive: false }] },
        message: messages.emailInactive,
      },
      {
        name: "account linked to another record",
        options: {
          technicians: [existing({ profile_id: ACCOUNT_ID })],
          accounts: [{ id: ACCOUNT_ID, email: "tech@example.com", role: "technician" }],
        },
        message: messages.emailAccountLinked,
      },
      {
        name: "pending on another record",
        options: { technicians: [existing({ pending_email: "tech@example.com" })] },
        message: messages.emailPendingTaken,
      },
    ];
    for (const { name, options, message } of cases) {
      const { db } = makeFakeDb(options);
      const result = await createTechnicianRecord(db, form({ email: "tech@example.com" }));
      expect(result.ok, name).toBe(false);
      if (result.ok) continue;
      expect(result.state.fieldErrors?.email, name).toBe(message);
      expect(result.state.message, name).not.toBe(messages.generic);
    }
    // Missing permission (admin_required) is its own banner, not generic.
    const { db } = makeFakeDb({
      failLinkRpc: { code: "42501", message: "admin_required" },
    });
    const result = await createTechnicianRecord(db, form({ email: "tech@example.com" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.state.message).toBe(messages.forbidden);
  });

  it("explains a pending link as no confirmed account yet, with the exact-email check", async () => {
    const { db } = makeFakeDb({
      accounts: [{ id: ACCOUNT_ID, email: "tech@gmail.com", confirmed: false }],
    });
    const result = await createTechnicianRecord(db, form({ email: "tech@gmail.com" }));
    expect(result.ok && result.linkStatus).toBe("pending");
    expect(messages.createdPending).toContain("لسه مفيش حساب مؤكد");
    expect(messages.createdPending).toContain("زي إيميل تسجيله بالظبط");
  });
});
