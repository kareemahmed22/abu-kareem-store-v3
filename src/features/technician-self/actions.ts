"use server";

import { revalidatePath } from "next/cache";

import type { TechnicianPhotoTicket } from "@/features/admin-technicians/photo-service";
import type { TechnicianPhotoState } from "@/features/admin-technicians/types";
import { requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

import {
  abandonOwnTechnicianPhotoUploadRecord,
  deleteOwnTechnicianPhotoRecord,
  finalizeOwnTechnicianPhotoUploadRecord,
  requestOwnTechnicianPhotoUploadRecord,
  updateOwnTechnicianRecord,
} from "./service";
import type { TechnicianSelfFormState } from "./types";

// Every export below is reachable by anyone who can send a POST, so each one
// starts with the same server-side check as the technician page: an active
// technician, role read from the database. The service then resolves the
// record from the account link, never from an id the browser sends, and RLS
// checks the same thing in the database.
async function technicianClient() {
  const user = await requirePermission("technician:self", "/technician");
  return { user, db: await createClient() };
}

function refresh() {
  revalidatePath("/technician");
  revalidatePath("/technicians", "layout");
}

export async function updateOwnTechnician(
  _previous: TechnicianSelfFormState,
  formData: FormData,
): Promise<TechnicianSelfFormState> {
  const { user, db } = await technicianClient();
  const state = await updateOwnTechnicianRecord(db, user.id, formData);
  if (state.status === "success") refresh();
  return state;
}

// Photo upload is the same three steps as the admin's: a one-file permission,
// the browser sends the bytes straight to Storage, then the server checks the
// stored file before pointing `photo_path` at it. Each step re-checks the
// technician and re-resolves their own record.
export async function requestOwnTechnicianPhotoUpload(input: {
  mime: string;
  size: number;
}): Promise<TechnicianPhotoTicket> {
  const { user, db } = await technicianClient();
  return requestOwnTechnicianPhotoUploadRecord(db, user.id, input);
}

export async function finalizeOwnTechnicianPhotoUpload(input: {
  path: string;
}): Promise<TechnicianPhotoState> {
  const { user, db } = await technicianClient();
  const state = await finalizeOwnTechnicianPhotoUploadRecord(db, user.id, input);
  if (state.status === "success") refresh();
  return state;
}

export async function abandonOwnTechnicianPhotoUpload(input: {
  path: string;
}): Promise<TechnicianPhotoState> {
  const { user, db } = await technicianClient();
  return abandonOwnTechnicianPhotoUploadRecord(db, user.id, input);
}

export async function deleteOwnTechnicianPhoto(): Promise<TechnicianPhotoState> {
  const { user, db } = await technicianClient();
  const state = await deleteOwnTechnicianPhotoRecord(db, user.id);
  if (state.status === "success") refresh();
  return state;
}
