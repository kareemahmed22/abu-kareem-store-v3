import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  cancelOwnChange,
  finalizeOwnPhotoProposal,
  getOwnPendingChange,
  listPendingChanges,
  requestOwnPhotoRemoval,
  reviewTechnicianChangeRecord,
  submitOwnDescriptionPhone,
  technicianChangeMessages as messages,
} from "@/features/technician-change-requests/service";

import { JPEG, makeFakeDb } from "./helpers/fake-db";

const USER = "00000000-0000-4000-8000-0000000000d3";
const OTHER_USER = "00000000-0000-4000-8000-0000000000d4";
const ID = "00000000-0000-4000-8000-0000000000b1";
const OTHER_ID = "00000000-0000-4000-8000-0000000000b2";
const REQUEST = "00000000-0000-4000-8000-0000000000e1";
const PHOTO = `${ID}/00000000-0000-4000-8000-0000000000f1.jpg`;
const NEW_PHOTO = `${ID}/00000000-0000-4000-8000-0000000000f2.jpg`;
const NEWER_PHOTO = `${ID}/00000000-0000-4000-8000-0000000000f3.jpg`;

const technician = (over: Record<string, unknown> = {}) => ({
  id: ID,
  name: "أحمد علي",
  slug: "ahmed",
  phone: "01012345678",
  whatsapp: null,
  description: "نبذة حالية",
  specialties: ["رسيفرات"],
  service_areas: ["الزقازيق"],
  is_active: true,
  is_published: true,
  photo_path: PHOTO,
  profile_id: USER,
  ...over,
});

const pending = (over: Record<string, unknown> = {}) => ({
  id: REQUEST,
  technician_id: ID,
  requested_by: USER,
  status: "pending",
  description_changed: false,
  new_description: null,
  phone_changed: false,
  new_phone: null,
  photo_change: "none",
  new_photo_path: null,
  created_at: "2026-12-31T00:00:00Z",
  updated_at: "2026-12-31T00:00:00Z",
  ...over,
});

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("submitOwnDescriptionPhone", () => {
  it("creates a pending request and leaves the published record untouched", async () => {
    const { db, tables } = makeFakeDb({ technicians: [technician()] });
    const outcome = await submitOwnDescriptionPhone(db, USER, {
      description: "نبذة جديدة",
      phone: "01112345678",
    });
    expect(outcome).toEqual({ status: "success", message: messages.submitted });
    expect(tables.technicians![0]).toMatchObject({ description: "نبذة حالية", phone: "01012345678" });
    expect(tables.technician_change_requests).toHaveLength(1);
    expect(tables.technician_change_requests![0]).toMatchObject({
      technician_id: ID,
      requested_by: USER,
      status: "pending",
      description_changed: true,
      new_description: "نبذة جديدة",
      phone_changed: true,
      new_phone: "01112345678",
      photo_change: "none",
    });
  });

  it("drops the parts that match the published record", async () => {
    const { db, tables } = makeFakeDb({ technicians: [technician()] });
    await submitOwnDescriptionPhone(db, USER, { description: "نبذة حالية", phone: "01112345678" });
    expect(tables.technician_change_requests![0]).toMatchObject({
      description_changed: false,
      new_description: null,
      phone_changed: true,
    });
  });

  it("sends nothing when everything already matches", async () => {
    const { db, tables } = makeFakeDb({ technicians: [technician()] });
    const outcome = await submitOwnDescriptionPhone(db, USER, {
      description: "نبذة حالية",
      phone: "01012345678",
    });
    expect(outcome).toEqual({ status: "success", message: messages.nothingToChange });
    expect(tables.technician_change_requests).toHaveLength(0);
  });

  it("updates the same pending request and keeps an earlier photo proposal", async () => {
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician()],
      technician_change_requests: [pending({ photo_change: "replace", new_photo_path: NEW_PHOTO })],
      objects: [{ path: NEW_PHOTO, bytes: JPEG }],
    });
    const outcome = await submitOwnDescriptionPhone(db, USER, {
      description: "نبذة أحدث",
      phone: "01012345678",
    });
    expect(outcome.message).toBe(messages.updated);
    expect(tables.technician_change_requests).toHaveLength(1);
    expect(tables.technician_change_requests![0]).toMatchObject({
      id: REQUEST,
      description_changed: true,
      new_description: "نبذة أحدث",
      photo_change: "replace",
      new_photo_path: NEW_PHOTO,
    });
    expect(objects.has(NEW_PHOTO)).toBe(true);
  });

  it("refuses when the account is not linked to a record", async () => {
    const { db, tables } = makeFakeDb({
      technicians: [technician({ id: OTHER_ID, profile_id: OTHER_USER })],
    });
    const outcome = await submitOwnDescriptionPhone(db, USER, {
      description: "x",
      phone: "01112345678",
    });
    expect(outcome).toEqual({ status: "error", message: messages.notLinked });
    expect(tables.technician_change_requests).toHaveLength(0);
  });
});

describe("photo proposals", () => {
  it("finalizing a verified photo proposes it instead of publishing it", async () => {
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician()],
      objects: [
        { path: PHOTO, bytes: JPEG },
        { path: NEW_PHOTO, bytes: JPEG },
      ],
    });
    const state = await finalizeOwnPhotoProposal(db, USER, { path: NEW_PHOTO });
    expect(state).toMatchObject({ status: "success", message: messages.photoSubmitted });
    expect(tables.technicians![0]!.photo_path).toBe(PHOTO);
    expect(tables.technician_change_requests![0]).toMatchObject({
      photo_change: "replace",
      new_photo_path: NEW_PHOTO,
    });
    expect(objects.has(PHOTO)).toBe(true);
    expect(objects.has(NEW_PHOTO)).toBe(true);
  });

  it("proposing a second photo removes the first proposed file", async () => {
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician()],
      technician_change_requests: [pending({ photo_change: "replace", new_photo_path: NEW_PHOTO })],
      objects: [
        { path: PHOTO, bytes: JPEG },
        { path: NEW_PHOTO, bytes: JPEG },
        { path: NEWER_PHOTO, bytes: JPEG },
      ],
    });
    const state = await finalizeOwnPhotoProposal(db, USER, { path: NEWER_PHOTO });
    expect(state.status).toBe("success");
    expect(tables.technician_change_requests![0]!.new_photo_path).toBe(NEWER_PHOTO);
    expect(objects.has(NEW_PHOTO)).toBe(false);
    expect(objects.has(NEWER_PHOTO)).toBe(true);
    expect(objects.has(PHOTO)).toBe(true);
  });

  it("refuses a photo path in another technician's folder and keeps the file", async () => {
    const foreign = `${OTHER_ID}/00000000-0000-4000-8000-0000000000f2.jpg`;
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician()],
      objects: [{ path: foreign, bytes: JPEG }],
    });
    const state = await finalizeOwnPhotoProposal(db, USER, { path: foreign });
    expect(state.status).toBe("error");
    expect(tables.technician_change_requests).toHaveLength(0);
    expect(objects.has(foreign)).toBe(true);
  });

  it("asking to delete the photo proposes the removal and keeps the file", async () => {
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician()],
      objects: [{ path: PHOTO, bytes: JPEG }],
    });
    const state = await requestOwnPhotoRemoval(db, USER);
    expect(state).toMatchObject({ status: "success", message: messages.photoRemovalSubmitted });
    expect(tables.technicians![0]!.photo_path).toBe(PHOTO);
    expect(objects.has(PHOTO)).toBe(true);
    expect(tables.technician_change_requests![0]).toMatchObject({
      photo_change: "remove",
      new_photo_path: null,
    });
  });
});

describe("cancelOwnChange", () => {
  it("withdraws the request and removes the proposed photo file", async () => {
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician()],
      technician_change_requests: [
        pending({ description_changed: true, new_description: "جديدة", photo_change: "replace", new_photo_path: NEW_PHOTO }),
      ],
      objects: [
        { path: PHOTO, bytes: JPEG },
        { path: NEW_PHOTO, bytes: JPEG },
      ],
    });
    const outcome = await cancelOwnChange(db, USER);
    expect(outcome).toEqual({ status: "success", message: messages.withdrawn });
    expect(tables.technician_change_requests).toHaveLength(0);
    expect(objects.has(NEW_PHOTO)).toBe(false);
    expect(objects.has(PHOTO)).toBe(true);
    expect(tables.technicians![0]).toMatchObject({ description: "نبذة حالية", photo_path: PHOTO });
  });

  it("says so when there is nothing pending", async () => {
    const { db } = makeFakeDb({ technicians: [technician()] });
    expect(await cancelOwnChange(db, USER)).toEqual({ status: "error", message: messages.noPending });
  });
});

describe("getOwnPendingChange and listPendingChanges", () => {
  it("returns the pending proposal with a signed preview", async () => {
    const { db } = makeFakeDb({
      technicians: [technician()],
      technician_change_requests: [pending({ photo_change: "replace", new_photo_path: NEW_PHOTO })],
      objects: [{ path: NEW_PHOTO, bytes: JPEG }],
    });
    await expect(getOwnPendingChange(db, ID)).resolves.toMatchObject({
      id: REQUEST,
      photoChange: "replace",
      newPhotoUrl: `https://storage.test/technician-photos/${NEW_PHOTO}`,
    });
  });

  it("lists pending requests with current and proposed values side by side", async () => {
    const { db } = makeFakeDb({
      technicians: [technician()],
      technician_change_requests: [
        pending({
          description_changed: true,
          new_description: "نبذة جديدة",
          phone_changed: true,
          new_phone: "01112345678",
          photo_change: "replace",
          new_photo_path: NEW_PHOTO,
        }),
        pending({ id: "00000000-0000-4000-8000-0000000000e2", status: "approved" }),
      ],
      objects: [
        { path: PHOTO, bytes: JPEG },
        { path: NEW_PHOTO, bytes: JPEG },
      ],
    });
    const list = await listPendingChanges(db);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: REQUEST,
      technicianName: "أحمد علي",
      currentDescription: "نبذة حالية",
      newDescription: "نبذة جديدة",
      currentPhone: "01012345678",
      newPhone: "01112345678",
      photoChange: "replace",
      currentPhotoUrl: `https://storage.test/technician-photos/${PHOTO}`,
      newPhotoUrl: `https://storage.test/technician-photos/${NEW_PHOTO}`,
    });
  });
});

describe("reviewTechnicianChangeRecord", () => {
  const seed = (over: Record<string, unknown> = {}) =>
    makeFakeDb({
      technicians: [technician()],
      technician_change_requests: [
        pending({
          description_changed: true,
          new_description: "نبذة جديدة",
          phone_changed: true,
          new_phone: "01112345678",
          photo_change: "replace",
          new_photo_path: NEW_PHOTO,
        }),
      ],
      objects: [
        { path: PHOTO, bytes: JPEG },
        { path: NEW_PHOTO, bytes: JPEG },
      ],
      ...over,
    });

  it("approving publishes bio, phone and photo, and removes the old photo file", async () => {
    const { db, tables, objects } = seed();
    const state = await reviewTechnicianChangeRecord(db, REQUEST, "approve");
    expect(state).toEqual({ status: "success", message: messages.approved });
    expect(tables.technicians![0]).toMatchObject({
      description: "نبذة جديدة",
      phone: "01112345678",
      photo_path: NEW_PHOTO,
    });
    expect(tables.technician_change_requests![0]!.status).toBe("approved");
    expect(objects.has(PHOTO)).toBe(false);
    expect(objects.has(NEW_PHOTO)).toBe(true);
  });

  it("rejecting leaves the record untouched and removes the proposed photo", async () => {
    const { db, tables, objects } = seed();
    const state = await reviewTechnicianChangeRecord(db, REQUEST, "reject");
    expect(state).toEqual({ status: "success", message: messages.rejected });
    expect(tables.technicians![0]).toMatchObject({
      description: "نبذة حالية",
      phone: "01012345678",
      photo_path: PHOTO,
    });
    expect(tables.technician_change_requests![0]!.status).toBe("rejected");
    expect(objects.has(PHOTO)).toBe(true);
    expect(objects.has(NEW_PHOTO)).toBe(false);
  });

  it("approving a photo removal clears the column and the file", async () => {
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician()],
      technician_change_requests: [pending({ photo_change: "remove" })],
      objects: [{ path: PHOTO, bytes: JPEG }],
    });
    const state = await reviewTechnicianChangeRecord(db, REQUEST, "approve");
    expect(state.status).toBe("success");
    expect(tables.technicians![0]!.photo_path).toBeNull();
    expect(objects.has(PHOTO)).toBe(false);
  });

  it("reports an already-reviewed or missing request", async () => {
    const { db } = seed();
    await reviewTechnicianChangeRecord(db, REQUEST, "approve");
    expect(await reviewTechnicianChangeRecord(db, REQUEST, "reject")).toEqual({
      status: "error",
      message: messages.alreadyReviewed,
    });
    expect(
      await reviewTechnicianChangeRecord(db, "00000000-0000-4000-8000-0000000000ee", "approve"),
    ).toEqual({ status: "error", message: messages.alreadyReviewed });
    expect(await reviewTechnicianChangeRecord(db, "not-a-uuid", "approve")).toEqual({
      status: "error",
      message: messages.alreadyReviewed,
    });
  });

  it("still reports success when the obsolete file cannot be removed, and says so", async () => {
    const { db, tables } = seed({ failRemove: true });
    const state = await reviewTechnicianChangeRecord(db, REQUEST, "approve");
    expect(state.status).toBe("success");
    expect(state.message).toContain(messages.cleanupLeft);
    expect(tables.technicians![0]!.photo_path).toBe(NEW_PHOTO);
  });
});
