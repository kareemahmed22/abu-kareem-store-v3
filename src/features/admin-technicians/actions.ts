"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

import {
  createTechnicianRecord,
  deleteTechnicianRecord,
  setTechnicianPublishedRecord,
  technicianAdminMessages,
  updateTechnicianRecord,
} from "./service";
import type { TechnicianFormState } from "./types";

// Every export below is reachable by anyone who can send a POST, so each one starts with
// the same server-side check as the admin pages: an active admin, role read from the
// database. Hiding buttons is not security. RLS then checks the same thing in the database.
async function adminClient() {
  await requirePermission("technicians:manage", "/admin");
  return createClient();
}

function refresh(id?: string) {
  revalidatePath("/admin/technicians");
  if (id) revalidatePath(`/admin/technicians/${id}`);
  revalidatePath("/technicians", "layout");
}

export async function createTechnician(
  _previous: TechnicianFormState,
  formData: FormData,
): Promise<TechnicianFormState> {
  const db = await adminClient();
  const result = await createTechnicianRecord(db, formData);
  if (!result.ok) return result.state;
  refresh(result.id);
  // No redirect here: the form still has the optional photo to upload with
  // the new id, then it navigates to the edit page itself.
  return {
    status: "success",
    technicianId: result.id,
    linkStatus: result.linkStatus,
    message:
      result.linkStatus === "linked"
        ? technicianAdminMessages.createdLinked
        : result.linkStatus === "pending"
          ? technicianAdminMessages.createdPending
          : technicianAdminMessages.createdNone,
  };
}

export async function updateTechnician(
  id: string,
  _previous: TechnicianFormState,
  formData: FormData,
): Promise<TechnicianFormState> {
  const db = await adminClient();
  const state = await updateTechnicianRecord(db, id, formData);
  if (state.status === "success") refresh(id);
  return state;
}

/**
 * Where a list action lands afterwards. The form carries `returnTo`, which
 * is client input, so only the public directory is honoured (the manager's
 * inline card controls); everything else lands on the admin list as before.
 */
function listPath(formData: FormData | undefined, query: string) {
  const base = formData?.get("returnTo") === "/technicians" ? "/technicians" : "/admin/technicians";
  return `${base}?${query}`;
}

/** Hide from (or show in) the directory straight from the list or the public card. */
export async function setTechnicianVisibility(
  id: string,
  published: boolean,
  _previous?: TechnicianFormState,
  formData?: FormData,
): Promise<TechnicianFormState> {
  const db = await adminClient();
  const state = await setTechnicianPublishedRecord(db, id, published);
  if (state.status !== "success") return state;
  refresh(id);
  redirect(listPath(formData, `${published ? "shown" : "hidden"}=1`));
}

export async function deleteTechnician(
  id: string,
  _previous: TechnicianFormState,
  formData: FormData,
): Promise<TechnicianFormState> {
  const db = await adminClient();
  const state = await deleteTechnicianRecord(db, id, formData.get("confirm") === "yes");
  if (state.status !== "success") return state;
  refresh();
  redirect(listPath(formData, "deleted=1"));
}

// Photo upload is the same three steps as product images: a one-file permission,
// the browser sends the bytes straight to Storage, then the server checks the
// stored file before pointing `photo_path` at it. Each step re-checks the admin.
import {
  abandonTechnicianPhotoUploadRecord,
  deleteTechnicianPhotoRecord,
  finalizeTechnicianPhotoUploadRecord,
  requestTechnicianPhotoUploadRecord,
  type TechnicianPhotoTicket,
} from "./photo-service";
import type { TechnicianPhotoState } from "./types";

export async function requestTechnicianPhotoUpload(
  technicianId: string,
  input: { mime: string; size: number },
): Promise<TechnicianPhotoTicket> {
  const db = await adminClient();
  return requestTechnicianPhotoUploadRecord(db, technicianId, input);
}

export async function finalizeTechnicianPhotoUpload(
  technicianId: string,
  input: { path: string },
): Promise<TechnicianPhotoState> {
  const db = await adminClient();
  const state = await finalizeTechnicianPhotoUploadRecord(db, technicianId, input);
  if (state.status === "success") refresh(technicianId);
  return state;
}

export async function abandonTechnicianPhotoUpload(
  technicianId: string,
  input: { path: string },
): Promise<TechnicianPhotoState> {
  const db = await adminClient();
  return abandonTechnicianPhotoUploadRecord(db, technicianId, input);
}

export async function deleteTechnicianPhoto(technicianId: string): Promise<TechnicianPhotoState> {
  const db = await adminClient();
  const state = await deleteTechnicianPhotoRecord(db, technicianId);
  if (state.status === "success") refresh(technicianId);
  return state;
}
