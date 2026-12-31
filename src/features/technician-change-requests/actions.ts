"use server";

import { revalidatePath } from "next/cache";

import { hasPermission } from "@/features/auth/roles";
import { getSessionState, requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

import { listPendingChanges, reviewTechnicianChangeRecord } from "./service";
import type { OwnerNotifications, ReviewState } from "./types";

/**
 * The header bell asks this on load. It is a soft probe, not a protected
 * page: anyone who is not the active owner simply gets `owner: false` and no
 * bell, instead of a redirect away from the page they are on. The requests
 * themselves are read with the caller's rights, and RLS returns them only to
 * the owner, so even a forged call learns nothing.
 */
export async function getOwnerTechnicianNotifications(): Promise<OwnerNotifications> {
  const session = await getSessionState();
  if (
    session.status !== "active" ||
    !hasPermission(session.user, "technician-changes:review")
  ) {
    return { owner: false, requests: [] };
  }
  try {
    const requests = await listPendingChanges(await createClient());
    return { owner: true, requests };
  } catch (error) {
    console.error("[technician-changes] Could not load owner notifications", error);
    return { owner: true, requests: [] };
  }
}

/**
 * Approve or reject one proposal. Unlike the probe above this is a hard
 * check: only the active owner, role read from the database, and the RPC
 * checks the same thing a second time inside the transaction.
 */
export async function reviewTechnicianChange(
  requestId: string,
  decision: "approve" | "reject",
): Promise<ReviewState> {
  await requirePermission("technician-changes:review", "/admin");
  if (decision !== "approve" && decision !== "reject") {
    return { status: "error", message: "تعذر إتمام العملية. حاول مرة أخرى بعد قليل." };
  }
  const state = await reviewTechnicianChangeRecord(await createClient(), requestId, decision);
  if (state.status === "success") {
    revalidatePath("/technicians", "layout");
    revalidatePath("/admin/technicians");
    revalidatePath("/technician");
    revalidatePath("/");
  }
  return state;
}
