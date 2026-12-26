import "server-only";

import type { createClient } from "@/lib/supabase/server";

/** Reads one profile with the caller's own token, so RLS applies. */
export function readProfile(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  return supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", userId)
    .maybeSingle();
}
