import "server-only";

import { requestTechnicianPhotoUploadRecord, type TechnicianPhotoTicket } from "@/features/admin-technicians/photo-service";
import type { TechnicianPhotoState } from "@/features/admin-technicians/types";
import { signImagePaths } from "@/features/products/image-urls";
import {
  abandonOwnPhotoProposal,
  cancelOwnChange,
  finalizeOwnPhotoProposal,
  getOwnPendingChange,
  requestOwnPhotoRemoval,
  submitOwnDescriptionPhone,
  technicianChangeMessages,
} from "@/features/technician-change-requests/service";
import type { OwnPendingChange } from "@/features/technician-change-requests/types";
import { TECHNICIAN_PHOTOS_BUCKET } from "@/features/technicians/photo-rules";
import type { createClient } from "@/lib/supabase/server";

import { parseTechnicianSelfForm } from "./schema";
import type { OwnTechnician, TechnicianSelfFormState } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;

export const technicianSelfMessages = {
  fix: "راجع الحقول المحددة ثم حاول مرة أخرى.",
  generic: technicianChangeMessages.generic,
  notLinked: technicianChangeMessages.notLinked,
  submitted: technicianChangeMessages.submitted,
} as const;

const messages = technicianSelfMessages;

const columns =
  "id, slug, name, phone, whatsapp, description, specialties, service_areas, is_active, is_published, photo_path";

type Row = {
  id: string;
  slug: string;
  name: string;
  phone: string;
  whatsapp: string | null;
  description: string | null;
  specialties: string[];
  service_areas: string[];
  is_active: boolean;
  is_published: boolean;
  photo_path: string | null;
};

/**
 * The record linked to this account, or null when the owner has not linked
 * one yet. RLS returns the row only to its linked, active technician (or an
 * admin), so a forged user id still reads nothing of anyone else's. The
 * pending proposal (if any) rides along for the page's status banner.
 */
export async function getOwnTechnician(
  db: Db,
  userId: string,
): Promise<(OwnTechnician & { pendingChange: OwnPendingChange | null }) | null> {
  const { data, error } = await db
    .from("technicians")
    .select(columns)
    .eq("profile_id", userId)
    .maybeSingle();
  if (error) {
    console.error("[technician-self] get own technician", { code: error.code, message: error.message });
    throw new Error("Could not load the technician record");
  }
  if (!data) return null;
  const row = data as Row;
  let photoUrl: string | null = null;
  if (row.photo_path) {
    const urls = await signImagePaths(db, [row.photo_path], TECHNICIAN_PHOTOS_BUCKET);
    photoUrl = urls.get(row.photo_path) ?? null;
  }
  const pendingChange = await getOwnPendingChange(db, row.id);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    phone: row.phone,
    whatsapp: row.whatsapp,
    description: row.description,
    specialties: row.specialties,
    serviceAreas: row.service_areas,
    isActive: row.is_active,
    isPublished: row.is_published,
    photoPath: row.photo_path,
    photoUrl,
    pendingChange,
  };
}

/**
 * Propose a new bio and phone. Nothing here writes the technician record:
 * the proposal waits in the owner's notifications until they approve it.
 * Only the two self-service fields are read from the form, so shop-managed
 * fields sent along are ignored rather than applied.
 */
export async function updateOwnTechnicianRecord(
  db: Db,
  userId: string,
  source: FormData,
): Promise<TechnicianSelfFormState> {
  const parsed = parseTechnicianSelfForm(source);
  if (!parsed.ok) {
    return { status: "error", message: messages.fix, fieldErrors: parsed.fieldErrors, values: parsed.values };
  }
  const outcome = await submitOwnDescriptionPhone(db, userId, parsed.data);
  return { status: outcome.status, message: outcome.message, values: parsed.values };
}

/** Withdraw the pending proposal; the published record stays as it is. */
export async function cancelOwnTechnicianChangeRecord(
  db: Db,
  userId: string,
): Promise<TechnicianSelfFormState> {
  const outcome = await cancelOwnChange(db, userId);
  return { status: outcome.status, message: outcome.message };
}

/**
 * Photo steps for the caller's own record. The ticket is the admin's shared
 * one (the file lands in the record's own folder), but finalizing and
 * deleting only change the pending proposal: the published photo stays
 * visible until the owner approves.
 */
async function ownTechnicianId(db: Db, userId: string): Promise<string | null> {
  const { data, error } = await db
    .from("technicians")
    .select("id")
    .eq("profile_id", userId)
    .maybeSingle();
  if (error) {
    console.error("[technician-self] resolve own technician", { code: error.code, message: error.message });
    return null;
  }
  return data?.id ?? null;
}

export async function requestOwnTechnicianPhotoUploadRecord(
  db: Db,
  userId: string,
  input: unknown,
): Promise<TechnicianPhotoTicket> {
  const technicianId = await ownTechnicianId(db, userId);
  if (!technicianId) return { ok: false, message: messages.notLinked };
  return requestTechnicianPhotoUploadRecord(db, technicianId, input);
}

export async function finalizeOwnTechnicianPhotoUploadRecord(
  db: Db,
  userId: string,
  input: unknown,
): Promise<TechnicianPhotoState> {
  return finalizeOwnPhotoProposal(db, userId, input);
}

export async function abandonOwnTechnicianPhotoUploadRecord(
  db: Db,
  userId: string,
  input: unknown,
): Promise<TechnicianPhotoState> {
  return abandonOwnPhotoProposal(db, userId, input);
}

export async function deleteOwnTechnicianPhotoRecord(
  db: Db,
  userId: string,
): Promise<TechnicianPhotoState> {
  return requestOwnPhotoRemoval(db, userId);
}
