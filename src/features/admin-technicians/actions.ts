"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

import { createTechnicianRecord, deleteTechnicianRecord, updateTechnicianRecord } from "./service";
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
  // Outside any `try`: `redirect` works by throwing.
  redirect(`/admin/technicians/${result.id}?created=1`);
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

export async function deleteTechnician(
  id: string,
  _previous: TechnicianFormState,
  formData: FormData,
): Promise<TechnicianFormState> {
  const db = await adminClient();
  const state = await deleteTechnicianRecord(db, id, formData.get("confirm") === "yes");
  if (state.status !== "success") return state;
  refresh();
  redirect("/admin/technicians?deleted=1");
}
