import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

import {
  decideAccess,
  identityFromClaims,
  type ProtectedPath,
  type SessionState,
  toSessionState,
} from "./access";
import { readProfile } from "./profile";
import type { Permission } from "./roles";

/**
 * Who is making this request. The token is verified with `getClaims()`; role and
 * activation come from the database on every request, never from the browser.
 */
export const getSessionState = cache(async (): Promise<SessionState> => {
  // Read cookies first so pages are never prerendered, even without Supabase.
  await cookies();
  if (!isSupabaseConfigured()) return { status: "unconfigured" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const identity = identityFromClaims(data?.claims);
  if (!identity) return { status: "anonymous" };

  return toSessionState(identity, await readProfile(supabase, identity.id));
});

/**
 * The authorization check. Call it in every protected page, Server Action and
 * Route Handler; layouts and the proxy are not enough.
 */
export async function requirePermission(permission: Permission, path: ProtectedPath) {
  const decision = decideAccess(await getSessionState(), permission, path);
  if (!decision.allowed) redirect(decision.redirectTo);
  return decision.user;
}
