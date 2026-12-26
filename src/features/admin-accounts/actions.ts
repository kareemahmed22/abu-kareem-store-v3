"use server";

import { revalidatePath } from "next/cache";

import { requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

import { grantAdminRecord, grantTechnicianRecord, setAccountAccessRecord } from "./service";
import type { AccountFormState } from "./types";

// Every export below is reachable by anyone who can send a POST, so each one
// starts with the same server-side check as the accounts page: the active
// owner, role read from the database. The RPCs then check it again in SQL.
async function ownerClient() {
  const user = await requirePermission("accounts:manage", "/admin");
  return { user, db: await createClient() };
}

export async function grantAdmin(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const { user, db } = await ownerClient();
  const state = await grantAdminRecord(db, user.id, formData);
  if (state.status === "success") revalidatePath("/admin/accounts");
  return state;
}

export async function grantTechnician(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const { user, db } = await ownerClient();
  const state = await grantTechnicianRecord(db, user.id, formData);
  if (state.status === "success") revalidatePath("/admin/accounts");
  return state;
}

export async function updateAccountAccess(
  targetId: string,
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const { user, db } = await ownerClient();
  const state = await setAccountAccessRecord(db, user.id, targetId, formData);
  if (state.status === "success") revalidatePath("/admin/accounts");
  return state;
}
