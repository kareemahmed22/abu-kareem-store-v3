import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { isTechnicianPhotoPath } from "@/features/technicians/photo-rules";
import { parseTechnicianSelfForm, technicianSelfFields } from "@/features/technician-self/schema";
import {
  abandonOwnTechnicianPhotoUploadRecord,
  cancelOwnTechnicianChangeRecord,
  deleteOwnTechnicianPhotoRecord,
  finalizeOwnTechnicianPhotoUploadRecord,
  getOwnTechnician,
  requestOwnTechnicianPhotoUploadRecord,
  technicianSelfMessages as messages,
  updateOwnTechnicianRecord,
} from "@/features/technician-self/service";

import { JPEG, makeFakeDb } from "./helpers/fake-db";

const USER = "00000000-0000-4000-8000-0000000000d3";
const OTHER_USER = "00000000-0000-4000-8000-0000000000d4";
const ID = "00000000-0000-4000-8000-0000000000b1";
const OTHER_ID = "00000000-0000-4000-8000-0000000000b2";
const FILE = "00000000-0000-4000-8000-0000000000f1";
const PHOTO = `${ID}/${FILE}.jpg`;

const technician = (over: Record<string, unknown> = {}) => ({
  id: ID,
  name: "أحمد علي",
  slug: "ahmed",
  phone: "01012345678",
  whatsapp: "01112345678",
  description: "نبذة",
  specialties: ["رسيفرات"],
  service_areas: ["الزقازيق"],
  is_active: true,
  is_published: false,
  sort_order: 1,
  photo_path: null,
  profile_id: USER,
  ...over,
});

const otherTechnician = () =>
  technician({ id: OTHER_ID, name: "فني تاني", slug: "other", profile_id: OTHER_USER });

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

const validForm = () => form({ description: "نبذة جديدة", phone: "+20 111 234 5678" });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("parseTechnicianSelfForm", () => {
  it("only ever reads the bio and the phone", () => {
    expect(technicianSelfFields).toEqual(["description", "phone"]);
    expect(
      parseTechnicianSelfForm({
        description: " نبذة ",
        phone: "٠١١١٢٣٤٥٦٧٨",
        // Shop-managed fields are not part of the form at all.
        name: "اسم جديد",
        specialties: "شاشات",
        serviceAreas: "القاهرة",
      } as never),
    ).toMatchObject({ ok: true, data: { description: "نبذة", phone: "01112345678" } });
  });

  it("requires a valid Egyptian mobile and caps the bio", () => {
    const parsed = parseTechnicianSelfForm({ description: "x".repeat(1001), phone: "123" });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(Object.keys(parsed.fieldErrors).sort()).toEqual(["description", "phone"]);
    }
    expect(parseTechnicianSelfForm({ description: "", phone: "" })).toMatchObject({
      ok: false,
      fieldErrors: { phone: expect.any(String) },
    });
  });

  it("turns an empty bio into null (proposing to clear it)", () => {
    expect(parseTechnicianSelfForm({ description: " ", phone: "01012345678" })).toMatchObject({
      ok: true,
      data: { description: null },
    });
  });
});

describe("getOwnTechnician", () => {
  it("returns only the record linked to the account, with its pending proposal", async () => {
    const { db } = makeFakeDb({
      technicians: [otherTechnician(), technician({ photo_path: PHOTO })],
      technician_change_requests: [
        {
          id: "00000000-0000-4000-8000-0000000000e1",
          technician_id: ID,
          requested_by: USER,
          status: "pending",
          description_changed: true,
          new_description: "نبذة مقترحة",
          phone_changed: false,
          new_phone: null,
          photo_change: "none",
          new_photo_path: null,
          created_at: "2026-12-31T00:00:00Z",
          updated_at: "2026-12-31T00:00:00Z",
        },
      ],
      objects: [{ path: PHOTO, bytes: JPEG }],
    });
    await expect(getOwnTechnician(db, USER)).resolves.toMatchObject({
      id: ID,
      name: "أحمد علي",
      phone: "01012345678",
      isPublished: false,
      photoPath: PHOTO,
      photoUrl: `https://storage.test/technician-photos/${PHOTO}`,
      pendingChange: { descriptionChanged: true, newDescription: "نبذة مقترحة" },
    });
  });

  it("returns null when the account is not linked", async () => {
    const { db } = makeFakeDb({ technicians: [otherTechnician()] });
    await expect(getOwnTechnician(db, USER)).resolves.toBeNull();
  });

  it("throws on a database error instead of looking unlinked", async () => {
    const { db } = makeFakeDb({ technicians: [technician()], failSelect: "technicians" });
    await expect(getOwnTechnician(db, USER)).rejects.toThrow("Could not load");
  });
});

describe("updateOwnTechnicianRecord", () => {
  it("proposes bio and phone for approval instead of publishing them", async () => {
    const { db, tables } = makeFakeDb({ technicians: [technician(), otherTechnician()] });
    const data = validForm();
    // Shop-controlled fields in the form are never read, let alone sent.
    data.set("name", "اسم مخترق");
    data.set("specialties", "شاشات");
    data.set("serviceAreas", "القاهرة");
    data.set("slug", "hacked");
    data.set("isPublished", "true");
    data.set("profileId", OTHER_USER);

    const state = await updateOwnTechnicianRecord(db, USER, data);
    expect(state).toMatchObject({ status: "success", message: messages.submitted });
    // The published record is exactly as it was.
    expect(tables.technicians![0]).toMatchObject({
      name: "أحمد علي",
      description: "نبذة",
      phone: "01012345678",
      specialties: ["رسيفرات"],
      service_areas: ["الزقازيق"],
      slug: "ahmed",
      is_published: false,
      profile_id: USER,
    });
    expect(tables.technician_change_requests).toHaveLength(1);
    expect(tables.technician_change_requests![0]).toMatchObject({
      technician_id: ID,
      requested_by: USER,
      status: "pending",
      new_description: "نبذة جديدة",
      new_phone: "01112345678",
    });
    expect(tables.technicians![1]).toMatchObject({ name: "فني تاني", profile_id: OTHER_USER });
  });

  it("explains clearly when the account is not linked", async () => {
    const { db, tables } = makeFakeDb({ technicians: [otherTechnician()] });
    const state = await updateOwnTechnicianRecord(db, USER, validForm());
    expect(state).toMatchObject({ status: "error", message: messages.notLinked });
    expect(tables.technician_change_requests).toHaveLength(0);
  });

  it("validates before touching the database", async () => {
    const { db, calls } = makeFakeDb({ technicians: [technician()] });
    const state = await updateOwnTechnicianRecord(db, USER, form({ phone: "bad" }));
    expect(state).toMatchObject({ status: "error", message: messages.fix });
    expect(calls).toEqual([]);
  });

  it("can withdraw the pending proposal", async () => {
    const { db, tables } = makeFakeDb({ technicians: [technician()] });
    await updateOwnTechnicianRecord(db, USER, validForm());
    expect(tables.technician_change_requests).toHaveLength(1);
    const state = await cancelOwnTechnicianChangeRecord(db, USER);
    expect(state.status).toBe("success");
    expect(tables.technician_change_requests).toHaveLength(0);
    expect(tables.technicians![0]).toMatchObject({ description: "نبذة", phone: "01012345678" });
  });
});

describe("own technician photo steps", () => {
  it("issues an upload ticket inside the linked record's folder", async () => {
    const { db, tickets } = makeFakeDb({ technicians: [otherTechnician(), technician()] });
    const ticket = await requestOwnTechnicianPhotoUploadRecord(db, USER, {
      mime: "image/jpeg",
      size: 1234,
    });
    expect(ticket.ok).toBe(true);
    if (!ticket.ok) return;
    expect(isTechnicianPhotoPath(ID, ticket.path)).toBe(true);
    expect(tickets).toEqual([ticket.path]);
  });

  it("refuses every photo step when the account is not linked", async () => {
    const { db, tickets } = makeFakeDb({ technicians: [otherTechnician()] });
    await expect(
      requestOwnTechnicianPhotoUploadRecord(db, USER, { mime: "image/jpeg", size: 10 }),
    ).resolves.toMatchObject({ ok: false, message: messages.notLinked });
    await expect(
      finalizeOwnTechnicianPhotoUploadRecord(db, USER, { path: PHOTO }),
    ).resolves.toMatchObject({ status: "error", message: messages.notLinked });
    await expect(
      abandonOwnTechnicianPhotoUploadRecord(db, USER, { path: PHOTO }),
    ).resolves.toMatchObject({ status: "error", message: messages.notLinked });
    await expect(deleteOwnTechnicianPhotoRecord(db, USER)).resolves.toMatchObject({
      status: "error",
      message: messages.notLinked,
    });
    expect(tickets).toEqual([]);
  });

  it("proposes a verified photo instead of publishing it on the record", async () => {
    const { db, tables } = makeFakeDb({
      technicians: [technician(), otherTechnician()],
      objects: [{ path: PHOTO, bytes: JPEG }],
    });
    const state = await finalizeOwnTechnicianPhotoUploadRecord(db, USER, { path: PHOTO });
    expect(state.status).toBe("success");
    expect(tables.technicians![0]!.photo_path).toBeNull();
    expect(tables.technician_change_requests![0]).toMatchObject({
      photo_change: "replace",
      new_photo_path: PHOTO,
    });
    expect(tables.technicians![1]!.photo_path).toBeNull();
  });

  it("refuses a photo path in another technician's folder", async () => {
    const foreign = `${OTHER_ID}/${FILE}.jpg`;
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician(), otherTechnician()],
      objects: [{ path: foreign, bytes: JPEG }],
    });
    const state = await finalizeOwnTechnicianPhotoUploadRecord(db, USER, { path: foreign });
    expect(state.status).toBe("error");
    expect(tables.technician_change_requests).toHaveLength(0);
    expect(objects.has(foreign)).toBe(true);
  });

  it("asking to delete the photo proposes the removal, keeping file and column", async () => {
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician({ photo_path: PHOTO })],
      objects: [{ path: PHOTO, bytes: JPEG }],
    });
    const state = await deleteOwnTechnicianPhotoRecord(db, USER);
    expect(state.status).toBe("success");
    expect(tables.technicians![0]!.photo_path).toBe(PHOTO);
    expect(objects.has(PHOTO)).toBe(true);
    expect(tables.technician_change_requests![0]).toMatchObject({ photo_change: "remove" });
  });
});
