import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { isTechnicianPhotoPath } from "@/features/technicians/photo-rules";
import { parseTechnicianSelfForm } from "@/features/technician-self/schema";
import {
  abandonOwnTechnicianPhotoUploadRecord,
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

const validForm = () =>
  form({
    name: "أحمد علي الجديد",
    description: "نبذة جديدة",
    specialties: "رسيفرات\nشاشات",
    serviceAreas: "الزقازيق، الحسينية",
  });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("parseTechnicianSelfForm", () => {
  it("parses the self-service fields and splits tags", () => {
    expect(
      parseTechnicianSelfForm({
        name: "  أحمد   علي ",
        description: " نبذة ",
        specialties: "رسيفرات\nشاشات، رسيفرات",
        serviceAreas: "الزقازيق",
      }),
    ).toMatchObject({
      ok: true,
      data: {
        name: "أحمد علي",
        description: "نبذة",
        specialties: ["رسيفرات", "شاشات"],
        serviceAreas: ["الزقازيق"],
      },
    });
  });

  it("requires a name, specialties and areas, and caps the description", () => {
    const parsed = parseTechnicianSelfForm({
      name: "",
      description: "x".repeat(1001),
      specialties: "",
      serviceAreas: "",
    });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(Object.keys(parsed.fieldErrors).sort()).toEqual([
        "description",
        "name",
        "serviceAreas",
        "specialties",
      ]);
    }
  });

  it("turns an empty description into null", () => {
    expect(
      parseTechnicianSelfForm({ name: "أحمد", description: " ", specialties: "a", serviceAreas: "b" }),
    ).toMatchObject({ ok: true, data: { description: null } });
  });
});

describe("getOwnTechnician", () => {
  it("returns only the record linked to the account, with a signed photo", async () => {
    const { db } = makeFakeDb({
      technicians: [otherTechnician(), technician({ photo_path: PHOTO })],
      objects: [{ path: PHOTO, bytes: JPEG }],
    });
    await expect(getOwnTechnician(db, USER)).resolves.toMatchObject({
      id: ID,
      name: "أحمد علي",
      phone: "01012345678",
      isPublished: false,
      photoPath: PHOTO,
      photoUrl: `https://storage.test/technician-photos/${PHOTO}`,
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
  it("updates only the self-service columns of the linked record", async () => {
    const { db, tables } = makeFakeDb({ technicians: [technician(), otherTechnician()] });
    const data = validForm();
    // Shop-controlled fields in the form are never read, let alone sent.
    data.set("phone", "01512345678");
    data.set("slug", "hacked");
    data.set("isPublished", "true");
    data.set("profileId", OTHER_USER);

    const state = await updateOwnTechnicianRecord(db, USER, data);
    expect(state).toMatchObject({ status: "success", message: messages.saved });
    expect(tables.technicians![0]).toMatchObject({
      name: "أحمد علي الجديد",
      description: "نبذة جديدة",
      specialties: ["رسيفرات", "شاشات"],
      service_areas: ["الزقازيق", "الحسينية"],
      slug: "ahmed",
      phone: "01012345678",
      whatsapp: "01112345678",
      is_published: false,
      is_active: true,
      sort_order: 1,
      profile_id: USER,
    });
    expect(tables.technicians![1]).toMatchObject({ name: "فني تاني", profile_id: OTHER_USER });
  });

  it("explains clearly when the account is not linked", async () => {
    const { db, tables } = makeFakeDb({ technicians: [otherTechnician()] });
    const state = await updateOwnTechnicianRecord(db, USER, validForm());
    expect(state).toMatchObject({ status: "error", message: messages.notLinked });
    expect(tables.technicians![0]).toMatchObject({ name: "فني تاني" });
  });

  it("validates before touching the database", async () => {
    const { db, calls } = makeFakeDb({ technicians: [technician()] });
    const state = await updateOwnTechnicianRecord(db, USER, form({ name: "" }));
    expect(state).toMatchObject({ status: "error", message: messages.fix });
    expect(calls).toEqual([]);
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

  it("saves a verified photo on the linked record only", async () => {
    const { db, tables } = makeFakeDb({
      technicians: [technician(), otherTechnician()],
      objects: [{ path: PHOTO, bytes: JPEG }],
    });
    const state = await finalizeOwnTechnicianPhotoUploadRecord(db, USER, { path: PHOTO });
    expect(state.status).toBe("success");
    expect(tables.technicians![0]!.photo_path).toBe(PHOTO);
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
    expect(tables.technicians![0]!.photo_path).toBeNull();
    expect(objects.has(foreign)).toBe(true);
  });

  it("deletes the linked record's photo, file and column", async () => {
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician({ photo_path: PHOTO })],
      objects: [{ path: PHOTO, bytes: JPEG }],
    });
    const state = await deleteOwnTechnicianPhotoRecord(db, USER);
    expect(state.status).toBe("success");
    expect(tables.technicians![0]!.photo_path).toBeNull();
    expect(objects.has(PHOTO)).toBe(false);
  });
});
