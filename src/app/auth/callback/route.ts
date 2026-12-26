import { type NextRequest, NextResponse } from "next/server";

import { destinationAfterLogin, identityFromClaims, toSessionState } from "@/features/auth/access";
import { logLoginFailure } from "@/features/auth/log";
import { readProfile } from "@/features/auth/profile";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Google sign-in lands here with a one-time `code`. Exchanging it creates the
 * session (httpOnly cookies via the server client); a first-time Google user
 * gets a `customer` profile from the database trigger. The destination is
 * decided by role, exactly like password sign-in.
 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const fail = (reason: string) =>
    NextResponse.redirect(`${origin}/login?reason=${reason}`);

  if (!isSupabaseConfigured() || !code) return fail("oauth-error");

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    logLoginFailure("oauth", error);
    return fail("oauth-error");
  }

  const { data } = await supabase.auth.getClaims();
  const identity = identityFromClaims(data?.claims);
  if (!identity) {
    await supabase.auth.signOut({ scope: "local" });
    return fail("oauth-error");
  }

  const profile = await readProfile(supabase, identity.id);
  if (profile.error) logLoginFailure("profile", profile.error);
  const state = toSessionState(identity, profile);
  if (state.status !== "active") {
    logLoginFailure("access", { reason: state.status });
    // Do not leave a session behind for an account that may not use it.
    await supabase.auth.signOut({ scope: "local" });
    return fail(state.status === "inactive" ? "inactive" : "oauth-error");
  }

  return NextResponse.redirect(`${origin}${destinationAfterLogin(state.user.role, next)}`);
}
