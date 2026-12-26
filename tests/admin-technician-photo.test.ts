import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  abandonTechnicianPhotoUploadRecord,
  deleteTechnicianPhotoRecord,
  finalizeTechnicianPhotoUploadRecord,
  requestTechnicianPhotoUploadRecord,
  technicianPhotoMessages as messages,
} from "@/features/admin-technicians/photo-service";
import { deleteTechnicianRecord } from "@/features/admin-technicians/service";
import { buildTechnicianPhotoPath, isTechnicianPhotoPath } from "@/features/technicians/photo-rules";

import { GIF, JPEG, makeFakeDb, PNG } from "./helpers/fake-db";

const ID = "00000000-0000-4000-8000-0000000000b1";
const FILE = "00000000-0000-4000-8000-0000000000f1";
const OLD = `${ID}/00000000-0000-4000-8000-0000000000e1.jpg`;
const technician = (over: Record<string, unknown> = {}) => ({
  id: ID,
  name: "أحمد علي",
  slug: "ahmed",
  phone: "01012345678",
  whatsapp: null,
  description: null,
  specialties: ["a"],
  service_areas: ["b"],
  is_active: true,
  is_published: false,
  sort_order: 0,
  photo_path: null,
  ...over,
});

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => undefined));

describe("technician photo paths", () => {
  it("builds a path inside the technician's own folder and recognises only those", () => {
    const path = buildTechnicianPhotoPath(ID, FILE, "jpg");
    expect(path).toBe(`${ID}/${FILE}.jpg`);
    expect(isTechnicianPhotoPath(ID, path)).toBe(true);
    expect(isTechnicianPhotoPath(ID, `${FILE}/${FILE}.jpg`)).toBe(false);
    expect(isTechnicianPhotoPath(ID, `${ID}/photo.jpg`)).toBe(false);
    expect(isTechnicianPhotoPath(ID, `${ID}/${FILE}.gif`)).toBe(false);
    expect(isTechnicianPhotoPath(ID, `../${FILE}.jpg`)).toBe(false);
  });
});

describe("requestTechnicianPhotoUploadRecord", () => {
  it("issues a one-file ticket in the technician's folder", async () => {
    const { db, tickets } = makeFakeDb({ technicians: [technician()] });
    const ticket = await requestTechnicianPhotoUploadRecord(db, ID, { mime: "image/png", size: 1234 });
    expect(ticket.ok).toBe(true);
    if (!ticket.ok) return;
    expect(isTechnicianPhotoPath(ID, ticket.path)).toBe(true);
    expect(ticket.path.endsWith(".png")).toBe(true);
    expect(tickets).toEqual([ticket.path]);
  });

  it("refuses a bad type, an oversize file and a missing technician", async () => {
    const { db } = makeFakeDb({ technicians: [technician()] });
    await expect(requestTechnicianPhotoUploadRecord(db, ID, { mime: "image/gif", size: 10 })).resolves.toMatchObject({ ok: false });
    await expect(
      requestTechnicianPhotoUploadRecord(db, ID, { mime: "image/jpeg", size: 6 * 1024 * 1024 }),
    ).resolves.toMatchObject({ ok: false });
    const empty = makeFakeDb();
    await expect(requestTechnicianPhotoUploadRecord(empty.db, ID, { mime: "image/jpeg", size: 10 })).resolves.toMatchObject({
      ok: false,
    });
  });
});

describe("finalizeTechnicianPhotoUploadRecord", () => {
  it("saves a verified photo and points photo_path at it", async () => {
    const path = `${ID}/${FILE}.jpg`;
    const { db, tables } = makeFakeDb({ technicians: [technician()], objects: [{ path, bytes: JPEG }] });
    const state = await finalizeTechnicianPhotoUploadRecord(db, ID, { path });
    expect(state).toMatchObject({ status: "success", message: messages.uploaded });
    expect(tables.technicians![0]!.photo_path).toBe(path);
  });

  it("replacing removes the old file after the new one is saved", async () => {
    const path = `${ID}/${FILE}.png`;
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician({ photo_path: OLD })],
      objects: [{ path: OLD, bytes: JPEG }, { path, bytes: PNG }],
    });
    const state = await finalizeTechnicianPhotoUploadRecord(db, ID, { path });
    expect(state).toMatchObject({ status: "success", message: messages.replaced });
    expect(tables.technicians![0]!.photo_path).toBe(path);
    expect(objects.has(OLD)).toBe(false);
    expect(objects.has(path)).toBe(true);
  });

  it("rejects fake image bytes and cleans the file up", async () => {
    const path = `${ID}/${FILE}.jpg`;
    const { db, tables, objects } = makeFakeDb({ technicians: [technician()], objects: [{ path, bytes: GIF }] });
    const state = await finalizeTechnicianPhotoUploadRecord(db, ID, { path });
    expect(state.status).toBe("error");
    expect(tables.technicians![0]!.photo_path).toBeNull();
    expect(objects.has(path)).toBe(false);
  });

  it("rejects bytes that disagree with the extension", async () => {
    const path = `${ID}/${FILE}.png`;
    const { db, objects } = makeFakeDb({ technicians: [technician()], objects: [{ path, bytes: JPEG }] });
    const state = await finalizeTechnicianPhotoUploadRecord(db, ID, { path });
    expect(state.status).toBe("error");
    expect(objects.has(path)).toBe(false);
  });

  it("never touches a path outside the technician's folder", async () => {
    const foreign = `${FILE}/${FILE}.jpg`;
    const { db, objects } = makeFakeDb({ technicians: [technician()], objects: [{ path: foreign, bytes: JPEG }] });
    const state = await finalizeTechnicianPhotoUploadRecord(db, ID, { path: foreign });
    expect(state).toMatchObject({ status: "error", message: messages.foreignPath });
    expect(objects.has(foreign)).toBe(true);
  });
});

describe("abandon and delete", () => {
  it("abandon removes an unsaved upload but keeps a saved photo", async () => {
    const path = `${ID}/${FILE}.jpg`;
    const unsaved = makeFakeDb({ technicians: [technician()], objects: [{ path, bytes: JPEG }] });
    await expect(abandonTechnicianPhotoUploadRecord(unsaved.db, ID, { path })).resolves.toMatchObject({ status: "success" });
    expect(unsaved.objects.has(path)).toBe(false);

    const saved = makeFakeDb({ technicians: [technician({ photo_path: path })], objects: [{ path, bytes: JPEG }] });
    await expect(abandonTechnicianPhotoUploadRecord(saved.db, ID, { path })).resolves.toMatchObject({
      status: "success",
      message: messages.alreadySaved,
    });
    expect(saved.objects.has(path)).toBe(true);
  });

  it("delete removes the file and clears the column; no photo is a quiet success", async () => {
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician({ photo_path: OLD })],
      objects: [{ path: OLD, bytes: JPEG }],
    });
    await expect(deleteTechnicianPhotoRecord(db, ID)).resolves.toMatchObject({ status: "success", message: messages.deleted });
    expect(tables.technicians![0]!.photo_path).toBeNull();
    expect(objects.has(OLD)).toBe(false);
    await expect(deleteTechnicianPhotoRecord(db, ID)).resolves.toMatchObject({ status: "success", message: messages.noPhoto });
  });

  it("deleting the technician removes the photo file too", async () => {
    const { db, tables, objects } = makeFakeDb({
      technicians: [technician({ photo_path: OLD })],
      objects: [{ path: OLD, bytes: JPEG }],
    });
    const state = await deleteTechnicianRecord(db, ID, true);
    expect(state.status).toBe("success");
    expect(tables.technicians).toHaveLength(0);
    expect(objects.has(OLD)).toBe(false);
  });
});
